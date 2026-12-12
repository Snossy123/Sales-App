import { describe, expect, it } from 'vitest'
import type { DashboardStats } from '../api/types'
import {
  recentInvoicesEmptyForPeriod,
  recentInvoicesTitleForPeriod,
} from '../components/DashboardPeriodFilter'
import { computeDashboardInsights } from './pageStats'

function makeStats(overrides: Partial<DashboardStats> = {}): DashboardStats {
  return {
    sales_today: 0,
    invoices_today: 0,
    customers_count: 0,
    available_units: 25,
    pending_reviews: 0,
    overdue_installments: 0,
    due_this_week: 0,
    outstanding_balance: 0,
    ...overrides,
  }
}

describe('computeDashboardInsights', () => {
  it('emits success banner only when there are no alerts and zero overdue contracts', () => {
    const insights = computeDashboardInsights(makeStats(), true, 5)
    expect(insights).toEqual([
      {
        message: 'الأداء مستقر — لا توجد تنبيهات عاجلة',
        variant: 'success',
      },
    ])
  })

  it('does not emit duplicate overdue warning or success banner when overdue_installments > 0', () => {
    const insights = computeDashboardInsights(
      makeStats({ overdue_installments: 4 }),
      true,
      5,
    )
    expect(insights).toEqual([])
  })

  it('emits low-stock warning when available units are at or below minStockLevel', () => {
    const insights = computeDashboardInsights(
      makeStats({ available_units: 5, overdue_installments: 2 }),
      false,
      5,
    )
    expect(insights).toEqual([
      {
        message: 'المخزون وصل للحد الأدنى (المتاح: 5). كلم الأدمن لطلب أجهزة.',
        variant: 'warning',
      },
    ])
  })

  it('emits pending reviews error alert only when showReviews is true and pending_reviews > 0', () => {
    const hidden = computeDashboardInsights(
      makeStats({ pending_reviews: 3 }),
      false,
      5,
    )
    expect(hidden).toEqual([
      {
        message: 'الأداء مستقر — لا توجد تنبيهات عاجلة',
        variant: 'success',
      },
    ])

    const visible = computeDashboardInsights(
      makeStats({ pending_reviews: 3 }),
      true,
      5,
    )
    expect(visible).toEqual([
      {
        message: '3 تعاقد بانتظار المراجعة',
        variant: 'error',
        to: '/invoices/review',
      },
    ])
  })
})

describe('DashboardPeriodFilter helpers', () => {
  it('returns the expected recent contracts title for each period', () => {
    expect(recentInvoicesTitleForPeriod('day')).toBe('آخر عقود اليوم')
    expect(recentInvoicesTitleForPeriod('week')).toBe('آخر عقود الأسبوع')
    expect(recentInvoicesTitleForPeriod('month')).toBe('آخر عقود الشهر')
    expect(recentInvoicesTitleForPeriod('year')).toBe('آخر عقود السنة')
    expect(recentInvoicesTitleForPeriod('all')).toBe('آخر العقود')
  })

  it('returns the expected empty message for each period', () => {
    expect(recentInvoicesEmptyForPeriod('all')).toBe('لا توجد عقود')
    expect(recentInvoicesEmptyForPeriod('day')).toBe('لا توجد عقود خلال هذه الفترة')
    expect(recentInvoicesEmptyForPeriod('week')).toBe('لا توجد عقود خلال هذه الفترة')
    expect(recentInvoicesEmptyForPeriod('month')).toBe('لا توجد عقود خلال هذه الفترة')
    expect(recentInvoicesEmptyForPeriod('year')).toBe('لا توجد عقود خلال هذه الفترة')
  })
})
