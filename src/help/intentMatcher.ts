import { filterArticleContentForUser } from './access'
import {
  canAccessIntent,
  getAccessibleIntents,
  HELP_INTENT_REGISTRY,
  type HelpIntent,
} from './intentRegistry'
import { getHelpArticleById } from './registry'
import { normalizeHelpSearchText } from './search'
import type { HelpAccessContext, HelpLocale } from './types'

export const HIGH_CONFIDENCE_THRESHOLD = 0.55
export const LOW_CONFIDENCE_THRESHOLD = 0.25
export const MIN_RUNNER_UP_GAP = 0.12

const QUERY_FILLERS = new Set([
  'عايز',
  'عاوز',
  'عايزه',
  'محتاج',
  'ازاي',
  'فين',
  'وين',
  'منين',
  'اعمل',
  'اعمله',
  'نعمل',
  'اسجل',
  'اشرح',
  'قولي',
  'قول',
  'ممكن',
  'اريد',
  'كيف',
  'طريقه',
  'خطوات',
  'ايه',
  'هو',
  'هي',
  'علي',
  'في',
  'من',
  'الي',
  'عن',
  'مع',
  'لو',
  'سمحت',
  'how',
  'to',
  'the',
  'a',
  'an',
  'in',
  'of',
  'for',
  'where',
  'can',
  'i',
  'do',
  'my',
  'is',
  'please',
])

export type IntentResolutionStatus = 'matched' | 'ambiguous' | 'forbidden' | 'unknown'

export interface IntentCandidate {
  intent: HelpIntent
  rawScore: number
  confidence: number
}

export interface IntentResolution {
  status: IntentResolutionStatus
  /** Future AI resolver can return source: 'ai' while keeping the exact same contract. */
  source: 'deterministic' | 'ai'
  confidence: number
  intent?: HelpIntent
  /** Up to 3 closest permitted candidates (used for ambiguous disambiguation). */
  candidates: IntentCandidate[]
  /** Set ONLY when status === 'forbidden' without leaking routes, articles, or keys. */
  forbiddenMessage?: string
  /** Up to 3 safe starter suggestions strictly filtered by user permissions. */
  suggestedIntents: HelpIntent[]
}

/**
 * Plug-in contract so a future AI layer can map free-form wording onto existing
 * intent IDs without ever inventing steps, links, or executing actions.
 */
export interface IntentResolver {
  resolve: (
    query: string,
    context: HelpAccessContext,
  ) => IntentResolution | Promise<IntentResolution>
}

export function tokenizeArabicQuery(raw: string): {
  normalized: string
  tokens: string[]
  contentTokens: string[]
} {
  const normalized = normalizeHelpSearchText(raw)
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!normalized) {
    return { normalized: '', tokens: [], contentTokens: [] }
  }

  const tokens = normalized.split(' ').filter((token) => token.length >= 2)
  const contentTokens = tokens.filter((token) => !QUERY_FILLERS.has(token))

  return {
    normalized,
    tokens,
    contentTokens: contentTokens.length > 0 ? contentTokens : tokens,
  }
}

function stripArabicPrefix(token: string): string[] {
  const variants = new Set<string>([token])
  if (token.length > 4 && token.startsWith('وال')) {
    variants.add(token.slice(3))
  }
  if (token.length > 3 && token.startsWith('ال')) {
    variants.add(token.slice(2))
  }
  if (token.length > 3 && /^[بفوكال]/.test(token)) {
    const stripped = token.slice(1)
    if (stripped.length >= 3) variants.add(stripped)
  }
  // Light Arabic present-tense prefix stripping (e.g. "أجدد" -> "جدد", "ننقل" -> "نقل")
  if (token.length > 3 && /^[انتي]/.test(token)) {
    const stripped = token.slice(1)
    if (stripped.length >= 3) variants.add(stripped)
  }
  return Array.from(variants)
}

const GENERIC_ACTION_TOKENS = new Set([
  'تسجيل',
  'اضافه',
  'اضيف',
  'جديد',
  'جديده',
  'طلب',
  'انشاء',
  'تعديل',
  'عمل',
  'اعمل',
  'جهاز',
  'اجهزه',
  'عقد',
])

function scoreIntentAgainstQuery(
  intent: HelpIntent,
  normalizedQuery: string,
  contentTokens: string[],
): { rawScore: number; confidence: number } {
  if (!normalizedQuery || contentTokens.length === 0) {
    return { rawScore: 0, confidence: 0 }
  }

  const titleNorm = normalizeHelpSearchText(intent.titleAr)
  const titleEnNorm = normalizeHelpSearchText(intent.titleEn)
  const expandedQueryTokens = contentTokens.map(stripArabicPrefix)

  let rawScore = 0
  let bestPhraseCoverage = 0

  if (normalizedQuery === titleNorm || normalizedQuery === titleEnNorm) {
    rawScore += 18
    bestPhraseCoverage = 1
  } else if (titleNorm && normalizedQuery.includes(titleNorm)) {
    rawScore += 12
    bestPhraseCoverage = Math.max(bestPhraseCoverage, 0.9)
  }

  let matchedKeywordCount = 0
  let bestKeywordScore = 0

  for (const keyword of intent.keywords) {
    const kwNorm = normalizeHelpSearchText(keyword)
    if (!kwNorm) continue

    if (normalizedQuery === kwNorm) {
      bestKeywordScore = Math.max(bestKeywordScore, 16)
      bestPhraseCoverage = 1
      matchedKeywordCount++
      continue
    }

    if (kwNorm.includes(' ') && normalizedQuery.includes(kwNorm)) {
      bestKeywordScore = Math.max(bestKeywordScore, 12 + Math.min(4, kwNorm.split(' ').length))
      bestPhraseCoverage = Math.max(bestPhraseCoverage, 0.88)
      matchedKeywordCount++
      continue
    }

    if (!kwNorm.includes(' ')) {
      const kwVariants = stripArabicPrefix(kwNorm)
      const exactTokenHit = expandedQueryTokens.some((qVars) =>
        qVars.some((qv) => kwVariants.includes(qv)),
      )
      if (exactTokenHit) {
        bestKeywordScore = Math.max(bestKeywordScore, 8)
        matchedKeywordCount++
        continue
      }

      const partialHit =
        kwNorm.length >= 3 &&
        expandedQueryTokens.some((qVars) =>
          qVars.some(
            (qv) =>
              qv.length >= 3 &&
              (qv.includes(kwNorm) || kwNorm.includes(qv)),
          ),
        )
      if (partialHit) {
        bestKeywordScore = Math.max(bestKeywordScore, 4.5)
        matchedKeywordCount++
      }
    } else {
      // Multi-word keyword partial token coverage
      const kwTokens = kwNorm.split(' ').filter((t) => t.length >= 2)
      const hits = kwTokens.filter((kt) => {
        const ktVars = stripArabicPrefix(kt)
        return expandedQueryTokens.some((qVars) =>
          qVars.some(
            (qv) =>
              ktVars.includes(qv) ||
              (qv.length >= 3 && kt.length >= 3 && (qv.includes(kt) || kt.includes(qv))),
          ),
        )
      }).length
      if (hits > 0) {
        // Weight domain-specific tokens higher than generic verbs like "تسجيل" / "إضافة" / "جديد".
        const specificHits = kwTokens.filter((kt) => {
          if (GENERIC_ACTION_TOKENS.has(kt)) return false
          const ktVars = stripArabicPrefix(kt)
          return expandedQueryTokens.some((qVars) =>
            qVars.some(
              (qv) =>
                ktVars.includes(qv) ||
                (qv.length >= 3 && kt.length >= 3 && (qv.includes(kt) || kt.includes(qv))),
            ),
          )
        }).length
        if (specificHits === 0) continue
        const ratio = hits / kwTokens.length
        bestPhraseCoverage = Math.max(bestPhraseCoverage, ratio)
        bestKeywordScore = Math.max(bestKeywordScore, ratio * 11)
        if (hits >= 2 || ratio >= 0.5) matchedKeywordCount++
      }
    }
  }

  rawScore += bestKeywordScore

  // Title token coverage bonus
  const titleTokens = titleNorm.split(' ').filter((t) => t.length >= 2 && !QUERY_FILLERS.has(t))
  const titleHits = titleTokens.filter((tt) => {
    const ttVars = stripArabicPrefix(tt)
    return expandedQueryTokens.some((qVars) =>
      qVars.some(
        (qv) =>
          ttVars.includes(qv) ||
          (qv.length >= 3 && tt.length >= 3 && (qv.includes(tt) || tt.includes(qv))),
      ),
    )
  }).length

  if (titleHits > 0 && titleTokens.length > 0) {
    const titleRatio = titleHits / titleTokens.length
    rawScore += titleRatio * 6
    bestPhraseCoverage = Math.max(bestPhraseCoverage, titleRatio)
  }

  // Slight bonus when multiple synonyms confirm the same intent
  if (matchedKeywordCount > 1) {
    rawScore += Math.min(3.5, (matchedKeywordCount - 1) * 0.9)
  }

  if (rawScore <= 0) {
    return { rawScore: 0, confidence: 0 }
  }

  // Deterministic normalized confidence in [0, 1]
  const baseConfidence = Math.min(1, rawScore / 15)
  const confidence = Math.round(Math.max(baseConfidence, bestPhraseCoverage * 0.72) * 100) / 100

  return { rawScore, confidence }
}

/**
 * Deterministic Arabic/English intent matcher.
 * Strictly permission-aware: never suggests, links, or reveals unauthorized task data.
 */
export function resolveIntentDeterministic(
  rawQuery: string,
  context: HelpAccessContext,
): IntentResolution {
  const { normalized, contentTokens } = tokenizeArabicQuery(rawQuery)
  const accessible = getAccessibleIntents(context)
  const defaultSuggestions = accessible.slice(0, 3)

  if (!normalized || contentTokens.length === 0) {
    return {
      status: 'unknown',
      source: 'deterministic',
      confidence: 0,
      candidates: [],
      suggestedIntents: defaultSuggestions,
    }
  }

  const allScored: Array<IntentCandidate & { allowed: boolean }> = HELP_INTENT_REGISTRY.map(
    (intent) => {
      const { rawScore, confidence } = scoreIntentAgainstQuery(intent, normalized, contentTokens)
      return {
        intent,
        rawScore,
        confidence,
        allowed: canAccessIntent(intent, context),
      }
    },
  )
    .filter((entry) => entry.rawScore > 0)
    .sort((a, b) => b.rawScore - a.rawScore || a.intent.id.localeCompare(b.intent.id))

  const topAny = allScored[0]
  const permittedScored = allScored.filter((entry) => entry.allowed)
  const topPermitted = permittedScored[0]
  const secondPermitted = permittedScored[1]

  // If the user explicitly asked for a task they are NOT allowed to access,
  // respond clearly without leaking its route, tour, guide, or internal permission keys.
  if (
    topAny &&
    !topAny.allowed &&
    topAny.confidence >= HIGH_CONFIDENCE_THRESHOLD &&
    (!topPermitted || topAny.rawScore > topPermitted.rawScore + 2)
  ) {
    return {
      status: 'forbidden',
      source: 'deterministic',
      confidence: topAny.confidence,
      candidates: [],
      forbiddenMessage:
        'هذه المهمة غير متاحة لصلاحياتك الحالية. يمكنك التواصل مع مدير النظام إذا كنت تحتاج الوصول إليها.',
      suggestedIntents: defaultSuggestions,
    }
  }

  if (!topPermitted || topPermitted.confidence < LOW_CONFIDENCE_THRESHOLD) {
    // Also handle low-confidence match on a forbidden-only intent gently as unknown
    // (or forbidden only when confident, above) to avoid leaking existence of restricted areas.
    return {
      status: 'unknown',
      source: 'deterministic',
      confidence: topPermitted?.confidence ?? 0,
      candidates: [],
      suggestedIntents: defaultSuggestions,
    }
  }

  const gap = secondPermitted ? topPermitted.confidence - secondPermitted.confidence : 1
  const isClearMatch =
    topPermitted.confidence >= HIGH_CONFIDENCE_THRESHOLD &&
    (!secondPermitted || gap >= MIN_RUNNER_UP_GAP || topPermitted.rawScore >= secondPermitted.rawScore + 4)

  if (isClearMatch) {
    const related = topPermitted.intent.relatedIntentIds
      .map((id) => accessible.find((item) => item.id === id))
      .filter((item): item is HelpIntent => Boolean(item))
      .slice(0, 3)

    return {
      status: 'matched',
      source: 'deterministic',
      confidence: topPermitted.confidence,
      intent: topPermitted.intent,
      candidates: permittedScored.slice(0, 3).map(({ intent, rawScore, confidence }) => ({
        intent,
        rawScore,
        confidence,
      })),
      suggestedIntents: related.length > 0 ? related : defaultSuggestions.filter((i) => i.id !== topPermitted.intent.id).slice(0, 3),
    }
  }

  // Low/ambiguous confidence: offer up to 3 closest permitted tasks to choose from.
  const top3 = permittedScored.slice(0, 3).map(({ intent, rawScore, confidence }) => ({
    intent,
    rawScore,
    confidence,
  }))

  return {
    status: 'ambiguous',
    source: 'deterministic',
    confidence: topPermitted.confidence,
    candidates: top3,
    suggestedIntents: top3.map((c) => c.intent),
  }
}

export const deterministicIntentResolver: IntentResolver = {
  resolve: resolveIntentDeterministic,
}

export interface IntentExplanation {
  title: string
  summary: string
  goal?: string
  articleId: string
  source: 'guide'
}

/**
 * Single source of truth: derives the concise chatbot explanation straight from
 * the Guide markdown article, filtered by the current user's permissions.
 */
export function getIntentExplanationFromGuide(
  intent: HelpIntent,
  context: HelpAccessContext,
  locale: HelpLocale = 'ar',
): IntentExplanation {
  const rawArticle = getHelpArticleById(intent.guideArticleId, locale)
  if (!rawArticle) {
    return {
      title: locale === 'ar' ? intent.titleAr : intent.titleEn,
      summary: locale === 'ar' ? intent.breadcrumbAr : intent.titleEn,
      articleId: intent.guideArticleId,
      source: 'guide',
    }
  }

  const safeArticle = filterArticleContentForUser(rawArticle, context.user)
  return {
    title: safeArticle.title,
    summary: safeArticle.summary,
    goal: safeArticle.goal || undefined,
    articleId: safeArticle.id,
    source: 'guide',
  }
}
