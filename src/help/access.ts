import { getUserRole, isSuperAdmin, userHasPermission } from '../lib/access'
import { isCrmPageEnabled } from '../lib/crmPageVisibility'
import { isModuleEnabled } from '../lib/moduleVisibility'
import { canAccessRoute } from '../lib/permissions'
import { normalizeRoutePath } from './matcher'
import type { HelpAccessContext, HelpArticle, HelpFlagKey, HelpLocale } from './types'

export function isContextualHelpEnabled(context: HelpAccessContext): boolean {
  if (context.featureFlags?.contextual_help_enabled === false) return false
  if (context.general?.contextual_help_enabled === false) return false
  return true
}

export function resolveDefaultHelpLocale(
  general?: { default_locale?: 'ar' | 'en' | null } | null,
): HelpLocale {
  if (general?.default_locale === 'en') return 'en'
  if (general?.default_locale === 'ar') return 'ar'
  if (typeof document !== 'undefined' && document.documentElement.lang?.toLowerCase().startsWith('en')) {
    return 'en'
  }
  return 'ar'
}

function isFlagAllowed(flag: HelpFlagKey, context: HelpAccessContext): boolean {
  if (flag === 'contextual_help_enabled') {
    return isContextualHelpEnabled(context)
  }
  if (flag === 'crm_tasks_enabled') {
    return context.featureFlags?.crm_tasks_enabled !== false && isCrmPageEnabled('tasks', context)
  }
  if (flag === 'crm_activities_enabled') {
    return context.featureFlags?.crm_activities_enabled !== false && isCrmPageEnabled('activities', context)
  }
  const explicit = context.featureFlags?.[flag]
  if (explicit === false) return false
  return true
}

function sampleRouteFromPattern(pattern: string): string {
  return normalizeRoutePath(pattern)
    .replace(/:[a-zA-Z0-9_]+/g, '1')
    .replace(/\/\*$/, '') || '/'
}

export function canViewHelpArticle(
  article: HelpArticle,
  context: HelpAccessContext,
): boolean {
  const { user } = context
  if (!user) return false

  const enabledModules =
    context.enabledModules !== undefined
      ? context.enabledModules
      : user.organization?.enabled_modules

  for (const mod of article.modules) {
    if (!isModuleEnabled(mod, enabledModules)) return false
  }

  for (const flag of article.flags) {
    if (!isFlagAllowed(flag, context)) return false
  }

  const role = getUserRole(user)
  const adminBypass = isSuperAdmin(user) || user.roles?.some(({ name }) => name === 'Admin') === true

  if (article.roles.length > 0 && !article.roles.includes(role)) {
    // Allow users who explicitly hold one of the article's permissions even with a custom role label.
    const hasExplicitPerm =
      article.permissions.length > 0 &&
      article.permissions.some((perm) => userHasPermission(user, perm))
    if (!adminBypass && !hasExplicitPerm) return false
  }

  if (article.permissions.length > 0 && !adminBypass) {
    const hasAnyPerm = article.permissions.some((perm) => userHasPermission(user, perm))
    if (!hasAnyPerm) return false
  }

  // Ensure at least one route attached to this article is accessible to the current user
  // (respecting module toggles, administration CRM page flags, and strict route permissions).
  if (article.routes.length > 0) {
    const visibility = {
      departmentId: context.departmentId,
      departments: context.departments,
      enabledModules,
    }
    const anyAccessible = article.routes.some((pattern) =>
      canAccessRoute(sampleRouteFromPattern(pattern), user, visibility),
    )
    if (!anyAccessible) return false
  }

  return true
}

export function filterAccessibleHelpArticles(
  articles: HelpArticle[],
  context: HelpAccessContext,
): HelpArticle[] {
  return articles.filter((article) => canViewHelpArticle(article, context))
}

export function getRelatedHelpArticles(
  article: HelpArticle,
  allowedArticles: HelpArticle[],
): HelpArticle[] {
  if (!article.related.length) return []
  const byId = new Map(allowedArticles.map((entry) => [entry.id, entry]))
  const results: HelpArticle[] = []
  for (const relatedId of article.related) {
    if (relatedId === article.id) continue
    const target = byId.get(relatedId)
    if (target) results.push(target)
  }
  return results
}
