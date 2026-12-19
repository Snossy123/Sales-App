import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ProductUnit, ProductUnitHistoryCase, ProductUnitHistoryEvent } from '../../api/types'
import { DeviceReport } from './DeviceReport'

const unit: ProductUnit = {
  id: 1, product_model_id: 1, imei: '12345', state: 'maintenance',
  username: 'user-123', sim_number: '01012345678', inventory_bucket: 'custody_maintenance',
  notes: 'ملاحظات الجهاز <script>alert(1)</script>',
  maintenance_amount: 150,
  maintenance_notes: 'تم تغيير باور <script>alert(2)</script>',
}

function render(events: ProductUnitHistoryEvent[], cases: ProductUnitHistoryCase[] = []) {
  return renderToStaticMarkup(createElement(DeviceReport, { unit, events, cases, companyName: 'الشركة', generatedAt: '2026-11-06' }))
}

describe('device report', () => {
  it('preserves every operational event, including long notes and invoice details', () => {
    const events: ProductUnitHistoryEvent[] = Array.from({ length: 125 }, (_, index) => ({
      id: `custody-${index + 1}`, type: 'custody_issuance', occurred_at: '2026-11-06T12:00:00Z',
      title: 'صرف عهدة — عميل', details: 'نص طويل '.repeat(100), actor_name: 'المستخدم',
      invoice_number: `VOUCHER-${index + 1}-END`,
    }))
    const html = render(events)
    expect(html.match(/VOUCHER-\d+-END/g)).toHaveLength(125)
    expect(html).toContain('نص طويل '.repeat(100))
    expect(html).toContain('صرف عهدة — عميل')
    expect(html).toContain('سجل الإجراءات')
    expect(html).toContain('<thead>')
    expect(html).toContain('توقيع العميل')
  })

  it('shows actual device identities, escapes notes, problem cases, and empty states', () => {
    const html = render([], [{
      id: 9, case_type: 'exchange', status: 'completed', reason: 'عطل <script>alert(3)</script>',
      created_at: '2026-11-01T10:00:00Z', sales_invoice: { id: 4, invoice_number: 'INV-9', customer: { id: 2, name: 'عميل التجربة' } },
    }])
    expect(html).toContain('user-123')
    expect(html).toContain('01012345678')
    expect(html).toContain('لا توجد إجراءات مسجّلة على هذا الجهاز.')
    expect(html).toContain('استبدال')
    expect(html).toContain('INV-9')
    expect(html).toContain('عميل التجربة')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('<script>')
    expect(html).toContain('حالة الصيانة')
    expect(html).toContain('رسوم الصيانة')
    expect(html).toContain('150 ج.م')
    expect(html).toContain('ملاحظات الصيانة')
    expect(html).toContain('تم تغيير باور')
  })
})
