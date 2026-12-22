import type { HelpArticle, HelpRouteMatch } from './types'

export function normalizeRoutePath(input: string): string {
  const withoutHash = input.split('#')[0] ?? '/'
  const withoutQuery = withoutHash.split('?')[0] ?? '/'
  const trimmed = withoutQuery.trim().toLowerCase()
  if (!trimmed || trimmed === '/') return '/'
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return withLeadingSlash.replace(/\/+$/, '') || '/'
}

/**
 * Matches a normalized pathname against a route pattern supporting `:param` segments
 * and trailing `/*` wildcard. Returns a positive specificity score or null when unmatched.
 */
export function matchRoutePattern(pattern: string, pathname: string): number | null {
  const normPattern = normalizeRoutePath(pattern)
  const normPath = normalizeRoutePath(pathname)

  if (normPattern === normPath) {
    return 1000 + normPattern.split('/').length * 10
  }

  const patternParts = normPattern === '/' ? [] : normPattern.split('/').slice(1)
  const pathParts = normPath === '/' ? [] : normPath.split('/').slice(1)

  if (patternParts.length === 0) return null

  const hasWildcard = patternParts[patternParts.length - 1] === '*'
  if (hasWildcard) {
    const baseParts = patternParts.slice(0, -1)
    if (pathParts.length < baseParts.length) return null
    let score = 50
    for (let i = 0; i < baseParts.length; i += 1) {
      const part = baseParts[i]
      if (part.startsWith(':')) {
        if (!pathParts[i]) return null
        score += 5
      } else if (part === pathParts[i]) {
        score += 20
      } else {
        return null
      }
    }
    return score
  }

  if (patternParts.length !== pathParts.length) return null

  let score = 200
  for (let i = 0; i < patternParts.length; i += 1) {
    const part = patternParts[i]
    const actual = pathParts[i]
    if (!actual) return null
    if (part.startsWith(':')) {
      score += 10
    } else if (part === actual) {
      score += 40
    } else {
      return null
    }
  }
  return score
}

export function findBestArticleForRoute(
  articles: HelpArticle[],
  pathname: string,
): HelpRouteMatch | null {
  let best: HelpRouteMatch | null = null

  for (const article of articles) {
    for (const pattern of article.routes) {
      const score = matchRoutePattern(pattern, pathname)
      if (score == null) continue
      if (!best || score > best.score) {
        best = { article, pattern, score }
      }
    }
  }

  return best
}

export function findClosestSectionArticles(
  articles: HelpArticle[],
  pathname: string,
  limit = 4,
): HelpArticle[] {
  const normPath = normalizeRoutePath(pathname)
  const segments = normPath.split('/').filter(Boolean)
  const firstSegment = segments[0] ?? ''

  const scored = articles.map((article) => {
    let score = 0
    for (const pattern of article.routes) {
      const normPattern = normalizeRoutePath(pattern)
      const pSegments = normPattern.split('/').filter(Boolean)
      if (firstSegment && pSegments[0] === firstSegment) score += 20
      const common = pSegments.filter((seg, idx) => seg && seg === segments[idx]).length
      score += common * 15
    }
    if (firstSegment && article.section.includes(firstSegment)) {
      score += 10
    }
    return { article, score }
  })

  return scored
    .sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title))
    .slice(0, limit)
    .map((entry) => entry.article)
}
