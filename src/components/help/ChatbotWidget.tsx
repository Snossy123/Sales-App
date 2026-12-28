import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { recordHelpAnalyticsEvent } from '../../help/intentAnalytics'
import {
  deterministicIntentResolver,
  getIntentExplanationFromGuide,
} from '../../help/intentMatcher'
import {
  buildIntentDeepLink,
  canAccessIntent,
  getAccessibleIntents,
  type HelpIntent,
} from '../../help/intentRegistry'
import { resolveDefaultHelpLocale } from '../../help/access'
import type { HelpAccessContext } from '../../help/types'
import { useTourRunner } from '../../hooks/usePageTour'
import { useAuthStore } from '../../stores/authStore'
import { useContextStore } from '../../stores/contextStore'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { Icon } from '../Icon'
import { useContextualHelp } from './contextualHelpContext'

interface MatchedCardData {
  intent: HelpIntent
  summary: string
  goal?: string
  guideTitle: string
  confidence: number
  relatedQuestions: string[]
}

interface BotMessage {
  kind: 'matched' | 'ambiguous' | 'forbidden' | 'unknown'
  text: string
  matched?: MatchedCardData
  candidates?: HelpIntent[]
  suggestions?: HelpIntent[]
}

interface HistoryEntry {
  id: string
  role: 'user' | 'bot'
  text: string
  bot?: BotMessage
}

interface ChatbotWidgetProps {
  placement?: 'header' | 'floating'
}

export function ChatbotWidget({ placement = 'header' }: ChatbotWidgetProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const branchId = useAuthStore((s) => s.branchId)
  const departmentId = useAuthStore((s) => s.departmentId)
  const departments = useContextStore((s) => s.departments)
  const organization = useOrgSettingsStore((s) => s.organization)
  const general = useOrgSettingsStore((s) => s.general)
  const { startTour } = useTourRunner()
  const contextualHelp = useContextualHelp()

  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const isHeader = placement === 'header'

  const enabledModules = organization?.enabled_modules ?? user?.organization?.enabled_modules
  const locale = resolveDefaultHelpLocale(general)

  const accessContext = useMemo<HelpAccessContext>(
    () => ({
      user,
      departmentId,
      departments,
      enabledModules,
      general,
    }),
    [user, departmentId, departments, enabledModules, general],
  )

  const starterIntents = useMemo(
    () => getAccessibleIntents(accessContext).slice(0, 5),
    [accessContext],
  )

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [history])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus({ preventScroll: true })

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus({ preventScroll: true })
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const buildMatchedBotMessage = useCallback(
    (intent: HelpIntent, confidence: number, related: HelpIntent[]): BotMessage => {
      const explanation = getIntentExplanationFromGuide(intent, accessContext, locale)
      return {
        kind: 'matched',
        text: explanation.summary,
        matched: {
          intent,
          summary: explanation.summary,
          goal: explanation.goal,
          guideTitle: explanation.title,
          confidence,
          relatedQuestions: related.map((item) => item.suggestedQuestionAr),
        },
        suggestions: related,
      }
    },
    [accessContext, locale],
  )

  const appendMatchedIntent = useCallback(
    (intent: HelpIntent, source: 'chat' | 'button' = 'button', confidence = 1) => {
      if (!canAccessIntent(intent, accessContext)) return
      recordHelpAnalyticsEvent({
        type: 'intent_selected',
        source,
        intent_id: intent.id,
        outcome: 'selected',
        confidence,
      })
      const accessible = getAccessibleIntents(accessContext)
      const related = intent.relatedIntentIds
        .map((id) => accessible.find((item) => item.id === id))
        .filter((item): item is HelpIntent => Boolean(item))
        .slice(0, 3)

      setHistory((h) => [
        ...h,
        {
          id: `${Date.now()}-${h.length}-u`,
          role: 'user',
          text: intent.suggestedQuestionAr,
        },
        {
          id: `${Date.now()}-${h.length}-b`,
          role: 'bot',
          text: intent.titleAr,
          bot: buildMatchedBotMessage(intent, confidence, related),
        },
      ])
    },
    [accessContext, buildMatchedBotMessage],
  )

  const send = useCallback(
    async (text?: string) => {
      const trimmed = (text ?? message).trim()
      if (!trimmed) return

      setMessage('')
      const userEntryId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-u`
      setHistory((h) => [...h, { id: userEntryId, role: 'user', text: trimmed }])

      const resolution = await deterministicIntentResolver.resolve(trimmed, accessContext)

      recordHelpAnalyticsEvent({
        type: 'intent_query',
        source: 'chat',
        intent_id: resolution.intent?.id ?? null,
        outcome: resolution.status,
        confidence: resolution.confidence,
        raw_query:
          resolution.status === 'unknown' || resolution.status === 'ambiguous'
            ? trimmed
            : undefined,
      })

      const botEntryId = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}-b`

      if (resolution.status === 'matched' && resolution.intent) {
        const botMsg = buildMatchedBotMessage(
          resolution.intent,
          resolution.confidence,
          resolution.suggestedIntents,
        )
        setHistory((h) => [
          ...h,
          { id: botEntryId, role: 'bot', text: botMsg.text, bot: botMsg },
        ])
        return
      }

      if (resolution.status === 'ambiguous') {
        const candidates = resolution.candidates.map((c) => c.intent).slice(0, 3)
        setHistory((h) => [
          ...h,
          {
            id: botEntryId,
            role: 'bot',
            text: 'لم أتأكد بدقة من المهمة المطلوبة. اختر الأقرب من الخيارات التالية:',
            bot: {
              kind: 'ambiguous',
              text: 'لم أتأكد بدقة من المهمة المطلوبة. اختر الأقرب من الخيارات التالية:',
              candidates,
            },
          },
        ])
        return
      }

      if (resolution.status === 'forbidden') {
        const forbiddenText =
          resolution.forbiddenMessage ??
          'هذه المهمة غير متاحة لصلاحياتك الحالية. يمكنك التواصل مع مدير النظام إذا كنت تحتاج الوصول إليها.'
        setHistory((h) => [
          ...h,
          {
            id: botEntryId,
            role: 'bot',
            text: forbiddenText,
            bot: {
              kind: 'forbidden',
              text: forbiddenText,
              suggestions: resolution.suggestedIntents.slice(0, 3),
            },
          },
        ])
        return
      }

      setHistory((h) => [
        ...h,
        {
          id: botEntryId,
          role: 'bot',
          text: 'لم أتمكن من مطابقة سؤالك مع مهمة معروفة. جرّب صياغة أخرى أو اختر إحدى المهام القريبة:',
          bot: {
            kind: 'unknown',
            text: 'لم أتمكن من مطابقة سؤالك مع مهمة معروفة. جرّب صياغة أخرى أو اختر إحدى المهام القريبة:',
            suggestions: resolution.suggestedIntents.slice(0, 3),
          },
        },
      ])
    },
    [accessContext, buildMatchedBotMessage, message],
  )

  const handleOpenAndStart = useCallback(
    (intent: HelpIntent, replayOnly = false) => {
      if (!canAccessIntent(intent, accessContext)) return

      const currentParams = new URLSearchParams(location.search)
      const sameRoute = location.pathname === intent.route
      const sameMode = Object.entries(intent.routeParams ?? {}).every(
        ([k, v]) => currentParams.get(k) === v,
      )

      setOpen(false)

      if (sameRoute && sameMode) {
        void startTour(intent.tourId, { force: true, source: 'chat', stepId: intent.tourStepId })
        return
      }

      const targetUrl = buildIntentDeepLink(intent, {
        includeTour: true,
        includeStep: true,
        branchId,
        departmentId,
      })

      if (replayOnly && sameRoute) {
        void startTour(intent.tourId, { force: true, source: 'chat', stepId: intent.tourStepId })
        return
      }

      navigate(targetUrl)
    },
    [accessContext, branchId, departmentId, location.pathname, location.search, navigate, startTour],
  )

  const handleOpenGuide = useCallback(
    (intent: HelpIntent) => {
      if (!canAccessIntent(intent, accessContext)) return
      setOpen(false)
      contextualHelp.openArticle(intent.guideArticleId)
    },
    [accessContext, contextualHelp],
  )

  const renderBotExtras = (entry: HistoryEntry) => {
    const bot = entry.bot
    if (!bot) return null

    if (bot.kind === 'matched' && bot.matched) {
      const { intent, goal } = bot.matched
      const isBlockedGuardrail = intent.guardrailStatus === 'blocked'
      return (
        <div className="mt-2 space-y-2.5">
          {goal && (
            <p className="rounded-lg bg-primary/5 px-2.5 py-1.5 text-xs leading-relaxed text-on-surface-variant">
              <strong className="font-bold text-primary">الهدف: </strong>
              {goal}
            </p>
          )}
          {intent.guardrailWarningAr && (
            <div
              role="alert"
              data-testid={`chat-guardrail-warning-${intent.id}`}
              className={`rounded-lg border px-2.5 py-2 text-xs leading-relaxed ${
                isBlockedGuardrail
                  ? 'border-error/40 bg-error/10 text-error'
                  : 'border-amber-500/50 bg-amber-50 text-amber-950'
              }`}
            >
              {intent.guardrailWarningAr}
            </div>
          )}
          {intent.startConditionAr && !isBlockedGuardrail && (
            <p className="text-[11px] leading-relaxed text-on-surface-variant">
              <strong className="font-semibold text-on-surface">شرط البدء: </strong>
              {intent.startConditionAr}
            </p>
          )}
          {intent.expectedResultAr && !isBlockedGuardrail && (
            <p className="text-[11px] leading-relaxed text-on-surface-variant">
              <strong className="font-semibold text-on-surface">النتيجة المتوقعة: </strong>
              {intent.expectedResultAr}
            </p>
          )}
          <p className="flex items-center gap-1 text-[11px] text-on-surface-variant">
            <Icon name="alt_route" size={14} className="shrink-0 no-flip" />
            <span>{intent.breadcrumbAr}</span>
          </p>

          <div className="flex flex-wrap gap-1.5">
            {!isBlockedGuardrail && (
              <button
                type="button"
                data-testid={`chat-open-tour-${intent.id}`}
                onClick={() => handleOpenAndStart(intent)}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary transition hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Icon name="play_arrow" size={15} className="no-flip" />
                افتح وابدأ معايا
              </button>
            )}

            <button
              type="button"
              data-testid={`chat-open-guide-${intent.id}`}
              onClick={() => handleOpenGuide(intent)}
              className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Icon name="menu_book" size={14} className="no-flip" />
              اقرأ الدليل
            </button>

            {!isBlockedGuardrail && (
              <button
                type="button"
                data-testid={`chat-replay-tour-${intent.id}`}
                onClick={() => handleOpenAndStart(intent, true)}
                className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-xs font-medium text-on-surface-variant transition hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                title="إعادة تشغيل الجولة التفاعلية"
              >
                <Icon name="replay" size={14} className="no-flip" />
                إعادة التور
              </button>
            )}
          </div>

          {bot.suggestions && bot.suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {bot.suggestions.map((suggestion) => (
                <button
                  key={suggestion.id}
                  type="button"
                  onClick={() => appendMatchedIntent(suggestion, 'button')}
                  className="rounded-full border border-outline-variant bg-surface-container-low px-2 py-0.5 text-[11px] text-on-surface-variant transition hover:border-primary/40 hover:text-primary"
                >
                  {suggestion.suggestedQuestionAr}
                </button>
              ))}
            </div>
          )}
        </div>
      )
    }

    if (bot.kind === 'ambiguous' && bot.candidates && bot.candidates.length > 0) {
      return (
        <div className="mt-2 space-y-1.5" data-testid="chat-ambiguous-options">
          {bot.candidates.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => appendMatchedIntent(candidate, 'button', 0.8)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-2.5 py-2 text-start text-xs font-semibold text-on-surface transition hover:border-primary/50 hover:bg-primary/5 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span>{candidate.titleAr}</span>
              <span className="shrink-0 text-[10px] font-normal text-on-surface-variant">
                {candidate.breadcrumbAr}
              </span>
            </button>
          ))}
        </div>
      )
    }

    if (bot.kind === 'unknown' || bot.kind === 'forbidden') {
      return (
        <div className="mt-2 space-y-2" data-testid={`chat-${bot.kind}-block`}>
          {bot.suggestions && bot.suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {bot.suggestions.map((suggestion) => (
                <button
                  key={suggestion.id}
                  type="button"
                  onClick={() => appendMatchedIntent(suggestion, 'button')}
                  className="rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-on-surface-variant transition hover:border-primary/40 hover:text-primary"
                >
                  {suggestion.titleAr}
                </button>
              ))}
            </div>
          )}
          {bot.kind === 'unknown' && (
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                contextualHelp.openSearch('')
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              <Icon name="search" size={14} className="no-flip" />
              ابحث في الدليل الشامل
            </button>
          )}
        </div>
      )
    }

    return null
  }

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className={
        isHeader
          ? 'relative'
          : 'fixed bottom-20 left-4 z-30 flex flex-col items-start gap-3 md:bottom-6'
      }
    >
      {isHeader && (
        <button
          ref={triggerRef}
          type="button"
          data-testid="chatbot-trigger"
          onClick={() => setOpen((v) => !v)}
          className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary ${
            open ? 'bg-surface-container text-primary' : 'text-primary'
          }`}
          title="مساعد المهام والدليل"
          aria-label="المساعد"
          aria-expanded={open}
        >
          <Icon name={open ? 'close' : 'support_agent'} size={22} className="no-flip" />
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="مساعد المهام الإرشادي"
          data-testid="chatbot-dialog"
          dir="rtl"
          className={`flex h-[min(74vh,520px)] flex-col overflow-hidden rounded-2xl border border-outline-variant/80 bg-surface-container-lowest shadow-2xl ${
            isHeader
              ? 'fixed top-16 left-4 z-50 w-[min(calc(100vw-2rem),400px)]'
              : 'w-[min(calc(100vw-3rem),400px)]'
          }`}
        >
          <div className="flex items-center gap-sm border-b border-outline-variant bg-primary px-md py-3 text-on-primary">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-on-primary/15">
              <Icon name="support_agent" size={22} className="text-on-primary no-flip" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">مساعد المهام والدليل</p>
              <p className="truncate text-xs text-on-primary/80">
                اسأل عن أي مهمة وسأفتحها لك مع جولة خطوة بخطوة
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                triggerRef.current?.focus({ preventScroll: true })
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-primary transition hover:bg-on-primary/15 focus-visible:outline-2 focus-visible:outline-on-primary"
              aria-label="إغلاق"
            >
              <Icon name="close" size={20} className="no-flip" />
            </button>
          </div>

          <div
            aria-live="polite"
            className="flex-1 space-y-md overflow-y-auto bg-surface-container-low/40 p-md"
          >
            {history.length === 0 && (
              <div className="space-y-md pt-1">
                <div className="flex gap-sm">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Icon name="smart_toy" size={18} className="no-flip" />
                  </div>
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-surface-container-lowest px-sm py-2 text-sm leading-relaxed text-on-surface shadow-sm ring-1 ring-outline-variant/40">
                    أهلاً! اسألني مثل «أعمل تعاقد إزاي؟» أو «أجدد اشتراك إزاي؟» وسأشرح لك باختصار من الدليل وأفتحلك الصفحة مع جولة تفاعلية.
                  </div>
                </div>
                {starterIntents.length > 0 && (
                  <div className="flex flex-wrap gap-xs pe-10" data-testid="chat-starter-suggestions">
                    {starterIntents.map((intent) => (
                      <button
                        key={intent.id}
                        type="button"
                        onClick={() => void send(intent.suggestedQuestionAr)}
                        className="rounded-full border border-outline-variant bg-surface-container-lowest px-sm py-1 text-xs text-on-surface-variant transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {intent.suggestedQuestionAr}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {history.map((entry) => (
              <div
                key={entry.id}
                className={`flex max-w-full gap-sm ${
                  entry.role === 'user' ? 'ms-auto flex-row-reverse' : 'me-auto flex-row'
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    entry.role === 'user'
                      ? 'bg-secondary/15 text-secondary'
                      : 'bg-primary/10 text-primary'
                  }`}
                >
                  <Icon
                    name={entry.role === 'user' ? 'person' : 'smart_toy'}
                    size={18}
                    className="no-flip"
                  />
                </div>
                <div
                  className={`max-w-[85%] px-sm py-2 text-sm leading-relaxed ${
                    entry.role === 'user'
                      ? 'rounded-2xl rounded-tl-sm bg-primary text-on-primary shadow-sm'
                      : 'rounded-2xl rounded-tr-sm bg-surface-container-lowest text-on-surface shadow-sm ring-1 ring-outline-variant/40'
                  }`}
                >
                  <p>{entry.text}</p>
                  {entry.role === 'bot' && renderBotExtras(entry)}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send()
            }}
            className="border-t border-outline-variant bg-surface-container-lowest p-sm"
          >
            <div className="flex items-center gap-sm rounded-xl border border-outline-variant bg-surface-container-low px-sm py-1 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
              <input
                ref={inputRef}
                id="chatbot-question-input"
                name="chatbot-question"
                data-testid="chatbot-input"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="اكتب سؤالك (مثال: أجدد اشتراك إزاي؟)"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm text-on-surface outline-none placeholder:text-on-surface-variant/70"
              />
              <button
                type="submit"
                data-testid="chatbot-send"
                disabled={!message.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-primary"
                aria-label="إرسال"
              >
                <Icon name="send" size={18} className="-scale-x-100" />
              </button>
            </div>
          </form>
        </div>
      )}

      {!isHeader && (
        <button
          ref={triggerRef}
          type="button"
          data-testid="chatbot-trigger"
          onClick={() => setOpen((v) => !v)}
          className={`flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-lg transition hover:bg-primary/90 hover:shadow-xl ${
            open ? 'ring-2 ring-primary/30 ring-offset-2 ring-offset-surface-container-lowest' : ''
          }`}
          aria-label={open ? 'إغلاق المساعد' : 'فتح المساعد'}
          aria-expanded={open}
        >
          <Icon name={open ? 'close' : 'support_agent'} size={open ? 24 : 28} className="no-flip" />
        </button>
      )}
    </div>
  )
}
