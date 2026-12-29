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
  it('fits safely inside 72mm POS-80 printable width without RTL left overflow', () => {
    expect(PAYMENT_RECEIPT_PRINT_CSS).toContain('width: 70mm;')
    expect(PAYMENT_RECEIPT_PRINT_CSS).toContain('max-width: 100%;')
    expect(PAYMENT_RECEIPT_PRINT_CSS).toContain('margin: 0 auto;')
    expect(PAYMENT_RECEIPT_PRINT_CSS).toContain('size: 72mm auto;')
    expect(PAYMENT_RECEIPT_PRINT_CSS).not.toContain('76mm')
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
    expect(html).not.toContain('تفاصيل الدفع :')
    expect(html).not.toContain('من :')
    expect(html).not.toContain('إلى :')
    expect(html).toContain('الموظف :')
    expect(html).not.toContain('<dt>المحصّل')
    expect(html).toContain('المتبقي على العقد :')
    expect(html).toContain('1,200 ج.م')
    expect(html).toContain(CUSTOMER_SUPPORT_PHONE)
    expect(html).toContain('شكراً لاختياركم شركة العراقي')
    expect(html).toContain('class="pr-logo"')
    expect(html).toContain('/contract/logo.png')
    expect(html).toContain('إيصال تحصيل')
    expect(html).toContain('pr-ribbon')
    expect(html).toContain('pr-amount-badge')
  })

  it('displays installment number and total remaining installments (not single installment)', () => {
    const html = renderReceipt({
      id: 102,
      transaction_number: 'PAY-000478',
      amount: 150,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'wallet',
      payment_source: 'installment',
      sender_transfer_number: '01023489765',
      beneficiary_name: 'asmaa',
      collection_payment_account: { phone: '01099998888', beneficiary_name: 'asmaa' },
      customer: { id: 1, name: 'محمود فرحان نادي', phone: '01101848108' },
      sales_invoice: { id: 19, invoice_number: 'INV-000019', branch: { id: 1, name_ar: 'امبابة' } },
      installment_item: { id: 5, sequence: 1, amount: 500, paid_amount: 150 },
      installment_count: 6,
      installment_remaining_after: 350,
      installments_remaining_total: 2350,
      contract_balance_after: 2350,
      user: { id: 3, name: 'Hossam' },
    })

    expect(html).toContain('رقم القسط :')
    expect(html).toContain('#1 من 6')
    expect(html).toContain('المتبقي من الأقساط :')
    expect(html).toContain('2,350 ج.م')
    expect(html).not.toContain('المتبقي من القسط :')
    expect(html).not.toContain('المتبقي على القسط :')
    expect(html).not.toContain('المتبقي على العقد :')
    expect(html).toContain('محفظة')
    expect(html).toContain('تفاصيل الدفع :')
    expect(html).toContain('من :')
    expect(html).toContain('01023489765')
    expect(html).toContain('إلى :')
    expect(html).toContain('01099998888')
    expect(html).toContain('asmaa')
    expect(html).not.toContain('INV-000019')
  })

  it('falls back to contract balance for total remaining installments and shows contract box when different', () => {
    const fallbackHtml = renderReceipt({
      id: 105,
      transaction_number: 'PAY-000481',
      amount: 150,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'cash',
      payment_source: 'installment',
      installment_item: { id: 6, sequence: 2, amount: 500, paid_amount: 150, discount_amount: 50 },
      remaining_installments_count: 4,
      sales_invoice: { id: 20, invoice_number: 'INV-000020', balance_due: 2000 },
      user: { id: 3, name: 'Hossam' },
    })

    expect(fallbackHtml).toContain('رقم القسط :')
    expect(fallbackHtml).toContain('#2')
    expect(fallbackHtml).toContain('المتبقي من الأقساط :')
    expect(fallbackHtml).toContain('2,000 ج.م')
    expect(fallbackHtml).not.toContain('المتبقي من القسط :')
    expect(fallbackHtml).toContain('الأقساط المتبقية :')
    expect(fallbackHtml).toContain('4 أقساط')

    const diffHtml = renderReceipt({
      id: 106,
      transaction_number: 'PAY-000482',
      amount: 150,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'cash',
      payment_source: 'installment',
      installment_item: { id: 6, sequence: 2 },
      installments_remaining_total: 1800,
      contract_balance_after: 2000,
      user: { id: 3, name: 'Hossam' },
    })

    expect(diffHtml).toContain('المتبقي من الأقساط :')
    expect(diffHtml).toContain('1,800 ج.م')
    expect(diffHtml).toContain('المتبقي على العقد :')
    expect(diffHtml).toContain('2,000 ج.م')
  })

  it('displays bank name and account number for non-cash bank transfer payments', () => {
    const html = renderReceipt({
      id: 104,
      transaction_number: 'PAY-000480',
      amount: 1000,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'bank_transfer',
      payment_source: 'down_payment',
      sender_transfer_number: '01111222333',
      beneficiary_name: 'شركة العراقي',
      bank_name: 'البنك الأهلي',
      account_number: '12345678901234',
      user: { id: 3, name: 'Hossam' },
    })

    expect(html).toContain('تحويل بنكي')
    expect(html).toContain('تفاصيل الدفع :')
    expect(html).toContain('من :')
    expect(html).toContain('01111222333')
    expect(html).toContain('إلى :')
    expect(html).toContain('12345678901234')
    expect(html).toContain('شركة العراقي — البنك الأهلي')
  })

  it('uses explicit organization and general logo props for static-markup printing', () => {
    const html = renderToStaticMarkup(
      createElement(PaymentReceiptDocument, {
        payment: {
          id: 107,
          transaction_number: 'PAY-000483',
          amount: 200,
          paid_at: '2026-12-29T20:53:00Z',
          payment_method: 'cash',
          payment_source: 'down_payment',
        },
        organization: {
          id: 1,
          name: 'Eleraqy Trading',
          name_ar: 'Eleraqy Trading',
        },
        general: {
          logo_url: 'https://cdn.example.com/logo.png',
        } as never,
      }),
    )

    expect(html).toContain('Eleraqy Trading')
    expect(html).toContain('https://cdn.example.com/logo.png')
    expect(html).not.toContain('مؤسسة العراقي')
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
