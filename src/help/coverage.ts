import { matchRoutePattern } from './matcher'
import { EXCLUDED_HELP_ROUTES, STAFF_ROUTES_CATALOG } from './routesCatalog'
import type { HelpArticle, HelpCoverageEntry, HelpCoverageReport } from './types'

function sampleFromPattern(pattern: string): string {
  return pattern.replace(/:([a-zA-Z0-9_]+)/g, 'sample-$1')
}

export function buildHelpCoverageReport(
  articlesAr: HelpArticle[],
  articlesEn: HelpArticle[],
  routes = STAFF_ROUTES_CATALOG,
): HelpCoverageReport {
  const activeRoutes = routes.filter((route) => !route.redirect && !route.excluded)
  const entries: HelpCoverageEntry[] = activeRoutes.map((route) => {
    const sample = sampleFromPattern(route.pattern)
    const arMatches = articlesAr.filter((article) =>
      article.routes.some((pattern) => matchRoutePattern(pattern, sample) !== null),
    )
    const enMatches = articlesEn.filter((article) =>
      article.routes.some((pattern) => matchRoutePattern(pattern, sample) !== null),
    )
    const articleIds = Array.from(
      new Set([...arMatches.map((a) => a.id), ...enMatches.map((a) => a.id)]),
    )

    const arBody = arMatches.map((a) => a.bodyMarkdown).join('\n')
    const enBody = enMatches.map((a) => a.bodyMarkdown).join('\n').toLowerCase()
    const missingTabsAr = (route.tabs ?? [])
      .filter((tab) => !arBody.includes(tab.labelAr))
      .map((tab) => tab.labelAr)
    const missingTabsEn = (route.tabs ?? [])
      .filter((tab) => !enBody.includes(tab.labelEn.toLowerCase()))
      .map((tab) => tab.labelEn)

    return {
      pattern: route.pattern,
      section: route.section,
      labelAr: route.labelAr,
      labelEn: route.labelEn,
      coveredAr: arMatches.length > 0,
      coveredEn: enMatches.length > 0,
      articleIds,
      missingTabsAr,
      missingTabsEn,
    }
  })

  const missingAr = entries.filter((entry) => !entry.coveredAr)
  const missingEn = entries.filter((entry) => !entry.coveredEn)
  const missingTabs = entries.filter(
    (entry) => entry.missingTabsAr.length > 0 || entry.missingTabsEn.length > 0,
  )
  const coveredBothCount = entries.filter((entry) => entry.coveredAr && entry.coveredEn).length

  return {
    totalRoutes: entries.length,
    coveredBothCount,
    coveredArCount: entries.length - missingAr.length,
    coveredEnCount: entries.length - missingEn.length,
    missingAr,
    missingEn,
    missingTabs,
    excludedRoutes: EXCLUDED_HELP_ROUTES,
  }
}
