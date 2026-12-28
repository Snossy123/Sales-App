// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AuthUser } from '../api/types'
import {
  clearHelpAnalyticsEvents,
  getHelpAnalyticsEvents,
  getTourAnalyticsSummary,
  getUnknownIntentsSummary,
  recordHelpAnalyticsEvent,
  redactSensitiveText,
} from './intentAnalytics'
import {
  getIntentExplanationFromGuide,
  resolveIntentDeterministic,
} from './intentMatcher'
import {
  buildIntentDeepLink,
  canAccessIntent,
  getAccessibleIntents,
  HELP_INTENT_REGISTRY,
} from './intentRegistry'
import { KNOWN_PERMISSIONS } from './knownPermissions'
import { getHelpArticleById } from './registry'
import type { HelpAccessContext } from './types'
import { getTourConfig } from '../tours/registry'
import { evaluateStepValidation } from '../tours/resolveSteps'
import { useTourStore } from '../stores/tourStore'

const adminUser: AuthUser = {
  id: 1,
  name: 'Admin',
  email: 'admin@example.test',
  organization_id: 1,
  demo_role: 'super_admin',
  roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
  permissions: Array.from(KNOWN_PERMISSIONS),
}

const salesUser: AuthUser = {
  id: 2,
  name: 'Sales Rep',
  email: 'sales@example.test',
  organization_id: 1,
  demo_role: 'sales',
  roles: [{ id: 2, name: 'Sales', name_ar: 'مبيعات' }],
  permissions: ['dashboard.view', 'sales.pos.new', 'customers.add', 'customers.view'],
}

const collectorUser: AuthUser = {
  id: 3,
  name: 'Collector',
  email: 'collector@example.test',
  organization_id: 1,
  demo_role: 'collector',
  roles: [{ id: 3, name: 'Collector', name_ar: 'محصل' }],
  permissions: ['dashboard.view', 'installments.view', 'installments.collect', 'payments.view'],
}

const zeroPermUser: AuthUser = {
  id: 9,
  name: 'No Access',
  email: 'none@example.test',
  organization_id: 1,
  demo_role: 'super_admin',
  roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
  permissions: [],
}

function makeCtx(user: AuthUser, enabledModules: string[] = ['crm', 'hrm', 'accounting']): HelpAccessContext {
  return {
    user,
    departmentId: null,
    departments: [],
    enabledModules,
    general: { contextual_help_enabled: true, default_locale: 'ar' },
  }
}

describe('HELP_INTENT_REGISTRY integrity & parity', () => {
  it('defines the 10 priority tasks plus 26 POS script intents with known permissions, valid tours, and paired AR/EN guide articles', () => {
    expect(HELP_INTENT_REGISTRY).toHaveLength(36)

    const ids = new Set<string>()
    for (const intent of HELP_INTENT_REGISTRY) {
      expect(ids.has(intent.id)).toBe(false)
      ids.add(intent.id)

      expect(intent.titleAr.trim().length).toBeGreaterThan(0)
      expect(intent.keywords.length).toBeGreaterThanOrEqual(5)
      expect(intent.permissions.length).toBeGreaterThan(0)
      for (const perm of intent.permissions) {
        expect(KNOWN_PERMISSIONS.has(perm), `Unknown permission "${perm}" on intent "${intent.id}"`).toBe(true)
      }

      const tour = getTourConfig(intent.tourId)
      expect(tour, `Missing tour "${intent.tourId}" for intent "${intent.id}"`).toBeDefined()
      expect(tour!.steps.length).toBeGreaterThanOrEqual(3)

      expect(getHelpArticleById(intent.guideArticleId, 'ar'), `Missing AR guide "${intent.guideArticleId}"`).toBeDefined()
      expect(getHelpArticleById(intent.guideArticleId, 'en'), `Missing EN guide "${intent.guideArticleId}"`).toBeDefined()
    }
  })

  it('keeps backend HelpIntentRegistry.php synced with all 10 frontend intent IDs, tours, and guides', () => {
    const phpPath = resolve(process.cwd(), '../Sales-API/app/Support/HelpIntentRegistry.php')
    const phpSource = readFileSync(phpPath, 'utf8')

    for (const intent of HELP_INTENT_REGISTRY) {
      expect(phpSource).toContain(`'id' => '${intent.id}'`)
      expect(phpSource).toContain(`'tour_id' => '${intent.tourId}'`)
      expect(phpSource).toContain(`'guide_article_id' => '${intent.guideArticleId}'`)
      expect(phpSource).toContain(`'route' => '${intent.route}'`)
    }
  })
})

describe('Deterministic Arabic intent matching', () => {
  const ctx = makeCtx(adminUser)

  it.each([
    ['أعمل تعاقد إزاي؟', 'contract-create'],
    ['عايز ابيع جهاز تقسيط', 'contract-create'],
    ['أجدد اشتراك إزاي؟', 'subscription-renew'],
    ['تجديد باقة سنوية', 'subscription-renew'],
    ['أنقل ملكية جهاز لمالك جديد', 'ownership-transfer'],
    ['تنازل عن جهاز', 'ownership-transfer'],
    ['أحصّل قسط متأخر إزاي؟', 'installment-collect'],
    ['سداد اقساط', 'installment-collect'],
    ['أضيف عميل جديد إزاي؟', 'customer-create'],
    ['تسجيل زبون', 'customer-create'],
    ['استبدال أو استرجاع جهاز', 'device-exchange-return'],
    ['عايز أعمل مرتجع جهاز', 'device-exchange-return'],
    ['مشكلة صيانة في جهاز فاصل', 'problem-maintenance'],
    ['أضيف جهاز جديد للمخزون إزاي؟', 'inventory-add'],
    ['وارد مخزون', 'inventory-add'],
    ['طلب إجازة للموظف', 'leave-request'],
    ['أحسب رواتب الشهر إزاي؟', 'payroll-monthly'],
    ['مسير المرتبات', 'payroll-monthly'],
  ])('matches "%s" -> %s', (query, expectedId) => {
    const res = resolveIntentDeterministic(query, ctx)
    expect(res.status).toBe('matched')
    expect(res.source).toBe('deterministic')
    expect(res.intent?.id).toBe(expectedId)
    expect(res.confidence).toBeGreaterThanOrEqual(0.55)
  })

  it('handles Arabic diacritics, hamzas, taa marbuta, and whitespace normalization', () => {
    const res = resolveIntentDeterministic('  إِزَّايْ   أَعْمِل   فَاتُورَة   جَدِيدَة؟  ', ctx)
    expect(res.status).toBe('matched')
    expect(res.intent?.id).toBe('contract-create')
  })

  it('returns ambiguous with up to 3 candidates when query matches multiple tasks closely', () => {
    const res = resolveIntentDeterministic('جهاز', ctx)
    expect(['ambiguous', 'unknown']).toContain(res.status)
    if (res.status === 'ambiguous') {
      expect(res.candidates.length).toBeGreaterThan(0)
      expect(res.candidates.length).toBeLessThanOrEqual(3)
    }
  })

  it('returns unknown without inventing routes or steps for unrelated questions', () => {
    const res = resolveIntentDeterministic('الطقس في الإسكندرية بكرة إيه؟', ctx)
    expect(res.status).toBe('unknown')
    expect(res.intent).toBeUndefined()
    expect(res.candidates).toHaveLength(0)
    expect(res.suggestedIntents.length).toBeGreaterThan(0)
    expect(res.suggestedIntents.length).toBeLessThanOrEqual(3)
  })
})

describe('Permission-aware & context-aware gating', () => {
  it('blocks unauthorized tasks and never leaks route/tour/guide keys', () => {
    const salesCtx = makeCtx(salesUser)
    const allowedIds = getAccessibleIntents(salesCtx).map((i) => i.id)
    expect(allowedIds).toContain('contract-create')
    expect(allowedIds).toContain('subscription-renew')
    expect(allowedIds).toContain('ownership-transfer')
    expect(allowedIds).toContain('customer-create')
    expect(allowedIds).not.toContain('payroll-monthly')
    expect(allowedIds).not.toContain('leave-request')
    expect(allowedIds).not.toContain('installment-collect')

    const forbiddenRes = resolveIntentDeterministic('أحسب رواتب الشهر إزاي؟', salesCtx)
    expect(forbiddenRes.status).toBe('forbidden')
    expect(forbiddenRes.intent).toBeUndefined()
    expect(forbiddenRes.forbiddenMessage).toBeTruthy()
    expect(forbiddenRes.forbiddenMessage).not.toContain('/hrm')
    expect(forbiddenRes.forbiddenMessage).not.toContain('hrm.payroll')
    // Suggestions must only contain tasks the sales user can actually access.
    for (const s of forbiddenRes.suggestedIntents) {
      expect(canAccessIntent(s, salesCtx)).toBe(true)
    }
  })

  it('fails closed for zero-permission users and disabled HRM module', () => {
    expect(getAccessibleIntents(makeCtx(zeroPermUser))).toHaveLength(0)

    const noHrmCtx = makeCtx(adminUser, ['crm', 'accounting'])
    const ids = getAccessibleIntents(noHrmCtx).map((i) => i.id)
    expect(ids).not.toContain('leave-request')
    expect(ids).not.toContain('payroll-monthly')
  })

  it('builds deep links preserving mode params, tour param, and whitelisted branch context', () => {
    const renewal = HELP_INTENT_REGISTRY.find((i) => i.id === 'subscription-renew')!
    expect(buildIntentDeepLink(renewal)).toBe('/pos?contract_kind=subscription_renewal&tour=subscription-renew')

    const transfer = HELP_INTENT_REGISTRY.find((i) => i.id === 'ownership-transfer')!
    expect(buildIntentDeepLink(transfer)).toBe('/pos?contract_kind=ownership_transfer&tour=ownership-transfer')

    const collect = HELP_INTENT_REGISTRY.find((i) => i.id === 'installment-collect')!
    expect(buildIntentDeepLink(collect, { branchId: 7 })).toBe('/installments?branch_id=7&tour=installment-collect')
    expect(buildIntentDeepLink(collect, { includeTour: false, branchId: 7 })).toBe('/installments?branch_id=7')
  })

  it('pulls chatbot explanation directly from the Guide markdown article (single source of truth)', () => {
    const intent = HELP_INTENT_REGISTRY.find((i) => i.id === 'installment-collect')!
    const article = getHelpArticleById(intent.guideArticleId, 'ar')!
    const explanation = getIntentExplanationFromGuide(intent, makeCtx(collectorUser), 'ar')
    expect(explanation.source).toBe('guide')
    expect(explanation.articleId).toBe(article.id)
    expect(explanation.summary).toBe(article.summary)
  })
})

describe('Safe Analytics, PII Redaction, Step Validation & Tour Suppression', () => {
  beforeEach(() => {
    localStorage.clear()
    clearHelpAnalyticsEvents()
    useTourStore.getState().reset()
  })

  it('redacts phone numbers, national IDs, emails, and long serials before logging', () => {
    const raw = 'العميل 01012345678 ورقمه القومي 29901011234567 وايميله test@example.com سيريال GPS-987654'
    const clean = redactSensitiveText(raw)
    expect(clean).not.toContain('01012345678')
    expect(clean).not.toContain('29901011234567')
    expect(clean).not.toContain('test@example.com')
    expect(clean).not.toContain('987654')
  })

  it('tracks unknown intents (redacted) and tour drop-off steps', () => {
    recordHelpAnalyticsEvent({
      type: 'intent_query',
      source: 'chat',
      intent_id: null,
      outcome: 'unknown',
      raw_query: 'فين كود العميل 01099887766',
    })
    recordHelpAnalyticsEvent({
      type: 'tour_started',
      source: 'deep_link',
      intent_id: 'contract-create',
      tour_id: 'contract-create',
      step_id: 'kind',
      step_index: 0,
    })
    recordHelpAnalyticsEvent({
      type: 'tour_cancelled',
      source: 'deep_link',
      intent_id: 'contract-create',
      tour_id: 'contract-create',
      step_id: 'payment',
      step_index: 3,
    })

    expect(getHelpAnalyticsEvents()).toHaveLength(3)
    const unknowns = getUnknownIntentsSummary()
    expect(unknowns).toHaveLength(1)
    expect(unknowns[0].query).not.toContain('01099887766')
    expect(unknowns[0].count).toBe(1)

    const tours = getTourAnalyticsSummary()
    expect(tours[0]).toMatchObject({
      tourId: 'contract-create',
      started: 1,
      cancelled: 1,
      lastStoppedStepId: 'payment',
    })
  })

  it('validates step completion deterministically before advancing', () => {
    document.body.innerHTML = `
      <input id="cust-name" type="text" value="" />
      <select id="dept"><option value=""></option><option value="1">فرع</option></select>
    `
    expect(evaluateStepValidation({ selector: '#cust-name', rule: 'nonEmpty' })).toBe(false)
    ;(document.querySelector('#cust-name') as HTMLInputElement).value = 'أحمد علي'
    expect(evaluateStepValidation({ selector: '#cust-name', rule: 'nonEmpty' })).toBe(true)

    expect(evaluateStepValidation({ selector: '#dept', rule: 'selectedValue' })).toBe(false)
    ;(document.querySelector('#dept') as HTMLSelectElement).value = '1'
    expect(evaluateStepValidation({ selector: '#dept', rule: 'selectedValue' })).toBe(true)
  })

  it('suppresses automatic tour restart after dismiss or complete', async () => {
    const store = useTourStore.getState()
    expect(store.isSuppressed('contract-create')).toBe(false)

    store.markDismissed('contract-create', adminUser)
    expect(useTourStore.getState().isSuppressed('contract-create')).toBe(true)

    await store.markComplete('customer-create', adminUser)
    expect(useTourStore.getState().isCompleted('customer-create')).toBe(true)
    expect(useTourStore.getState().isSuppressed('customer-create')).toBe(true)
  })
})
