import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AuthUser } from '../api/types'
import {
  canViewHelpArticle,
  filterAccessibleHelpArticles,
  getRelatedHelpArticles,
  isContextualHelpEnabled,
} from './access'
import { buildHelpCoverageReport } from './coverage'
import { KNOWN_PERMISSIONS, isKnownPermission } from './knownPermissions'
import { findBestArticleForRoute, findClosestSectionArticles, matchRoutePattern } from './matcher'
import { parseHelpArticle } from './parser'
import { getAllHelpArticles } from './registry'
import { EXCLUDED_HELP_ROUTES, STAFF_ROUTES_CATALOG } from './routesCatalog'
import { searchHelpArticles } from './search'
import { emitHelpTelemetry, setHelpTelemetryListener } from './telemetry'
import type { HelpTelemetryEvent } from './types'

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 1,
    name: 'Test User',
    email: 'staff@example.test',
    organization_id: 1,
    demo_role: 'sales',
    roles: [{ id: 1, name: 'Sales', name_ar: 'مبيعات' }],
    permissions: ['dashboard.view', 'sales.pos.new', 'customers.view', 'inventory.gps.view'],
    organization: {
      id: 1,
      name: 'Demo Org',
      enabled_modules: ['crm', 'hrm', 'accounting'],
    },
    ...overrides,
  }
}

function makeFullAdminUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return makeUser({
    demo_role: 'super_admin',
    roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
    permissions: Array.from(KNOWN_PERMISSIONS),
    ...overrides,
  })
}

describe('GPS Contextual Help Registry, Parity & Strict Structure', () => {
  const arArticles = getAllHelpArticles('ar')
  const enArticles = getAllHelpArticles('en')

  it('loads paired AR/EN split articles with all 6 mandatory sections and keywords', () => {
    expect(arArticles.length).toBeGreaterThanOrEqual(55)
    expect(enArticles.length).toBe(arArticles.length)

    const enById = new Map(enArticles.map((article) => [article.id, article]))
    for (const ar of arArticles) {
      const en = enById.get(ar.id)
      expect(en, `missing EN article for ${ar.id}`).toBeDefined()
      expect(ar.routes).toEqual(en!.routes)
      expect(ar.roles).toEqual(en!.roles)
      expect(ar.permissions).toEqual(en!.permissions)
      expect(ar.permissionMode).toEqual(en!.permissionMode)
      expect(ar.modules).toEqual(en!.modules)
      expect(ar.flags).toEqual(en!.flags)
      expect(ar.keywords.length, `${ar.id} AR missing keywords`).toBeGreaterThan(0)
      expect(en!.keywords.length, `${en!.id} EN missing keywords`).toBeGreaterThan(0)
      expect(ar.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(en!.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(ar.goal.length, `${ar.id} AR missing goal`).toBeGreaterThan(10)
      expect(en!.goal.length, `${en!.id} EN missing goal`).toBeGreaterThan(10)
      expect(ar.beforeStart.length, `${ar.id} AR missing beforeStart`).toBeGreaterThan(10)
      expect(en!.beforeStart.length, `${en!.id} EN missing beforeStart`).toBeGreaterThan(10)
      expect(ar.steps.length, `${ar.id} AR missing steps`).toBeGreaterThan(0)
      expect(en!.steps.length, `${en!.id} EN missing steps`).toBeGreaterThan(0)
      expect(ar.verify.length, `${ar.id} AR missing verify`).toBeGreaterThan(10)
      expect(en!.verify.length, `${en!.id} EN missing verify`).toBeGreaterThan(10)
      expect(ar.impactWarning.length, `${ar.id} AR missing impactWarning`).toBeGreaterThan(10)
      expect(en!.impactWarning.length, `${en!.id} EN missing impactWarning`).toBeGreaterThan(10)
      expect(ar.troubleshooting.length, `${ar.id} AR missing troubleshooting`).toBeGreaterThan(0)
      expect(en!.troubleshooting.length, `${en!.id} EN missing troubleshooting`).toBeGreaterThan(0)
      for (const item of [...ar.troubleshooting, ...en!.troubleshooting]) {
        expect(item.issue.includes('**'), `stray ** in issue of ${ar.id}: ${item.issue}`).toBe(false)
        expect(item.solution.startsWith('**'), `stray leading ** in solution of ${ar.id}: ${item.solution}`).toBe(false)
      }
    }
  })

  it('rejects unknown or removed permission keys across every article', () => {
    for (const article of getAllHelpArticles()) {
      for (const perm of article.permissions) {
        expect(isKnownPermission(perm), `unknown permission "${perm}" in ${article.id}`).toBe(true)
      }
      const conditionalMatches = article.bodyMarkdown.matchAll(/<!--\s*requires:\s*([^>]+?)\s*-->/gi)
      for (const match of conditionalMatches) {
        const reqs = match[1].split(',').map((item) => item.trim()).filter(Boolean)
        for (const perm of reqs) {
          expect(isKnownPermission(perm), `unknown conditional permission "${perm}" in ${article.id}`).toBe(true)
        }
      }
    }
  })

  it('keeps user-facing prose free of leaked internal keys, real phones, or secrets', () => {
    const phonePattern = /\b01[0125]\d{8}\b/
    const secretPattern = /(sk-[a-zA-Z0-9]{16,}|AKIA[0-9A-Z]{16}|Bearer\s+[a-zA-Z0-9._-]{20,})/
    const techLeakPattern = /\b(crm_tasks_enabled|crm_activities_enabled|contextual_help_enabled|crm\.tasks\.view|payments\.refund|sales\.invoices\.delete|trash\.force_delete|installments\.reconcile|installments\.waive_late_fee)\b/

    for (const article of getAllHelpArticles()) {
      const visibleProse = article.bodyMarkdown.replace(/<!--[\s\S]*?-->/g, '')
      expect(phonePattern.test(visibleProse), `phone leaked in ${article.id}`).toBe(false)
      expect(secretPattern.test(visibleProse), `secret leaked in ${article.id}`).toBe(false)
      expect(techLeakPattern.test(visibleProse), `technical key leaked in ${article.id} (${article.locale})`).toBe(false)
    }
  })

  it('keeps routes.tsx in sync with STAFF_ROUTES_CATALOG and covers 100% of active routes and tabs', () => {
    const routesSource = readFileSync(path.resolve(process.cwd(), 'src/app/routes.tsx'), 'utf8')
    const catalogPatterns = new Set([
      ...STAFF_ROUTES_CATALOG.map((r) => r.pattern),
      ...EXCLUDED_HELP_ROUTES.map((r) => r.pattern),
    ])

    const routePaths = Array.from(routesSource.matchAll(/path="([^"]+)"/g)).map((m) => m[1])
    for (const rawPath of routePaths) {
      if (rawPath === '*') continue
      const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
      // Skip nested portal paths rendered under /portal layout
      if (['invoices', 'ledger', 'order-requests'].includes(rawPath)) continue
      expect(catalogPatterns.has(normalized), `route "${normalized}" from routes.tsx missing in catalog`).toBe(true)
    }

    const report = buildHelpCoverageReport(arArticles, enArticles)
    expect(report.missingAr, `missing AR routes: ${report.missingAr.map((e) => e.pattern).join(', ')}`).toEqual([])
    expect(report.missingEn, `missing EN routes: ${report.missingEn.map((e) => e.pattern).join(', ')}`).toEqual([])
    expect(report.missingTabs, `missing tabs: ${JSON.stringify(report.missingTabs)}`).toEqual([])
    expect(report.coveredBothCount).toBe(report.totalRoutes)
  })

  it('splits collection routes into separate single-purpose articles', () => {
    expect(findBestArticleForRoute(arArticles, '/installments')?.article.id).toBe('installments-collection')
    expect(findBestArticleForRoute(arArticles, '/installments/assignments')?.article.id).toBe('collection-assignments')
    expect(findBestArticleForRoute(arArticles, '/call-center/collections')?.article.id).toBe('external-collections')
    expect(findBestArticleForRoute(arArticles, '/admin/collection-accounts')?.article.id).toBe('collection-accounts')
  })
})

describe('Contextual Help Route Matching', () => {
  const arArticles = getAllHelpArticles('ar')

  it('matches dynamic routes and picks the most specific guide', () => {
    expect(matchRoutePattern('/invoices/:id', '/invoices/42')).not.toBeNull()
    expect(findBestArticleForRoute(arArticles, '/invoices/review')?.article.id).toBe('invoice-review')
    expect(findBestArticleForRoute(arArticles, '/invoices/review/15')?.article.id).toBe('invoice-review')
    expect(findBestArticleForRoute(arArticles, '/invoices/15/edit')?.article.id).toBe('contract-edit')
    expect(findBestArticleForRoute(arArticles, '/invoices/15/ownership-transfer-contract')?.article.id).toBe('ownership-transfer')
    expect(findBestArticleForRoute(arArticles, '/invoices/15/contract-print')?.article.id).toBe('printing-contracts')
    expect(findBestArticleForRoute(arArticles, '/payments/77/receipt')?.article.id).toBe('printing-receipt')
    expect(findBestArticleForRoute(arArticles, '/customers/12')?.article.id).toBe('customer-detail')
    expect(findBestArticleForRoute(arArticles, '/contracts/12')?.article.id).toBe('contract-detail')
    expect(findBestArticleForRoute(arArticles, '/admin/roles/5/permissions')?.article.id).toBe('admin-roles')
    expect(findBestArticleForRoute(arArticles, '/non-existent-route')).toBeNull()

    const closest = findClosestSectionArticles(arArticles, '/inventory/unknown-subpage', 3)
    expect(closest.some((item) => item.section === 'inventory')).toBe(true)
  })
})

describe('Contextual Help Fail-Closed Access Control', () => {
  const arArticles = getAllHelpArticles('ar')
  const enArticles = getAllHelpArticles('en')

  it('denies all permission-gated articles for zero-permission users even with super_admin role label', () => {
    const zeroPermAdmin = makeUser({
      demo_role: 'super_admin',
      roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
      permissions: [],
    })

    const allowedIds = new Set(filterAccessibleHelpArticles(arArticles, { user: zeroPermAdmin }).map((a) => a.id))
    expect(allowedIds.has('global-search')).toBe(true)
    expect(allowedIds.has('account-and-help')).toBe(true)
    expect(allowedIds.has('dashboard')).toBe(false)
    expect(allowedIds.has('system-settings')).toBe(false)
    expect(allowedIds.has('admin-roles')).toBe(false)
    expect(allowedIds.has('payments-reversal')).toBe(false)
    expect(allowedIds.has('installments-collection')).toBe(false)
    expect(allowedIds.has('collection-accounts')).toBe(false)
  })

  it('grants system-settings help article to AdministrationManager only when system.settings.manage is present', () => {
    const managerWithPerm = makeUser({
      roles: [{ id: 2, name: 'AdministrationManager', name_ar: 'مدير الإدارة' }],
      permissions: ['system.settings.manage'],
    })
    const managerWithoutPerm = makeUser({
      roles: [{ id: 2, name: 'AdministrationManager', name_ar: 'مدير الإدارة' }],
      permissions: ['branches.manage', 'settings.manage'],
    })

    for (const articles of [arArticles, enArticles]) {
      const allowedWith = new Set(filterAccessibleHelpArticles(articles, { user: managerWithPerm }).map((a) => a.id))
      const allowedWithout = new Set(filterAccessibleHelpArticles(articles, { user: managerWithoutPerm }).map((a) => a.id))
      expect(allowedWith.has('system-settings')).toBe(true)
      expect(allowedWithout.has('system-settings')).toBe(false)
    }
  })

  it('fails closed on missing enabledModules, missing/false flags, and unknown permissions/flags', () => {
    const fullAdmin = makeFullAdminUser()

    // Missing enabledModules denies crm/hrm/accounting articles
    const missingModules = filterAccessibleHelpArticles(enArticles, {
      user: makeFullAdminUser({ organization: { id: 1, name: 'Demo Org' } }),
      enabledModules: undefined,
    })
    const missingModIds = new Set(missingModules.map((a) => a.id))
    expect(missingModIds.has('dashboard')).toBe(true)
    expect(missingModIds.has('ceo-dashboard')).toBe(false)
    expect(missingModIds.has('hrm-overview-employees')).toBe(false)
    expect(missingModIds.has('accounting-core')).toBe(false)

    // Missing crm_tasks_enabled / crm_activities_enabled fails closed!
    const missingFlagAllowed = filterAccessibleHelpArticles(arArticles, {
      user: fullAdmin,
      departmentId: 10,
      departments: [{ id: 10, settings: {} }],
      enabledModules: ['crm'],
    })
    const missingFlagIds = new Set(missingFlagAllowed.map((a) => a.id))
    expect(missingFlagIds.has('crm-referrals')).toBe(true)
    expect(missingFlagIds.has('crm-tasks')).toBe(false)
    expect(missingFlagIds.has('crm-activities')).toBe(false)

    // Explicit true unlocks crm-tasks while keeping false crm-activities hidden
    const explicitFlagAllowed = filterAccessibleHelpArticles(arArticles, {
      user: fullAdmin,
      departmentId: 10,
      departments: [{ id: 10, settings: { crm_tasks_enabled: true, crm_activities_enabled: false } }],
      enabledModules: ['crm'],
    })
    const explicitFlagIds = new Set(explicitFlagAllowed.map((a) => a.id))
    expect(explicitFlagIds.has('crm-tasks')).toBe(true)
    expect(explicitFlagIds.has('crm-activities')).toBe(false)

    // Unknown permission or unknown flag inside an article fails closed
    const badPermArticle = parseHelpArticle(
      `---
id: bad-perm
locale: ar
section: admin
routes: ["/"]
roles: [super_admin]
permissions: [nonexistent.fake_permission]
modules: []
flags: []
keywords: ["x"]
title: "اختبار"
summary: "ملخص"
related: []
updatedAt: "2026-12-22"
---
## الهدف
هدف تجريبي واضح
## قبل ما تبدأ
شرط تجريبي واضح
## الخطوات
1. خطوة واحدة
## النتيجة وكيف تتحقق
نتيجة تجريبية واضحة
## تنبيه الأثر المالي/المخزني والتراجع
لا يوجد أثر مالي تجريبي
## الأخطاء الشائعة وحلولها
- **خطأ تجريبي:** السبب تجريبي؛ الحل تجريبي.
`,
    )
    expect(canViewHelpArticle(badPermArticle, { user: fullAdmin })).toBe(false)

    const badFlagArticle = parseHelpArticle(
      badPermArticle.bodyMarkdown
        ? `---
id: bad-flag
locale: ar
section: admin
routes: ["/"]
roles: [super_admin]
permissions: []
modules: []
flags: [unknown_future_flag]
keywords: ["x"]
title: "اختبار"
summary: "ملخص"
related: []
updatedAt: "2026-12-22"
---
${badPermArticle.bodyMarkdown}`
        : '',
    )
    expect(canViewHelpArticle(badFlagArticle, { user: fullAdmin })).toBe(false)
  })

  it('requires explicit contextual_help_enabled === true (fail-closed when missing or false)', () => {
    const user = makeFullAdminUser()
    expect(isContextualHelpEnabled({ user })).toBe(false)
    expect(isContextualHelpEnabled({ user, general: { contextual_help_enabled: undefined } })).toBe(false)
    expect(isContextualHelpEnabled({ user, general: { contextual_help_enabled: false } })).toBe(false)
    expect(isContextualHelpEnabled({ user, general: { contextual_help_enabled: true } })).toBe(true)
    expect(
      isContextualHelpEnabled({
        user,
        general: { contextual_help_enabled: true },
        featureFlags: { contextual_help_enabled: false },
      }),
    ).toBe(false)
  })

  it('strips gated conditional sections for collectors without reconcile/waive/refund permissions', () => {
    const basicCollector = makeUser({
      demo_role: 'collector',
      roles: [{ id: 3, name: 'Collector', name_ar: 'محصل' }],
      permissions: ['dashboard.view', 'installments.view', 'payments.view'],
    })

    const allowed = filterAccessibleHelpArticles(arArticles, { user: basicCollector })
    const allowedIds = new Set(allowed.map((a) => a.id))

    expect(allowedIds.has('installments-collection')).toBe(true)
    expect(allowedIds.has('collection-assignments')).toBe(false)
    expect(allowedIds.has('external-collections')).toBe(false)
    expect(allowedIds.has('collection-accounts')).toBe(false)

    const instArticle = allowed.find((a) => a.id === 'installments-collection')!
    expect(instArticle.bodyMarkdown).not.toContain('إغلاق التصالح')
    expect(instArticle.bodyMarkdown).not.toContain('إعفاء غرامة التأخير')

    const payArticle = allowed.find((a) => a.id === 'payments-reversal')!
    expect(payArticle.stepsMarkdown).not.toContain('سبب العكس')

    // Related links exclude unauthorized articles
    const posUser = makeUser()
    const posAllowed = filterAccessibleHelpArticles(arArticles, { user: posUser })
    const posArticle = posAllowed.find((a) => a.id === 'pos-contract')!
    expect(getRelatedHelpArticles(posArticle, posAllowed).map((a) => a.id)).not.toContain('invoice-review')
  })
})

describe('Contextual Help Colloquial Search & Telemetry', () => {
  const arArticles = getAllHelpArticles('ar')
  const enArticles = getAllHelpArticles('en')

  it('understands Egyptian colloquial queries, synonyms, Arabic normalization, and English terms', () => {
    const adminAllowedAr = filterAccessibleHelpArticles(arArticles, { user: makeFullAdminUser() })

    expect(searchHelpArticles(adminAllowedAr, 'عايز احصل').some((a) => a.id === 'installments-collection')).toBe(true)
    expect(searchHelpArticles(adminAllowedAr, 'القسط متاخر').some((a) => a.id === 'installments-collection')).toBe(true)
    expect(searchHelpArticles(adminAllowedAr, 'ارجع فلوس').some((a) => a.id === 'payments-reversal')).toBe(true)
    expect(searchHelpArticles(adminAllowedAr, 'بدل جهاز').some((a) => a.id === 'contract-problems')).toBe(true)
    expect(searchHelpArticles(adminAllowedAr, 'انقل ملكيه').some((a) => a.id === 'ownership-transfer')).toBe(true)
    expect(searchHelpArticles(adminAllowedAr, 'اطبع ايصال').some((a) => a.id === 'printing-receipt')).toBe(true)
    expect(searchHelpArticles(adminAllowedAr, 'مرتب موظف').some((a) => a.id === 'hrm-payroll-reports')).toBe(true)
    expect(searchHelpArticles(adminAllowedAr, '٣٥٦').some((a) => a.id === 'inventory-gps')).toBe(true)

    const adminAllowedEn = filterAccessibleHelpArticles(enArticles, { user: makeFullAdminUser() })
    expect(searchHelpArticles(adminAllowedEn, 'ownership transfer').some((a) => a.id === 'ownership-transfer')).toBe(true)
    expect(searchHelpArticles(adminAllowedEn, 'pos-80').some((a) => a.id === 'printing-receipt')).toBe(true)
    expect(searchHelpArticles(adminAllowedEn, 'zkteco').some((a) => a.id === 'hrm-attendance-zk')).toBe(true)
    expect(searchHelpArticles(adminAllowedEn, 'zzznomatch999')).toEqual([])

    // Unauthorized sales user never finds audit log via search
    const salesAllowed = filterAccessibleHelpArticles(arArticles, { user: makeUser() })
    expect(searchHelpArticles(salesAllowed, 'سجل التدقيق').some((a) => a.id === 'admin-activity-log')).toBe(false)
  })

  it('emits optional telemetry without raw query strings or input values', () => {
    const events: HelpTelemetryEvent[] = []
    setHelpTelemetryListener((event) => events.push(event))
    try {
      emitHelpTelemetry({ type: 'help_search', locale: 'ar', queryLength: 9, resultCount: 1 })
      expect(events).toEqual([{ type: 'help_search', locale: 'ar', queryLength: 9, resultCount: 1 }])
      expect(JSON.stringify(events)).not.toContain('query":')
    } finally {
      setHelpTelemetryListener(null)
    }
  })
})
