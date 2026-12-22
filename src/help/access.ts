import type { AuthUser } from '../api/types'
import { getUserRole, userHasPermission } from '../lib/access'
import { isCrmPageEnabled } from '../lib/crmPageVisibility'
import { canAccessRoute } from '../lib/permissions'
import { isKnownPermission } from './knownPermissions'
import { normalizeRoutePath } from './matcher'
import { extractHelpSections, KNOWN_HELP_FLAGS } from './parser'
import type { HelpAccessContext, HelpArticle, HelpFlagKey, HelpLocale } from './types'

const CONDITIONAL_BLOCK_RE =
  /<!--\s*requires:\s*([^>]+?)\s*-->([\s\S]*?)<!--\s*\/requires\s*-->/gi

/**
 * Strict fail-closed org toggle:
 * contextual_help_enabled must be explicitly `true` (served by backend DEFAULT_GENERAL).
 * Missing/null/false all hide contextual help rather than failing open.
 */
export function isContextualHelpEnabled(context: HelpAccessContext): boolean {
  if (context.featureFlags?.contextual_help_enabled === false) return false
  if (context.general?.contextual_help_enabled === false) return false
  if (context.featureFlags?.contextual_help_enabled === true) return true
  if (context.general?.contextual_help_enabled === true) return true
  return false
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

function isModuleExplicitlyEnabled(module: string, enabledModules?: string[] | null): boolean {
  // Fail-closed: missing or null enabledModules denies optional module articles.
  if (!Array.isArray(enabledModules)) return false
  return enabledModules.includes(module)
}

function isFlagAllowedFailClosed(flag: HelpFlagKey | string, context: HelpAccessContext): boolean {
  if (!KNOWN_HELP_FLAGS.has(flag)) return false

  if (flag === 'contextual_help_enabled') {
    return isContextualHelpEnabled(context)
  }

  if (flag === 'crm_tasks_enabled') {
    if (context.featureFlags?.crm_tasks_enabled === true) return true
    if (context.featureFlags?.crm_tasks_enabled === false) return false
    if (context.departmentId == null || !Array.isArray(context.departments)) return false
    const dept = context.departments.find((entry) => entry.id === context.departmentId)
    if (!dept || dept.settings?.crm_tasks_enabled !== true) return false
    return isCrmPageEnabled('tasks', context)
  }

  if (flag === 'crm_activities_enabled') {
    if (context.featureFlags?.crm_activities_enabled === true) return true
    if (context.featureFlags?.crm_activities_enabled === false) return false
    if (context.departmentId == null || !Array.isArray(context.departments)) return false
    const dept = context.departments.find((entry) => entry.id === context.departmentId)
    if (!dept || dept.settings?.crm_activities_enabled !== true) return false
    return isCrmPageEnabled('activities', context)
  }

  return context.featureFlags?.[flag as HelpFlagKey] === true
}

function sampleRouteFromPattern(pattern: string): string {
  return (
    normalizeRoutePath(pattern)
      .replace(/:[a-zA-Z0-9_]+/g, '1')
      .replace(/\/\*$/, '') || '/'
  )
}

function userSatisfiesPermissions(
  user: AuthUser,
  required: string[],
  mode: 'all' | 'any',
): boolean {
  if (required.length === 0) return true
  if (!Array.isArray(user.permissions) || user.permissions.length === 0) return false
  // Unknown permission keys fail closed immediately.
  if (required.some((key) => !isKnownPermission(key))) return false
  if (mode === 'any') {
    return required.some((perm) => userHasPermission(user, perm))
  }
  return required.every((perm) => userHasPermission(user, perm))
}

/**
 * Strips `<!-- requires: permA,permB --> ... <!-- /requires -->` blocks whenever the user
 * does not hold every listed known permission. Re-extracts article sections so neither UI
 * rendering nor instant search leaks gated workflows.
 */
export function filterArticleContentForUser(
  article: HelpArticle,
  user: AuthUser | null,
): HelpArticle {
  if (!CONDITIONAL_BLOCK_RE.test(article.bodyMarkdown)) {
    return article
  }
  CONDITIONAL_BLOCK_RE.lastIndex = 0

  const filteredBody = article.bodyMarkdown.replace(
    CONDITIONAL_BLOCK_RE,
    (_full, rawPerms: string, inner: string) => {
      if (!user) return ''
      const required = rawPerms
        .split(',')
        .map((key) => key.trim())
        .filter(Boolean)
      if (!required.length) return ''
      if (required.some((key) => !isKnownPermission(key))) return ''
      return userSatisfiesPermissions(user, required, 'all') ? inner.trim() : ''
    },
  )

  const sections = extractHelpSections(filteredBody)
  return {
    ...article,
    bodyMarkdown: filteredBody,
    goal: sections.goal,
    beforeStart: sections.beforeStart,
    stepsMarkdown: sections.stepsMarkdown,
    verify: sections.verify,
    impactWarning: sections.impactWarning,
    errorsMarkdown: sections.errorsMarkdown,
    steps: sections.steps,
    errors: sections.errors,
    troubleshooting: sections.troubleshooting,
  }
}

/**
 * Strict fail-closed visibility check (zero admin bypass):
 * - No user -> false
 * - Optional modules must be explicitly present in `enabledModules`
 * - Flags must be known and explicitly `true`
 * - Roles must match when specified
 * - Permissions must be known and explicitly held by `user.permissions`
 * - At least one attached route must pass `canAccessRoute`
 */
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
    if (!isModuleExplicitlyEnabled(mod, enabledModules)) return false
  }

  for (const flag of article.flags) {
    if (!isFlagAllowedFailClosed(flag, context)) return false
  }

  if (article.permissions.length > 0) {
    if (!userSatisfiesPermissions(user, article.permissions, article.permissionMode)) {
      return false
    }
  }

  if (article.roles.length > 0) {
    const role = getUserRole(user)
    if (!article.roles.includes(role)) return false
  }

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
  return articles
    .filter((article) => canViewHelpArticle(article, context))
    .map((article) => filterArticleContentForUser(article, context.user))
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
