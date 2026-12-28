// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUser } from '../api/types'
import { ChatbotWidget } from '../components/help/ChatbotWidget'
import { ContextualHelpContext } from '../components/help/contextualHelpContext'
import { useAuthStore } from '../stores/authStore'
import { useContextStore } from '../stores/contextStore'
import { useOrgSettingsStore } from '../stores/orgSettingsStore'
import { getTourConfig } from '../tours/registry'
import { evaluateStepStopGuardrail, evaluateStepValidation } from '../tours/resolveSteps'
import { clearHelpAnalyticsEvents } from './intentAnalytics'
import { resolveIntentDeterministic } from './intentMatcher'
import {
  buildIntentDeepLink,
  canAccessIntent,
  getAccessibleIntents,
  getIntentById,
  HELP_INTENT_REGISTRY,
} from './intentRegistry'
import { KNOWN_PERMISSIONS } from './knownPermissions'
import type { HelpAccessContext } from './types'

const adminUser: AuthUser = {
  id: 1001,
  name: 'QA Admin (tagged)',
  email: 'qa-admin@example.test',
  organization_id: 1,
  demo_role: 'super_admin',
  roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
  permissions: Array.from(KNOWN_PERMISSIONS),
}

const salesOnlyUser: AuthUser = {
  id: 1002,
  name: 'QA Sales (tagged)',
  email: 'qa-sales@example.test',
  organization_id: 1,
  demo_role: 'sales',
  roles: [{ id: 2, name: 'Sales', name_ar: 'مبيعات' }],
  permissions: ['dashboard.view', 'sales.pos.new', 'customers.add', 'customers.view'],
}

const collectorOnlyUser: AuthUser = {
  id: 1003,
  name: 'QA Collector (tagged)',
  email: 'qa-collector@example.test',
  organization_id: 1,
  demo_role: 'collector',
  roles: [{ id: 3, name: 'Collector', name_ar: 'محصل' }],
  permissions: ['dashboard.view', 'installments.view', 'installments.collect', 'payments.view'],
}

const zeroPermUser: AuthUser = {
  id: 1004,
  name: 'QA None (tagged)',
  email: 'qa-none@example.test',
  organization_id: 1,
  demo_role: 'sales',
  roles: [{ id: 4, name: 'Sales', name_ar: 'مبيعات' }],
  permissions: [],
}

function ctx(user: AuthUser): HelpAccessContext {
  return {
    user,
    departmentId: null,
    departments: [],
    enabledModules: ['crm', 'hrm', 'accounting'],
    general: { contextual_help_enabled: true, default_locale: 'ar' },
  }
}

const POS_INTENT_QUERIES: Array<[string, string[]]> = [
  ['pos.contract.create', ['أعمل تعاقد أجهزة إزاي؟', 'العميل واقف قدامي', 'أقفّل العقد']],
  ['pos.contract.cash', ['بيع كاش', 'العميل هيدفع كله', 'عقد نقدي']],
  ['pos.contract.installments', ['بيع تقسيط', 'القسط هيبقى كام؟', 'يدفع مقدم كام']],
  ['pos.contract.no_down_payment', ['من غير مقدم', 'صفر مقدم', 'تقسيط بدون مقدم']],
  ['pos.customer.add', ['أضيف عميل مش موجود إزاي؟', 'عميل مش موجود', 'أسجل عميل جديد']],
  ['pos.customer.complete', ['بيانات العميل ناقصة', 'بيقولي بيانات ناقصة', 'الرقم القومي ناقص']],
  ['pos.customer.duplicate', ['العميل موجود مرتين', 'ألاقي العميل', 'بحث بالهاتف']],
  ['pos.source.choose', ['مصدر التعاقد يعني إيه؟', 'فرع ولا موظف ولا موزع؟', 'مصدر البيع']],
  ['pos.referral.reward', ['عرض الإحالة', 'العميل جاب عميل', 'مكافأة تركيب']],
  ['pos.device.add', ['أضيف أكتر من جهاز', 'عدد الأجهزة', 'مسح السيريال']],
  ['pos.device.unavailable', ['الجهاز مش طالع', 'السريال مرفوض', 'السيريال في الصيانة']],
  ['pos.fees', ['رسوم تركيب', 'رسوم تنقلات', 'ألغي الرسوم']],
  ['pos.discount', ['أعمل خصم عام', 'خصم على الجهاز', 'السعر بعد الخصم']],
  ['pos.payment.wallet', ['دفع فودافون كاش', 'حوّل إنستا', 'رقم التحويل']],
  ['pos.summary.check', ['الإجمالي غلط', 'المطلوب عند التعاقد', 'المتبقي كام؟']],
  ['pos.suspend', ['أعلّق التعاقد', 'أعلّقه لبكرة', 'العميل مشي ويرجع']],
  ['pos.suspended.resume', ['أرجع للتعاقد المعلق', 'أرجع للي كنت بعمله', 'التعليق اختفى']],
  ['pos.clear', ['أمسح البيانات', 'أبدأ من الأول', 'تصفير الفورم']],
  ['pos.submit', ['زرار الإتمام مش شغال', 'الزرار مقفول', 'ضغطت مرتين']],
  ['pos.review.status', ['العقد بانتظار المراجعة', 'إمتى يبقى نشط؟', 'أعرف اتقبل؟']],
  ['pos.contract.correct_customer', ['اخترت عميل غلط', 'أغير العميل بعد الإتمام', 'تصحيح عميل خاطئ']],
  ['pos.service.renew', ['أجدد اشتراك ساري', 'تجديد اشتراك منتهي', 'سعر التجديد 825']],
  ['pos.accessory.sell', ['أبيع إكسسوار', 'بيع من غير جهاز', 'باكدج إكسسوار']],
  ['pos.print', ['أطبع العقد', 'طباعة محفظة', 'التاريخ غلط في الطباعة']],
  ['pos.my_contracts', ['تعاقداتي', 'العقود اللي عملتها', 'عقودي']],
  ['pos.branch.switch', ['أغير فرع العمل', 'الجهاز في فرع تاني', 'تبديل فرع العمل']],
]

describe('POS script 26-intent registry & colloquial matching', () => {
  it('covers all 26 pos.* intents from docs/gps-pos-sales-chatbot-guide-tour-script-2026-12-28.md', () => {
    const posIntents = HELP_INTENT_REGISTRY.filter((i) => i.id.startsWith('pos.'))
    expect(posIntents).toHaveLength(26)
    expect(POS_INTENT_QUERIES).toHaveLength(26)
    for (const intent of posIntents) {
      expect(intent.startConditionAr?.length).toBeGreaterThan(5)
      expect(intent.expectedResultAr?.length).toBeGreaterThan(5)
      expect(getTourConfig(intent.tourId)).toBeDefined()
    }
  })

  it.each(POS_INTENT_QUERIES)(
    'matches %s from 3+ Egyptian colloquial / Arabic phrases deterministically',
    (expectedId, phrases) => {
      const adminCtx = ctx(adminUser)
      for (const phrase of phrases) {
        const res = resolveIntentDeterministic(phrase, adminCtx)
        expect(res.source).toBe('deterministic')
        expect(
          res.status === 'matched' && res.intent?.id === expectedId,
          `Query "${phrase}" expected "${expectedId}", got status="${res.status}" intent="${res.intent?.id ?? 'none'}" candidates="${res.candidates.map((c) => c.intent.id).join(',')}"`,
        ).toBe(true)
      }
    },
  )

  it('normalizes Arabic-Indic digits and diacritics in POS queries', () => {
    const res = resolveIntentDeterministic('  سِعْر   التَّجْدِيد   ٨٢٥  ', ctx(adminUser))
    expect(res.status).toBe('matched')
    expect(res.intent?.id).toBe('pos.service.renew')
  })

  it('builds safe deep links including ?tour= and &step= parameters', () => {
    const cashIntent = getIntentById('pos.contract.cash')!
    expect(buildIntentDeepLink(cashIntent)).toBe(
      '/pos?contract_kind=new_contract&tour=tour-pos-contract-create&step=payment-method',
    )

    const accessoryIntent = getIntentById('pos.accessory.sell')!
    expect(buildIntentDeepLink(accessoryIntent)).toBe('/sales/accessories?tour=tour-pos-accessory')
  })
})

describe('POS fail-closed permissions & Section 8 guardrails', () => {
  it('hides POS intents from collector and zero-permission users, and gates reviewer/accessory intents', () => {
    const zeroIds = getAccessibleIntents(ctx(zeroPermUser)).filter((i) => i.id.startsWith('pos.'))
    expect(zeroIds).toHaveLength(0)

    const collectorPos = getAccessibleIntents(ctx(collectorOnlyUser)).filter((i) =>
      i.id.startsWith('pos.'),
    )
    expect(collectorPos).toHaveLength(0)

    const salesCtx = ctx(salesOnlyUser)
    expect(canAccessIntent(getIntentById('pos.contract.create')!, salesCtx)).toBe(true)
    expect(canAccessIntent(getIntentById('pos.accessory.sell')!, salesCtx)).toBe(false)
    expect(canAccessIntent(getIntentById('pos.contract.correct_customer')!, salesCtx)).toBe(false)
  })

  it('keeps all 8 POS tours wired to valid steps and stops on Section 8 broken states', () => {
    const requiredTours = [
      'tour-pos-contract-create',
      'tour-pos-customer-add-complete',
      'tour-pos-installments',
      'tour-pos-wallet-payment',
      'tour-pos-suspend-resume',
      'tour-pos-renewal',
      'tour-pos-accessory',
      'tour-pos-review-result',
    ]
    for (const id of requiredTours) {
      const cfg = getTourConfig(id)
      expect(cfg, `Missing tour ${id}`).toBeDefined()
      expect(cfg!.steps.length).toBeGreaterThanOrEqual(3)
    }

    // 1. Negative discount guardrail stops tour
    document.body.innerHTML = `
      <div data-tour="pos-discount"><input value="-50" /></div>
      <aside data-tour="pos-summary">إجمالي: -50 ج.م</aside>
    `
    const discountStep = getTourConfig('tour-pos-contract-create')!.steps.find(
      (s) => s.id === 'fees-discount',
    )!
    expect(evaluateStepStopGuardrail(discountStep, 'ar')).toContain('سالب')

    // 2. Wallet labeled as Cash stops tour
    document.body.innerHTML = `
      <select data-tour="pos-payment-method"><option value="wallet" selected>محفظة</option></select>
      <div data-tour="pos-result-status">طباعة عقد كاش — جهاز 1</div>
    `
    const walletStep = getTourConfig('tour-pos-wallet-payment')!.steps.find((s) => s.id === 'method')!
    expect(evaluateStepStopGuardrail(walletStep, 'ar')).toContain('كاش')

    // 3. Unsaved contract notes stop suspend/resume tour
    document.body.innerHTML = `<textarea id="pos-contract-notes">ملاحظة اختبار موسومة</textarea>`
    const notesStep = getTourConfig('tour-pos-suspend-resume')!.steps.find(
      (s) => s.id === 'notes-warning',
    )!
    expect(evaluateStepStopGuardrail(notesStep, 'ar')).toContain('ملاحظات')

    // 4. Active renewal extension missing checkbox stops tour
    document.body.innerHTML = `<div data-tour="pos-renewal-extension-confirm">تنبيه بدون مربع تأكيد</div>`
    const renewStep = getTourConfig('tour-pos-renewal')!.steps.find((s) => s.id === 'renewal-device')!
    expect(evaluateStepStopGuardrail(renewStep, 'ar')).toContain('تأكيد التمديد')

    // 5. Renewal kind step has stopOnGuardrail = true (unresolved 825 vs 25% rule)
    const renewKind = getTourConfig('tour-pos-renewal')!.steps.find((s) => s.id === 'renewal-kind')!
    expect(renewKind.stopOnGuardrail).toBe(true)

    // 6. nonNegative and absent validation rules
    document.body.innerHTML = `<div data-tour="pos-down-payment"><input value="-10" /></div>`
    expect(evaluateStepValidation({ selector: '[data-tour="pos-down-payment"]', rule: 'nonNegative' })).toBe(false)
    expect(evaluateStepValidation({ selector: '[data-tour="pos-customer-complete"]', rule: 'absent' })).toBe(true)
  })

  it('keeps POS Guide articles clean of automatic-draft instructions', () => {
    const posAr = readFileSync(resolve(process.cwd(), 'src/help/articles/pos-contract.ar.md'), 'utf8')
    const flowAr = readFileSync(resolve(process.cwd(), 'src/help/articles/pos-flow.ar.md'), 'utf8')
    expect(posAr).not.toContain('مسودة محفوظة')
    expect(posAr).not.toContain('إجراءات غير مكتملة')
    expect(posAr).toContain('لا توجد مسودة تلقائية')
    expect(flowAr).toContain('بدون حفظ تلقائي')
    expect(posAr).toContain('825')
    expect(posAr).toContain('ملاحظات التعاقد')
  })
})

describe('ChatbotWidget Section 8 guardrail blocking', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    clearHelpAnalyticsEvents()
    Element.prototype.scrollIntoView = vi.fn()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  it('renders warning and hides normal Start Tour button for blocked intents', async () => {
    act(() => {
      useAuthStore.setState({ token: 't', user: adminUser, branchId: 1, departmentId: null, warehouseId: null })
      useContextStore.setState({ departments: [], branches: [], warehouses: [] })
      useOrgSettingsStore.setState({
        organization: { id: 1, name: 'GPS', enabled_modules: ['crm', 'hrm', 'accounting'] },
        general: { contextual_help_enabled: true, default_locale: 'ar' },
        loaded: true,
      })
      root.render(
        createElement(
          MemoryRouter,
          { initialEntries: ['/pos'] },
          createElement(
            ContextualHelpContext.Provider,
            { value: { openArticle: vi.fn(), openSearch: vi.fn(), close: vi.fn() } },
            createElement(ChatbotWidget, { placement: 'header' }),
          ),
        ),
      )
    })

    const trigger = container.querySelector('[data-testid="chatbot-trigger"]') as HTMLButtonElement
    act(() => trigger.click())
    const input = container.querySelector('[data-testid="chatbot-input"]') as HTMLInputElement
    const sendBtn = container.querySelector('[data-testid="chatbot-send"]') as HTMLButtonElement
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(input, 'ينفع تقسيط من غير مقدم؟')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => {
      sendBtn.click()
      await Promise.resolve()
    })

    expect(
      container.querySelector('[data-testid="chat-guardrail-warning-pos.contract.no_down_payment"]'),
    ).not.toBeNull()
    expect(container.querySelector('[data-testid="chat-open-tour-pos.contract.no_down_payment"]')).toBeNull()
    expect(container.querySelector('[data-testid="chat-open-guide-pos.contract.no_down_payment"]')).not.toBeNull()
  })
})
