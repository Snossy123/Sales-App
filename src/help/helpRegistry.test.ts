import { describe, expect, it } from 'vitest'
import type { AuthUser } from '../api/types'
import {
  filterAccessibleHelpArticles,
  getRelatedHelpArticles,
  isContextualHelpEnabled,
} from './access'
import { buildHelpCoverageReport } from './coverage'
import { findBestArticleForRoute, findClosestSectionArticles, matchRoutePattern } from './matcher'
import { getAllHelpArticles } from './registry'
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

describe('GPS Contextual Help Registry & Content', () => {
  const arArticles = getAllHelpArticles('ar')
  const enArticles = getAllHelpArticles('en')

  it('loads paired Arabic and English articles with complete metadata and sections', () => {
    expect(arArticles.length).toBeGreaterThanOrEqual(30)
    expect(enArticles.length).toBe(arArticles.length)

    const enById = new Map(enArticles.map((article) => [article.id, article]))
    for (const ar of arArticles) {
      const en = enById.get(ar.id)
      expect(en, `missing EN article for ${ar.id}`).toBeDefined()
      expect(ar.routes).toEqual(en!.routes)
      expect(ar.roles).toEqual(en!.roles)
      expect(ar.permissions).toEqual(en!.permissions)
      expect(ar.modules).toEqual(en!.modules)
      expect(ar.flags).toEqual(en!.flags)
      expect(ar.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(en!.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(ar.goal.length).toBeGreaterThan(10)
      expect(en!.goal.length).toBeGreaterThan(10)
      expect(ar.steps.length).toBeGreaterThan(0)
      expect(en!.steps.length).toBeGreaterThan(0)
      expect(ar.troubleshooting.length).toBeGreaterThan(0)
      expect(en!.troubleshooting.length).toBeGreaterThan(0)
    }
  })

  it('keeps content free of sensitive customer phone numbers or secret tokens', () => {
    const phonePattern = /\b01[0125]\d{8}\b/
    const secretPattern = /(sk-[a-zA-Z0-9]{16,}|AKIA[0-9A-Z]{16}|Bearer\s+[a-zA-Z0-9._-]{20,})/
    for (const article of getAllHelpArticles()) {
      expect(phonePattern.test(article.bodyMarkdown), `phone leaked in ${article.id}`).toBe(false)
      expect(secretPattern.test(article.bodyMarkdown), `secret leaked in ${article.id}`).toBe(false)
    }
  })

  it('covers 100% of active staff routes in both AR and EN while documenting /portal exclusions', () => {
    const report = buildHelpCoverageReport(arArticles, enArticles)
    expect(report.totalRoutes).toBeGreaterThan(120)
    expect(report.missingAr).toEqual([])
    expect(report.missingEn).toEqual([])
    expect(report.coveredBothCount).toBe(report.totalRoutes)
    expect(report.excludedRoutes.some((entry) => entry.pattern === '/portal')).toBe(true)
  })
})

describe('Contextual Help Route Matching', () => {
  const arArticles = getAllHelpArticles('ar')

  it('prefers static and more specific dynamic patterns over generic ones', () => {
    expect(matchRoutePattern('/invoices/:id', '/invoices/42')).not.toBeNull()
    expect(matchRoutePattern('/invoices/review/:id', '/invoices/review/99')).not.toBeNull()
    expect(matchRoutePattern('/review/daily-reconciliation/:branchId/:date', '/review/daily-reconciliation/3/2026-12-22')).not.toBeNull()

    expect(findBestArticleForRoute(arArticles, '/invoices/review')?.article.id).toBe('invoice-review')
    expect(findBestArticleForRoute(arArticles, '/invoices/review/15')?.article.id).toBe('invoice-review')
    expect(findBestArticleForRoute(arArticles, '/invoices/15/ownership-transfer-contract')?.article.id).toBe('ownership-transfer')
    expect(findBestArticleForRoute(arArticles, '/invoices/15/contract-print')?.article.id).toBe('printing-contracts')
    expect(findBestArticleForRoute(arArticles, '/payments/77/receipt')?.article.id).toBe('printing-receipt')
    expect(findBestArticleForRoute(arArticles, '/review/subscription-renewals')?.article.id).toBe('subscription-renewal')
    expect(findBestArticleForRoute(arArticles, '/admin/roles/5/permissions')?.article.id).toBe('users-roles-permissions')
    expect(findBestArticleForRoute(arArticles, '/non-existent-route')).toBeNull()
  })

  it('returns closest section articles when a route has no exact match', () => {
    const closest = findClosestSectionArticles(arArticles, '/inventory/unknown-subpage', 3)
    expect(closest.length).toBeGreaterThan(0)
    expect(closest.some((item) => item.section === 'inventory')).toBe(true)
  })
})

describe('Contextual Help Access, Module & Flag Filtering', () => {
  const arArticles = getAllHelpArticles('ar')
  const enArticles = getAllHelpArticles('en')

  it('filters out restricted admin, HRM, accounting, and audit articles for a sales user', () => {
    const salesUser = makeUser()
    const allowed = filterAccessibleHelpArticles(arArticles, { user: salesUser })
    const allowedIds = new Set(allowed.map((a) => a.id))

    expect(allowedIds.has('dashboard')).toBe(true)
    expect(allowedIds.has('pos-contract')).toBe(true)
    expect(allowedIds.has('global-search')).toBe(true)
    expect(allowedIds.has('audit-and-trash')).toBe(false)
    expect(allowedIds.has('system-settings')).toBe(false)
    expect(allowedIds.has('users-roles-permissions')).toBe(false)
    expect(allowedIds.has('hrm-core')).toBe(false)
    expect(allowedIds.has('accounting-module')).toBe(false)

    // Related articles on pos-contract must exclude unauthorized links such as invoice-review.
    const pos = allowed.find((a) => a.id === 'pos-contract')!
    const relatedIds = getRelatedHelpArticles(pos, allowed).map((a) => a.id)
    expect(relatedIds).not.toContain('invoice-review')
  })

  it('respects enabled_modules even for super admins', () => {
    const superAdmin = makeUser({
      demo_role: 'super_admin',
      roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
      permissions: [],
    })

    const withoutOptional = filterAccessibleHelpArticles(enArticles, {
      user: superAdmin,
      enabledModules: [],
    })
    const ids = new Set(withoutOptional.map((a) => a.id))
    expect(ids.has('dashboard')).toBe(true)
    expect(ids.has('ceo-dashboard')).toBe(false)
    expect(ids.has('crm-operations')).toBe(false)
    expect(ids.has('hrm-core')).toBe(false)
    expect(ids.has('accounting-module')).toBe(false)
  })

  it('respects administration-level CRM page visibility flags', () => {
    const crmAdmin = makeUser({
      demo_role: 'super_admin',
      roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
      permissions: [],
    })

    const allowed = filterAccessibleHelpArticles(arArticles, {
      user: crmAdmin,
      departmentId: 10,
      departments: [
        {
          id: 10,
          settings: { crm_tasks_enabled: false, crm_activities_enabled: true },
        },
      ],
      enabledModules: ['crm'],
    })
    const ids = new Set(allowed.map((a) => a.id))
    expect(ids.has('crm-operations')).toBe(true)
    expect(ids.has('crm-activities')).toBe(true)
    expect(ids.has('crm-tasks')).toBe(false)
  })

  it('defaults contextual_help_enabled to true and honors explicit false', () => {
    const user = makeUser()
    expect(isContextualHelpEnabled({ user })).toBe(true)
    expect(isContextualHelpEnabled({ user, general: { contextual_help_enabled: undefined } })).toBe(true)
    expect(isContextualHelpEnabled({ user, general: { contextual_help_enabled: true } })).toBe(true)
    expect(isContextualHelpEnabled({ user, general: { contextual_help_enabled: false } })).toBe(false)
    expect(
      isContextualHelpEnabled({ user, featureFlags: { contextual_help_enabled: false } }),
    ).toBe(false)
  })
})

describe('Contextual Help Search & Telemetry', () => {
  const arArticles = getAllHelpArticles('ar')
  const enArticles = getAllHelpArticles('en')

  it('supports Arabic normalization and English search strictly inside allowed articles', () => {
    const salesAllowed = filterAccessibleHelpArticles(arArticles, { user: makeUser() })
    // Normalized alef + digits
    expect(searchHelpArticles(salesAllowed, 'اقساط').length).toBeGreaterThan(0)
    expect(searchHelpArticles(salesAllowed, '٣٥٦').some((a) => a.id === 'inventory-serial')).toBe(true)
    // Restricted audit article must never surface for sales user
    expect(searchHelpArticles(salesAllowed, 'سجل التدقيق').some((a) => a.id === 'audit-and-trash')).toBe(false)

    // English search for super admin finds ownership transfer and POS-80 receipt
    const superAdmin = makeUser({
      demo_role: 'super_admin',
      roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
      permissions: [],
    })
    const adminAllowedEn = filterAccessibleHelpArticles(enArticles, { user: superAdmin })
    expect(searchHelpArticles(adminAllowedEn, 'ownership transfer').some((a) => a.id === 'ownership-transfer')).toBe(true)
    expect(searchHelpArticles(adminAllowedEn, 'pos-80').some((a) => a.id === 'printing-receipt')).toBe(true)
    expect(searchHelpArticles(adminAllowedEn, 'zkteco').some((a) => a.id === 'hrm-attendance-payroll')).toBe(true)
    expect(searchHelpArticles(adminAllowedEn, 'zzznomatch999')).toEqual([])
  })

  it('emits optional telemetry without capturing raw query strings', () => {
    const events: HelpTelemetryEvent[] = []
    setHelpTelemetryListener((event) => events.push(event))
    try {
      emitHelpTelemetry({ type: 'help_search', locale: 'ar', queryLength: 6, resultCount: 2 })
      expect(events).toEqual([
        { type: 'help_search', locale: 'ar', queryLength: 6, resultCount: 2 },
      ])
      expect(JSON.stringify(events)).not.toContain('query":')
    } finally {
      setHelpTelemetryListener(null)
    }
  })
})
