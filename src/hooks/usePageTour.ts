import { useCallback, useEffect, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import Shepherd from 'shepherd.js'
import type { Tour } from 'shepherd.js'
import { recordHelpAnalyticsEvent } from '../help/intentAnalytics'
import { canAccessIntent, getIntentByTourId } from '../help/intentRegistry'
import { getTourLabels, resolveTourLocale } from '../tours/labels'
import { getTourConfig } from '../tours/registry'
import {
  evaluateStepStopGuardrail,
  evaluateStepValidation,
  focusStepTarget,
  resolveTourSteps,
  type ResolvedTourStep,
} from '../tours/resolveSteps'
import type { TourId, TourLocale } from '../tours/types'
import { waitForElement } from '../tours/waitForElement'
import { useAuthStore } from '../stores/authStore'
import { useContextStore } from '../stores/contextStore'
import { useOrgSettingsStore } from '../stores/orgSettingsStore'
import { useTourStore } from '../stores/tourStore'

export type StartTourOptions = {
  force?: boolean
  source?: 'chat' | 'guide' | 'deep_link' | 'button'
  stepId?: string
}

let activeTour: Tour | null = null
let activeTourCleanup: (() => void) | null = null
const handledDeepLinks = new Set<string>()
let lastDeepLinkStartedAt = 0

function cleanupActiveListeners() {
  if (activeTourCleanup) {
    activeTourCleanup()
    activeTourCleanup = null
  }
}

export function cancelActiveTour() {
  cleanupActiveListeners()
  if (activeTour?.isActive()) {
    activeTour.cancel()
  }
  activeTour = null
}

function buildStepTextHtml(
  content: string,
  stepNumber: number,
  total: number,
  options: {
    sensitive: boolean
    guardrailNotice?: string
    stopOnGuardrail?: boolean
    hasWaitForAction: boolean
    validationMessage?: string
    labels: ReturnType<typeof getTourLabels>
  },
): string {
  const parts: string[] = [`<p>${content}</p>`]
  if (options.guardrailNotice) {
    parts.push(
      `<div class="shepherd-guardrail-badge" role="alert" data-tour-guardrail>${options.guardrailNotice}</div>`,
    )
  }
  if (options.sensitive) {
    parts.push(`<div class="shepherd-sensitive-badge">${options.labels.sensitiveBadge}</div>`)
  } else if (options.hasWaitForAction && !options.stopOnGuardrail) {
    parts.push(`<p class="shepherd-action-hint">${options.labels.actionHint}</p>`)
  }
  parts.push(
    `<div class="shepherd-validation-msg" role="alert" data-tour-validation hidden>${options.validationMessage ?? options.labels.validationFallback}</div>`,
  )
  parts.push(`<span class="shepherd-step-counter">${options.labels.stepOf(stepNumber, total)}</span>`)
  return parts.join('')
}

function getCurrentStepMeta(
  tour: Tour,
  stepsWithElements: Array<{ id: string }>,
): { stepId: string | null; stepIndex: number | null } {
  const current = tour.getCurrentStep()
  if (!current?.id) return { stepId: null, stepIndex: null }
  const idx = stepsWithElements.findIndex((s) => s.id === current.id)
  return { stepId: current.id, stepIndex: idx >= 0 ? idx : null }
}

async function buildShepherdTour(
  tourId: TourId,
  locale: TourLocale,
  source: 'chat' | 'guide' | 'deep_link' | 'button',
  callbacks: {
    onComplete: () => void
    onCancel: (stepId: string | null, stepIndex: number | null) => void
  },
): Promise<{ tour: Tour; steps: Array<{ id: string }> } | null> {
  const config = getTourConfig(tourId)
  const user = useAuthStore.getState().user
  if (!config || !user) return null

  const linkedIntent = getIntentByTourId(tourId)
  const resolvedSteps = resolveTourSteps(config.steps, user, locale)

  const stepsWithElements: ResolvedTourStep[] = []
  for (const step of resolvedSteps) {
    const timeout = step.waitTimeoutMs ?? (step.optional ? 600 : 1200)
    const el = await waitForElement(step.target, timeout)
    if (el) {
      stepsWithElements.push(step)
    } else if (!step.optional) {
      // Keep non-optional steps only when present later; if absent on initial pass skip gracefully
      // so the tour never attaches to a non-existent selector.
      console.warn(`[tour] Target not found or hidden: ${step.target}`)
    }
  }

  if (stepsWithElements.length === 0) return null

  const labels = getTourLabels(locale)
  const isRtl = locale === 'ar'
  let finishedCleanly = false

  const tour = new Shepherd.Tour({
    useModalOverlay: true,
    exitOnEsc: true,
    keyboardNavigation: true,
    defaultStepOptions: {
      scrollTo: { behavior: 'smooth', block: 'center' },
      modalOverlayOpeningPadding: 8,
      modalOverlayOpeningRadius: 8,
      cancelIcon: {
        enabled: true,
        label: labels.closeAria,
      },
      classes: isRtl ? 'tour-rtl' : 'tour-ltr',
    },
  })

  for (let index = 0; index < stepsWithElements.length; index++) {
    const step = stepsWithElements[index]
    const isFirst = index === 0
    const isLast = index === stepsWithElements.length - 1
    const stepNumber = index + 1
    const validationMsg = step.validationMessage ?? labels.validationFallback

    const showValidationNotice = (visible: boolean, customMessage?: string) => {
      const currentEl = tour.getCurrentStep()?.getElement()
      const notice = currentEl?.querySelector('[data-tour-validation]') as HTMLElement | null
      if (notice) {
        if (customMessage) notice.textContent = customMessage
        notice.hidden = !visible
      }
    }

    tour.addStep({
      id: step.id,
      title: step.title,
      text: buildStepTextHtml(step.content, stepNumber, stepsWithElements.length, {
        sensitive: step.sensitive,
        guardrailNotice: step.guardrailNotice,
        stopOnGuardrail: step.stopOnGuardrail,
        hasWaitForAction: Boolean(step.waitForAction),
        validationMessage: validationMsg,
        labels,
      }),
      attachTo: {
        element: step.target,
        on: step.placement === 'auto' ? 'bottom' : step.placement,
      },
      beforeShowPromise: () =>
        waitForElement(step.target, step.waitTimeoutMs ?? 2000).then((el) => {
          if (!el) {
            console.warn(`[tour] Target not found on show: ${step.target}`)
          }
        }),
      when: {
        show: () => {
          cleanupActiveListeners()
          showValidationNotice(false)
          if (!document.querySelector(step.target) && !step.optional) {
            showValidationNotice(true, labels.missingTargetStop)
          }
          const runtimeStop = evaluateStepStopGuardrail(step, locale)
          if (runtimeStop) {
            showValidationNotice(true, runtimeStop)
          }
          recordHelpAnalyticsEvent({
            type: 'tour_step_viewed',
            source,
            intent_id: linkedIntent?.id ?? null,
            tour_id: tourId,
            step_id: step.id,
            step_index: index,
          })

          if (step.waitForAction) {
            const actionSelector = step.waitForAction.selector ?? step.target
            const targetEl = document.querySelector(actionSelector)
            if (targetEl) {
              const onAction = () => {
                if (evaluateStepStopGuardrail(step, locale)) return
                if (step.validate && !evaluateStepValidation(step.validate)) return
                showValidationNotice(false)
              }
              targetEl.addEventListener(step.waitForAction.event, onAction, { passive: true })
              activeTourCleanup = () => {
                targetEl.removeEventListener(step.waitForAction!.event, onAction)
              }
            }
          }
        },
        hide: () => {
          cleanupActiveListeners()
        },
      },
      buttons: [
        ...(isFirst
          ? []
          : [
              {
                text: labels.back,
                classes: 'shepherd-button shepherd-button-secondary',
                action: () => tour.back(),
              },
            ]),
        ...(step.allowSkip
          ? [
              {
                text: isLast || step.stopOnGuardrail ? labels.stop : labels.skip,
                classes: 'shepherd-button shepherd-button-ghost',
                action: () => {
                  const meta = getCurrentStepMeta(tour, stepsWithElements)
                  finishedCleanly = false
                  tour.cancel()
                  callbacks.onCancel(meta.stepId, meta.stepIndex)
                },
              },
            ]
          : []),
        ...(step.stopOnGuardrail
          ? []
          : [
              {
                text: isLast ? labels.finish : labels.next,
                classes: 'shepherd-button shepherd-button-primary',
                action: () => {
                  if (!document.querySelector(step.target) && !step.optional) {
                    showValidationNotice(true, labels.missingTargetStop)
                    return
                  }
                  const runtimeStop = evaluateStepStopGuardrail(step, locale)
                  if (runtimeStop) {
                    showValidationNotice(true, runtimeStop)
                    focusStepTarget(step.target)
                    return
                  }
                  if (step.validate && !evaluateStepValidation(step.validate)) {
                    showValidationNotice(true, validationMsg)
                    focusStepTarget(step.validate.selector)
                    return
                  }
                  showValidationNotice(false)
                  if (isLast) {
                    finishedCleanly = true
                    tour.complete()
                    callbacks.onComplete()
                  } else {
                    tour.next()
                  }
                },
              },
            ]),
      ],
    })
  }

  tour.on('cancel', () => {
    cleanupActiveListeners()
    const meta = getCurrentStepMeta(tour, stepsWithElements)
    activeTour = null
    if (!finishedCleanly) {
      callbacks.onCancel(meta.stepId, meta.stepIndex)
    }
  })

  tour.on('complete', () => {
    cleanupActiveListeners()
    activeTour = null
  })

  return { tour, steps: stepsWithElements }
}

export async function runTour(
  tourId: TourId,
  onComplete: () => void,
  options?: {
    source?: 'chat' | 'guide' | 'deep_link' | 'button'
    stepId?: string
    onCancel?: (stepId: string | null, stepIndex: number | null) => void
  },
): Promise<boolean> {
  cancelActiveTour()

  const source = options?.source ?? 'button'
  const linkedIntent = getIntentByTourId(tourId)
  const general = useOrgSettingsStore.getState().general
  const locale = resolveTourLocale(general?.default_locale)

  let cancelRecorded = false
  const built = await buildShepherdTour(tourId, locale, source, {
    onComplete: () => {
      recordHelpAnalyticsEvent({
        type: 'tour_completed',
        source,
        intent_id: linkedIntent?.id ?? null,
        tour_id: tourId,
        step_id: null,
        step_index: null,
      })
      onComplete()
    },
    onCancel: (stepId, stepIndex) => {
      if (cancelRecorded) return
      cancelRecorded = true
      recordHelpAnalyticsEvent({
        type: 'tour_cancelled',
        source,
        intent_id: linkedIntent?.id ?? null,
        tour_id: tourId,
        step_id: stepId,
        step_index: stepIndex,
      })
      options?.onCancel?.(stepId, stepIndex)
    },
  })

  if (!built) return false

  activeTour = built.tour
  const requestedStep = options?.stepId
    ? built.steps.find((s) => s.id === options.stepId)
    : undefined
  recordHelpAnalyticsEvent({
    type: 'tour_started',
    source,
    intent_id: linkedIntent?.id ?? null,
    tour_id: tourId,
    step_id: requestedStep?.id ?? built.steps[0]?.id ?? null,
    step_index: requestedStep ? built.steps.findIndex((s) => s.id === requestedStep.id) : 0,
  })
  built.tour.start()
  if (requestedStep) {
    built.tour.show(requestedStep.id)
  }
  return true
}

export function useTourRunner() {
  const user = useAuthStore((s) => s.user)
  const departmentId = useAuthStore((s) => s.departmentId)
  const departments = useContextStore((s) => s.departments)
  const organization = useOrgSettingsStore((s) => s.organization)
  const general = useOrgSettingsStore((s) => s.general)
  const markComplete = useTourStore((s) => s.markComplete)
  const markDismissed = useTourStore((s) => s.markDismissed)

  const startTour = useCallback(
    async (tourId: TourId, options?: StartTourOptions) => {
      if (!user) return false

      // Enforce permission-aware gating for all intent-linked tours.
      const linkedIntent = getIntentByTourId(tourId)
      if (linkedIntent) {
        const enabledModules = organization?.enabled_modules ?? user.organization?.enabled_modules
        const allowed = canAccessIntent(linkedIntent, {
          user,
          departmentId,
          departments,
          enabledModules,
          general,
        })
        if (!allowed) return false
      }

      const isSuppressed = useTourStore.getState().isSuppressed(tourId)
      if (isSuppressed && !options?.force) return false

      return runTour(
        tourId,
        () => {
          void markComplete(tourId, user)
        },
        {
          source: options?.source ?? 'button',
          stepId: options?.stepId,
          onCancel: () => {
            markDismissed(tourId, user)
          },
        },
      )
    },
    [departmentId, departments, general, markComplete, markDismissed, organization, user],
  )

  return { startTour }
}

/**
 * Watches `?tour=<tourId>` on any route. Starts the tour ONCE for that deep link,
 * enforces permissions, and removes ONLY the `tour` query param so refreshes after
 * closing or completing never auto-replay the tour.
 */
export function useTourDeepLink() {
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const { startTour } = useTourRunner()

  useEffect(() => {
    const rawTourId = searchParams.get('tour')?.trim()
    const rawStepId = searchParams.get('step')?.trim() || undefined
    if (!rawTourId || !user) return

    const config = getTourConfig(rawTourId)
    if (!config) return

    const navKey = `${location.key}:${location.pathname}:${rawTourId}:${rawStepId ?? ''}`
    if (handledDeepLinks.has(navKey)) return

    const stripTourParam = () => {
      const next = new URLSearchParams(searchParams)
      next.delete('tour')
      next.delete('step')
      setSearchParams(next, { replace: true })
    }

    const timer = window.setTimeout(() => {
      if (handledDeepLinks.has(navKey)) return
      // Mark handled only when the timer actually fires so React StrictMode's
      // dev mount/unmount cycle never swallows a real ?tour= deep link.
      handledDeepLinks.add(navKey)
      lastDeepLinkStartedAt = Date.now()
      void startTour(config.id, { force: true, source: 'deep_link', stepId: rawStepId }).finally(() => {
        stripTourParam()
      })
    }, 450)

    return () => window.clearTimeout(timer)
  }, [location.key, location.pathname, searchParams, setSearchParams, startTour, user])
}

export function useTourBootstrap() {
  const user = useAuthStore((s) => s.user)
  const hydrateFromUser = useTourStore((s) => s.hydrateFromUser)

  useEffect(() => {
    hydrateFromUser(user)
  }, [user, hydrateFromUser])
}

export function usePageTour(tourId: TourId) {
  const user = useAuthStore((s) => s.user)
  const isCompleted = useTourStore((s) => s.isCompleted(tourId))
  const isDismissed = useTourStore((s) => s.isDismissed(tourId))
  const [searchParams] = useSearchParams()
  const autoStartedRef = useRef(false)
  const hadTourParamRef = useRef(Boolean(searchParams.get('tour')))
  const { startTour } = useTourRunner()

  useEffect(() => {
    if (searchParams.get('tour')) {
      hadTourParamRef.current = true
      return
    }
    // Never let a fallback page tour hijack an explicit ?tour=<id> deep-link tour
    // after ?tour= is stripped from the URL.
    if (hadTourParamRef.current || activeTour?.isActive() || Date.now() - lastDeepLinkStartedAt < 4000) {
      return
    }
    if (!user || isCompleted || isDismissed || autoStartedRef.current) return

    autoStartedRef.current = true
    const timer = window.setTimeout(() => {
      if (hadTourParamRef.current || activeTour?.isActive() || Date.now() - lastDeepLinkStartedAt < 4000) {
        return
      }
      void startTour(tourId, { source: 'button' })
    }, 600)

    return () => window.clearTimeout(timer)
  }, [user, isCompleted, isDismissed, searchParams, startTour, tourId])

  return {
    startTour: (options?: StartTourOptions) => startTour(tourId, options),
    isCompleted,
    isDismissed,
    tourId,
  }
}

export function clearHandledDeepLinksForTests() {
  handledDeepLinks.clear()
  lastDeepLinkStartedAt = 0
}
