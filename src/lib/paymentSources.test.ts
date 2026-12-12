import { describe, expect, it } from 'vitest'
import {
  collectionSourceTagClass,
  installmentPaymentSourceFilterOptions,
  paymentMethodFilterOptions,
  paymentMethodLabels,
  paymentSourceFilterOptions,
  paymentSourceLabels,
} from './paymentSources'

describe('paymentSources', () => {
  it('exposes consistent filter options for payment sources and methods', () => {
    expect(paymentSourceFilterOptions).toEqual(
      Object.entries(paymentSourceLabels).map(([value, label]) => ({ value, label })),
    )
    expect(paymentSourceLabels.installment).toBe('قسط')
    expect(paymentSourceLabels.external).toBe('تحصيل خارجي')
    expect(paymentSourceLabels.verification).toBe('تحقق من سجل قديم')

    expect(paymentMethodFilterOptions).toEqual(
      Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label })),
    )
    expect(paymentMethodLabels.instapay).toBe('إنستاباي')
    expect(paymentMethodLabels.distributor_balance).toBe('رصيد موزع')

    const installmentFilterValues = installmentPaymentSourceFilterOptions.map((o) => o.value)
    expect(installmentFilterValues).toContain('installment')
    expect(installmentFilterValues).toContain('external')
    expect(installmentFilterValues).toContain('follow_up:postponed')
    expect(installmentFilterValues).toContain('reminder')
    expect(installmentFilterValues).toContain('action:portal_login_disabled')
  })

  it('maps collection source tag labels to expected styling classes', () => {
    expect(collectionSourceTagClass('قسط')).toContain('bg-emerald-50')
    expect(collectionSourceTagClass('قسط #2')).toContain('bg-emerald-50')
    expect(collectionSourceTagClass('تحصيل خارجي - فودافون')).toContain('bg-emerald-50')

    expect(collectionSourceTagClass('تأجيلات')).toContain('bg-amber-50')
    expect(collectionSourceTagClass('مواعيد جديدة للدفع')).toContain('bg-amber-50')

    expect(collectionSourceTagClass('لم يتم الرد')).toContain('bg-orange-50')
    expect(collectionSourceTagClass('مواعيد لم يتم الرد')).toContain('bg-orange-50')
    expect(collectionSourceTagClass('لم يتم التواصل')).toContain('bg-orange-50')

    expect(collectionSourceTagClass('تم الرد')).toContain('bg-sky-50')
    expect(collectionSourceTagClass('ميعاد تذكير مستحق')).toContain('bg-indigo-50')

    expect(collectionSourceTagClass('رسيت متأخر')).toContain('bg-rose-50')
    expect(collectionSourceTagClass('فقد إشارة الجهاز')).toContain('bg-rose-50')
    expect(collectionSourceTagClass('رسالة تحذيرية')).toContain('bg-rose-50')

    expect(collectionSourceTagClass('إلغاء رسيت متأخر')).toContain('bg-slate-100')
    expect(collectionSourceTagClass('مصدر مخصص')).toContain('bg-surface-container-high')
  })
})
