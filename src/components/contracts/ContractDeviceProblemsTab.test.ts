import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import type { ProductUnitHistoryCase } from '../../api/types'
import { ContractDeviceProblemsTab } from './ContractDeviceProblemsTab'

function render(cases: ProductUnitHistoryCase[], problemReason?: string | null) {
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ContractDeviceProblemsTab, {
    cases,
    problemReason,
    isLoading: false,
    isError: false,
  })))
}

describe('contract device problems tab', () => {
  it('shows problem type, reason, notes, and empty state', () => {
    const html = render([{
      id: 9,
      case_type: 'support',
      status: 'open',
      reason: 'الجهاز لا يعمل',
      notes: 'انقطاع الإشارة',
      created_at: '2026-11-07T08:48:00Z',
      opened_by: { id: 1, name: 'مدير النظام' },
      sales_invoice: { id: 120, invoice_number: 'INV-000120', customer: { id: 2, name: 'عمر احمد محمود' } },
    }], 'مش محتاج الجهاز')

    expect(html).toContain('دعم فني')
    expect(html).toContain('مفتوحة')
    expect(html).toContain('الجهاز لا يعمل')
    expect(html).toContain('انقطاع الإشارة')
    expect(html).toContain('مدير النظام')
    expect(html).toContain('مش محتاج الجهاز')

    const empty = render([])
    expect(empty).toContain('لا توجد مشاكل مسجّلة على جهاز هذا العقد.')
  })

  it('shows restore on an open problem so collection can resume from the contract page', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ContractDeviceProblemsTab, {
      cases: [{
        id: 9,
        case_type: 'support',
        status: 'open',
        reason: 'الجهاز لا يعمل',
        created_at: '2026-11-07T08:48:00Z',
      }],
      canRevert: true,
      onRevert: () => undefined,
    })))

    expect(html).toContain('إرجاع الحالة')
  })
})
