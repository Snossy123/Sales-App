import type { AuthUser } from '../api/types'
import { getUserRole, userHasPermission } from '../lib/access'
import { canAccessRoute } from '../lib/permissions'
import type { TourLocale, TourStepConfig, TourStepValidation, TourStepWaitForAction } from './types'

export interface ResolvedTourStep {
  id: string
  target: string
  title: string
  content: string
  placement: TourStepConfig['placement']
  waitForAction?: TourStepWaitForAction
  validate?: TourStepValidation
  validationMessage?: string
  stopIf?: TourStepConfig['stopIf']
  guardrailNotice?: string
  stopOnGuardrail: boolean
  sensitive: boolean
  optional: boolean
  allowSkip: boolean
  waitTimeoutMs?: number
  guideArticleId?: string
}

function stepAllowed(step: TourStepConfig, user: AuthUser | null): boolean {
  if (!user) return false

  if (step.roles?.length) {
    const role = getUserRole(user)
    if (!step.roles.includes(role)) return false
  }

  if (step.permissions?.length) {
    const hasAny = step.permissions.some((p) => userHasPermission(user, p))
    if (!hasAny) return false
  }

  if (step.requiresRoute && !canAccessRoute(step.requiresRoute, user)) {
    return false
  }

  return true
}

export function resolveTourSteps(
  steps: TourStepConfig[],
  user: AuthUser | null,
  locale: TourLocale,
): ResolvedTourStep[] {
  return steps
    .filter((step) => stepAllowed(step, user))
    .map((step) => ({
      id: step.id,
      target: step.target,
      title: step.title[locale],
      content: step.content[locale],
      placement: step.placement ?? 'auto',
      waitForAction: step.waitForAction,
      validate: step.validate,
      validationMessage: step.validationMessage?.[locale],
      stopIf: step.stopIf,
      guardrailNotice: step.guardrailNotice?.[locale],
      stopOnGuardrail: Boolean(step.stopOnGuardrail),
      sensitive: Boolean(step.sensitive),
      optional: Boolean(step.optional),
      allowSkip: step.allowSkip !== false,
      waitTimeoutMs: step.waitTimeoutMs,
      guideArticleId: step.guideArticleId,
    }))
}

/**
 * Deterministic validation checked before a tour advances past a step.
 * Never mutates DOM or executes any action on behalf of the user.
 */
export function evaluateStepValidation(
  validation: TourStepValidation | undefined,
  root: ParentNode = document,
): boolean {
  if (!validation) return true

  let el: Element | null
  try {
    el = root.querySelector(validation.selector)
  } catch {
    return false
  }

  if (validation.rule === 'absent') {
    return !el
  }

  if (!el) return false
  if (validation.rule === 'exists') return true

  if (validation.rule === 'checked') {
    return el instanceof HTMLInputElement && el.checked
  }

  if (validation.rule === 'nonNegative') {
    const input =
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
        ? el
        : el.querySelector('input, textarea, select')
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement)) {
      return true
    }
    const raw = input.value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/,/g, '').trim()
    if (!raw) return true
    const num = Number(raw)
    return Number.isFinite(num) && num >= 0
  }

  if (validation.rule === 'selectedValue') {
    if (el instanceof HTMLSelectElement) return el.value.trim().length > 0
    if (el instanceof HTMLInputElement) return el.value.trim().length > 0
    return (el.getAttribute('aria-pressed') === 'true') || (el.getAttribute('data-selected') === 'true')
  }

  if (validation.rule === 'nonEmpty') {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
      return el.value.trim().length > 0
    }
    // Support wrapper containers containing a real input/select (e.g. SearchableSelect)
    const nested = el.querySelector('input, textarea, select')
    if (nested instanceof HTMLInputElement || nested instanceof HTMLTextAreaElement || nested instanceof HTMLSelectElement) {
      return nested.value.trim().length > 0
    }
    return (el.textContent ?? '').trim().length > 0
  }

  return true
}

export function evaluateStepStopGuardrail(
  step: Pick<TourStepConfig, 'stopIf'>,
  locale: TourLocale,
  root: ParentNode = document,
): string | null {
  if (!step.stopIf) return null
  const result = step.stopIf(root)
  return result ? result[locale] : null
}

export function focusStepTarget(selector: string, root: ParentNode = document): void {
  try {
    const el = root.querySelector(selector)
    if (!el) return
    const focusable =
      el instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(el.tagName)
        ? el
        : el.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])')
    focusable?.focus({ preventScroll: false })
  } catch {
    // Ignore invalid selectors cleanly.
  }
}
