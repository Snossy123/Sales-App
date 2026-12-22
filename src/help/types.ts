import type { AuthUser, DemoRole, GeneralSettings } from '../api/types'
import type { CrmPageVisibilityContext } from '../lib/crmPageVisibility'
import type { OptionalModuleKey } from '../lib/moduleVisibility'

export type HelpLocale = 'ar' | 'en'

export type HelpSectionKey =
  | 'dashboard'
  | 'sales'
  | 'contracts'
  | 'installments'
  | 'review'
  | 'support'
  | 'customers'
  | 'inventory'
  | 'branches'
  | 'admin'
  | 'hrm'
  | 'accounting'
  | 'crm'
  | 'reports'
  | 'printing'
  | 'system'

export type HelpFlagKey =
  | 'contextual_help_enabled'
  | 'crm_tasks_enabled'
  | 'crm_activities_enabled'
  | 'reconciliation_enabled'
  | 'require_invoice_review'
  | 'enable_installation_fee'

export type HelpPermissionMode = 'all' | 'any'

export interface HelpArticleTroubleshootingItem {
  issue: string
  solution: string
}

export interface HelpArticleMeta {
  id: string
  locale: HelpLocale
  section: HelpSectionKey
  routes: string[]
  roles: DemoRole[]
  permissions: string[]
  permissionMode: HelpPermissionMode
  modules: OptionalModuleKey[]
  flags: HelpFlagKey[]
  /** Colloquial phrases, synonyms, and bilingual terms for forgiving instant search. */
  keywords: string[]
  title: string
  summary: string
  steps: string[]
  errors: string[]
  related: string[]
  updatedAt: string
}

export interface HelpArticle extends HelpArticleMeta {
  goal: string
  beforeStart: string
  verify: string
  impactWarning: string
  bodyMarkdown: string
  stepsMarkdown: string
  errorsMarkdown: string
  troubleshooting: HelpArticleTroubleshootingItem[]
  sourcePath: string
}

export interface HelpAccessContext extends CrmPageVisibilityContext {
  user: AuthUser | null
  general?: Pick<GeneralSettings, 'contextual_help_enabled' | 'default_locale'> | null
  featureFlags?: Partial<Record<HelpFlagKey, boolean | null | undefined>>
}

export interface HelpRouteTabDefinition {
  id: string
  labelAr: string
  labelEn: string
}

export interface HelpRouteDefinition {
  pattern: string
  section: HelpSectionKey
  labelAr: string
  labelEn: string
  redirect?: boolean
  excluded?: boolean
  tabs?: HelpRouteTabDefinition[]
}

export interface HelpRouteMatch {
  article: HelpArticle
  pattern: string
  score: number
}

export interface HelpCoverageEntry {
  pattern: string
  section: HelpSectionKey
  labelAr: string
  labelEn: string
  coveredAr: boolean
  coveredEn: boolean
  articleIds: string[]
  missingTabsAr: string[]
  missingTabsEn: string[]
}

export interface HelpCoverageReport {
  totalRoutes: number
  coveredBothCount: number
  coveredArCount: number
  coveredEnCount: number
  missingAr: HelpCoverageEntry[]
  missingEn: HelpCoverageEntry[]
  missingTabs: HelpCoverageEntry[]
  excludedRoutes: Array<{ pattern: string; reason: string }>
}

export type HelpTelemetryEvent =
  | { type: 'help_open'; routePattern: string | null; locale: HelpLocale; found: boolean }
  | { type: 'help_article_view'; articleId: string; locale: HelpLocale; source: 'route' | 'search' | 'related' | 'fallback' }
  | { type: 'help_search'; locale: HelpLocale; queryLength: number; resultCount: number }
  | { type: 'help_missing_route'; routePattern: string; locale: HelpLocale }
  | { type: 'help_locale_change'; locale: HelpLocale }
