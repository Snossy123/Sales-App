import type { HelpIntentId } from './intentRegistry'
import type { TourId } from '../tours/types'

export const HELP_ANALYTICS_STORAGE_KEY = 'gps-help-intent-analytics-v1'
const MAX_STORED_EVENTS = 250

export type HelpAnalyticsEventType =
  | 'intent_query'
  | 'intent_selected'
  | 'tour_started'
  | 'tour_step_viewed'
  | 'tour_completed'
  | 'tour_cancelled'

export type HelpAnalyticsOutcome = 'matched' | 'ambiguous' | 'forbidden' | 'unknown' | 'selected'
export type HelpAnalyticsSource = 'chat' | 'guide' | 'deep_link' | 'button'

export interface HelpAnalyticsEvent {
  type: HelpAnalyticsEventType
  timestamp: string
  source: HelpAnalyticsSource
  intent_id: HelpIntentId | null
  outcome?: HelpAnalyticsOutcome
  confidence?: number
  tour_id?: TourId | null
  step_id?: string | null
  step_index?: number | null
  /** ONLY populated for unknown/ambiguous queries after strict PII redaction. */
  redacted_query?: string | null
}

/**
 * Strips phone numbers, national IDs, emails, and long numeric identifiers
 * (serials, invoice numbers, account numbers) before storing unknown questions.
 */
export function redactSensitiveText(input: string): string {
  const trimmed = input.trim().replace(/\s+/g, ' ')
  if (!trimmed) return ''

  const redacted = trimmed
    // Email addresses
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[بريد]')
    // International / Egyptian mobile numbers (supports +20, 0020, 01x, Arabic-Indic digits)
    .replace(/(?:\+?20|0020)?[\s-]*(?:0)?1[0125][\d٠-٩\s-]{8,12}/g, '[رقم]')
    // National IDs & long numeric identifiers (6+ digits, ASCII or Arabic-Indic)
    .replace(/[\d٠-٩]{6,}/g, '[رقم]')
    // Potential serial / reference codes combining letters + 4+ digits
    .replace(/\b[A-Za-z]{1,6}[-_/]?[\d٠-٩]{4,}\b/g, '[مرجع]')
    .replace(/\s+/g, ' ')
    .trim()

  return redacted.slice(0, 120)
}

function readStoredEvents(): HelpAnalyticsEvent[] {
  try {
    const raw = localStorage.getItem(HELP_ANALYTICS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as HelpAnalyticsEvent[]) : []
  } catch {
    return []
  }
}

function writeStoredEvents(events: HelpAnalyticsEvent[]): void {
  try {
    const bounded = events.slice(-MAX_STORED_EVENTS)
    localStorage.setItem(HELP_ANALYTICS_STORAGE_KEY, JSON.stringify(bounded))
  } catch {
    // Storage unavailable (private browsing / quota) — never disrupt user flow.
  }
}

export function recordHelpAnalyticsEvent(
  event: Omit<HelpAnalyticsEvent, 'timestamp'> & { raw_query?: string },
): HelpAnalyticsEvent {
  const shouldKeepQuery =
    (event.outcome === 'unknown' || event.outcome === 'ambiguous') &&
    typeof event.raw_query === 'string'

  const sanitized: HelpAnalyticsEvent = {
    type: event.type,
    timestamp: new Date().toISOString(),
    source: event.source,
    intent_id: event.intent_id ?? null,
    ...(event.outcome ? { outcome: event.outcome } : {}),
    ...(typeof event.confidence === 'number' ? { confidence: event.confidence } : {}),
    ...(event.tour_id !== undefined ? { tour_id: event.tour_id } : {}),
    ...(event.step_id !== undefined ? { step_id: event.step_id } : {}),
    ...(event.step_index !== undefined ? { step_index: event.step_index } : {}),
    redacted_query: shouldKeepQuery ? redactSensitiveText(event.raw_query!) : null,
  }

  const next = readStoredEvents()
  next.push(sanitized)
  writeStoredEvents(next)

  return sanitized
}

export function getHelpAnalyticsEvents(): HelpAnalyticsEvent[] {
  return readStoredEvents()
}

export function clearHelpAnalyticsEvents(): void {
  try {
    localStorage.removeItem(HELP_ANALYTICS_STORAGE_KEY)
  } catch {
    // Ignore storage unavailability.
  }
}

export interface UnknownIntentSummaryRow {
  query: string
  count: number
  lastSeen: string
  outcome: 'unknown' | 'ambiguous'
}

export function getUnknownIntentsSummary(): UnknownIntentSummaryRow[] {
  const buckets = new Map<string, UnknownIntentSummaryRow>()

  for (const event of readStoredEvents()) {
    if (event.type !== 'intent_query') continue
    if (event.outcome !== 'unknown' && event.outcome !== 'ambiguous') continue
    const query = (event.redacted_query ?? '').trim()
    if (!query) continue

    const existing = buckets.get(query)
    if (existing) {
      existing.count += 1
      if (event.timestamp > existing.lastSeen) existing.lastSeen = event.timestamp
    } else {
      buckets.set(query, {
        query,
        count: 1,
        lastSeen: event.timestamp,
        outcome: event.outcome,
      })
    }
  }

  return Array.from(buckets.values()).sort(
    (a, b) => b.count - a.count || b.lastSeen.localeCompare(a.lastSeen),
  )
}

export interface TourAnalyticsSummaryRow {
  tourId: string
  started: number
  completed: number
  cancelled: number
  lastStoppedStepId: string | null
  dropOffSteps: Record<string, number>
}

export function getTourAnalyticsSummary(): TourAnalyticsSummaryRow[] {
  const byTour = new Map<string, TourAnalyticsSummaryRow>()

  for (const event of readStoredEvents()) {
    if (!event.tour_id) continue
    if (
      event.type !== 'tour_started' &&
      event.type !== 'tour_completed' &&
      event.type !== 'tour_cancelled'
    ) {
      continue
    }

    let row = byTour.get(event.tour_id)
    if (!row) {
      row = {
        tourId: event.tour_id,
        started: 0,
        completed: 0,
        cancelled: 0,
        lastStoppedStepId: null,
        dropOffSteps: {},
      }
      byTour.set(event.tour_id, row)
    }

    if (event.type === 'tour_started') row.started += 1
    if (event.type === 'tour_completed') row.completed += 1
    if (event.type === 'tour_cancelled') {
      row.cancelled += 1
      if (event.step_id) {
        row.lastStoppedStepId = event.step_id
        row.dropOffSteps[event.step_id] = (row.dropOffSteps[event.step_id] ?? 0) + 1
      }
    }
  }

  return Array.from(byTour.values()).sort((a, b) => b.started - a.started)
}
