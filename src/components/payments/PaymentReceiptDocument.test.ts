import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PaymentTransactionReceipt } from '../../api/types'
import { CUSTOMER_SUPPORT_PHONE } from '../../lib/companyContacts'
import { PAYMENT_RECEIPT_PRINT_CSS } from '../../lib/paymentReceiptPrintStyles'
import { PaymentReceiptDocument } from './PaymentReceiptDocument'

function renderReceipt(payment: PaymentTransactionReceipt): string {
  return renderToStaticMarkup(createElement(PaymentReceiptDocument, { payment }))
}

describe('PaymentReceiptDocument', () => {
  it('uses 76mm print dimensions', () => {
    expect(PAYMENT_RECEIPT_PRINT_CSS).toContain('width: 76mm;')
    expect(PAYMENT_RECEIPT_PRINT_CSS).toContain('size: 76mm auto;')
    expect(PAYMENT_RECEIPT_PRINT_CSS).not.toContain('80mm')
  })

  it('removes invoice number, renders cash as نقدي, uses الموظف, and includes support number', () => {
    const html = renderReceipt({
      id: 101,
      transaction_number: 'PAY-000477',
      amount: 150,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'cash',
      payment_source: 'down_payment',
      customer: { id: 1, name: 'محمود فرحان نادي', phone: '01101848108' },
      sales_invoice: { id: 19, invoice_number: 'INV-000019', branch: { id: 1, name_ar: 'امبابة' } },
      user: { id: 3, name: 'Hossam' },
      contract_balance_after: 1200,
    })

    expect(html).not.toContain('INV-000019')
    expect(html).not.toContain('الفاتورة')
    expect(html).toContain('نقدي')
    expect(html).not.toContain('>كاش<')
    expect(html).toContain('الموظف :')
    expect(html).not.toContain('المحصّل')
    expect(html).toContain('المتبقي على العقد :')
    expect(html).toContain('1,200 ج.م')
    expect(html).toContain(CUSTOMER_SUPPORT_PHONE)
    expect(html).toContain('إيصال تحصيل')
    expect(html).toContain('pr-ribbon')
    expect(html).toContain('pr-amount-badge')
  })

  it('displays installment number and remaining balance when payment is an installment', () => {
    const html = renderReceipt({
      id: 102,
      transaction_number: 'PAY-000478',
      amount: 150,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'wallet',
      payment_source: 'installment',
      sender_transfer_number: '01023489765',
      beneficiary_name: 'asmaa',
      customer: { id: 1, name: 'محمود فرحان نادي', phone: '01101848108' },
      sales_invoice: { id: 19, invoice_number: 'INV-000019', branch: { id: 1, name_ar: 'امبابة' } },
      installment_item: { id: 5, sequence: 1 },
      installment_count: 6,
      installment_remaining_after: 350,
      contract_balance_after: 2350,
      user: { id: 3, name: 'Hossam' },
    })

    expect(html).toContain('رقم القسط :')
    expect(html).toContain('#1 من 6')
    expect(html).toContain('المتبقي على القسط :')
    expect(html).toContain('350 ج.م')
    expect(html).toContain('المتبقي على العقد :')
    expect(html).toContain('2,350 ج.م')
    expect(html).toContain('محفظة')
    expect(html).toContain('asmaa')
    expect(html).toContain('01023489765')
    expect(html).not.toContain('INV-000019')
  })

  it('displays multi-installment breakdown cleanly when paying multiple installments', () => {
    const html = renderReceipt({
      id: 103,
      transaction_number: 'PAY-000479',
      amount: 500,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'cash',
      payment_source: 'installment',
      batch_total: 500,
      batch_allocations: [
        { id: 1, installment_item_id: 10, sequence: 1, principal: 300, late_fee: 0, amount: 300 },
        { id: 2, installment_item_id: 11, sequence: 2, principal: 200, late_fee: 0, amount: 200 },
      ],
      contract_balance_after: 1500,
      user: { id: 3, name: 'Hossam' },
    })

    expect(html).toContain('رقم القسط :')
    expect(html).toContain('#1، #2')
    expect(html).toContain('توزيع الأقساط :')
    expect(html).toContain('قسط #1')
    expect(html).toContain('300 ج.م')
    expect(html).toContain('قسط #2')
    expect(html).toContain('200 ج.م')
    expect(html).toContain('إجمالي الدفعة المحصّلة')
    expect(html).toContain('500 ج.م')
    expect(html).toContain('1,500 ج.م')
  })
})
