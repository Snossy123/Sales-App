import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PaymentTransactionReceipt } from '../../api/types'
import { CUSTOMER_SUPPORT_PHONE } from '../../lib/companyContacts'
import { PAYMENT_RECEIPT_PRINT_CSS } from '../../lib/paymentReceiptPrintStyles'
import { PaymentReceiptDocument } from './PaymentReceiptDocument'

function renderReceipt(payment: PaymentTransactionReceipt, reprint = false): string {
  return renderToStaticMarkup(createElement(PaymentReceiptDocument, { payment, reprint }))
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

  it('includes contract type/number, device serial, remaining balance, approval status, employee, branch, and support number', () => {
    const html = renderReceipt({
      id: 101,
      transaction_number: 'PAY-000477',
      amount: 150,
      status: 'active',
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'cash',
      payment_source: 'down_payment',
      device_serial: '20261231999001',
      reference: 'REF-101',
      customer: { id: 1, name: 'محمود فرحان نادي', phone: '01101848108' },
      sales_invoice: {
        id: 19,
        invoice_number: 'INV-000019',
        contract_kind: 'new_contract',
        review_status: 'pending',
        branch: { id: 1, name_ar: 'امبابة' },
      },
      user: { id: 3, name: 'Hossam' },
      contract_balance_after: 1200,
    })

    expect(html).toContain('INV-000019')
    expect(html).toContain('العقد / الفاتورة :')
    expect(html).toContain('20261231999001')
    expect(html).toContain('الجهاز / السريال :')
    expect(html).toContain('REF-101')
    expect(html).toContain('نقدي')
    expect(html).not.toContain('>كاش<')
    expect(html).toContain('الموظف :')
    expect(html).toContain('الفرع :')
    expect(html).toContain('امبابة')
    expect(html).toContain('حالة الاعتماد :')
    expect(html).toContain('قيد المراجعة')
    expect(html).toContain('المتبقي على العقد :')
    expect(html).toContain('1,200 ج.م')
    expect(html).toContain(CUSTOMER_SUPPORT_PHONE)
    expect(html).toContain('شكراً لاختياركم شركة العراقي <span class="pr-star" aria-hidden="true">★</span>')
    expect(html).toContain('class="pr-logo"')
    expect(html).toContain('/contract/logo.png')
    expect(html).toContain('إيصال دفع')
    expect(html).toContain('pr-ribbon')
    expect(html).toContain('pr-amount-badge')
  })

  it('never labels wallet/pos_cash payments as cash', () => {
    const html = renderReceipt({
      id: 102,
      transaction_number: 'PAY-000478',
      amount: 150,
      status: 'active',
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'wallet',
      payment_source: 'pos_cash',
      sender_transfer_number: '01023489765',
      beneficiary_name: 'asmaa',
      collection_payment_account: { phone: '01099998888', beneficiary_name: 'asmaa' },
      customer: { id: 1, name: 'محمود فرحان نادي', phone: '01101848108' },
      sales_invoice: { id: 19, invoice_number: 'INV-000019', branch: { id: 1, name_ar: 'امبابة' } },
      contract_balance_after: 2350,
      user: { id: 3, name: 'Hossam' },
    })

    expect(html).toContain('محفظة')
    expect(html).toContain('دفعة تعاقد')
    expect(html).not.toContain('دفعة تعاقد كاش')
    expect(html).not.toContain('>نقدي<')
    expect(html).toContain('01023489765')
    expect(html).toContain('01099998888')
    expect(html).toContain('asmaa')
    expect(html).toContain('INV-000019')
  })

  it('displays installment number, remaining installments count, and remaining balance', () => {
    const fallbackHtml = renderReceipt({
      id: 105,
      transaction_number: 'PAY-000481',
      amount: 150,
      paid_at: '2026-12-29T20:53:00Z',
      payment_method: 'cash',
      payment_source: 'installment',
      installment_item: { id: 6, sequence: 3, amount: 500, paid_amount: 150, discount_amount: 50 },
      remaining_installments_count: 4,
      sales_invoice: { id: 20, invoice_number: 'INV-000020', balance_due: 2000 },
      user: { id: 3, name: 'Hossam' },
    })

    expect(fallbackHtml).toContain('<dt>رقم القسط :</dt>')
    expect(fallbackHtml).toContain('<dd>3</dd>')
    expect(fallbackHtml).toContain('الأقساط المتبقية :')
    expect(fallbackHtml).toContain('4 أقساط')
    expect(fallbackHtml).toContain('المتبقي على العقد :')
    expect(fallbackHtml).toContain('2,000 ج.م')
  })

  it('renders copy badge on reprint and clear reversal header for voided/refunded documents', () => {
    const reprintHtml = renderReceipt(
      {
        id: 201,
        transaction_number: 'PAY-201',
        amount: 300,
        status: 'active',
        payment_method: 'instapay',
        payment_source: 'down_payment',
      },
      true,
    )
    expect(reprintHtml).toContain('نسخة — إعادة طباعة')
    expect(reprintHtml).toContain('إنستاباي')

    const voidHtml = renderReceipt({
      id: 202,
      transaction_number: 'PAY-202',
      amount: 300,
      status: 'voided',
      payment_method: 'cash',
      payment_source: 'down_payment',
      refund_reason: 'إدخال خاطئ',
    })
    expect(voidHtml).toContain('مستند عكسي — إلغاء دفعة')
    expect(voidHtml).toContain('إدخال خاطئ')
    expect(voidHtml).toContain('payment-receipt--reversal')
    expect(voidHtml).not.toContain('المتبقي على العقد :')

    const refundHtml = renderReceipt({
      id: 203,
      transaction_number: 'REF-203',
      amount: -300,
      status: 'active',
      refund_of_id: 201,
      refund_of: { id: 201, transaction_number: 'PAY-201' },
      refund_reason: 'استرداد عميل',
      payment_method: 'bank_transfer',
      payment_source: 'refund',
    })
    expect(refundHtml).toContain('مستند عكسي — استرداد')
    expect(refundHtml).toContain('PAY-201')
    expect(refundHtml).toContain('-300 ج.م')
    expect(refundHtml).toContain('تحويل بنكي')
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
    expect(html).toContain('<dd>1، 2</dd>')
    expect(html).toContain('توزيع الأقساط :')
    expect(html).toContain('قسط #1')
    expect(html).toContain('300 ج.م')
    expect(html).toContain('قسط #2')
    expect(html).toContain('200 ج.م')
    expect(html).toContain('إجمالي الدفعة المحصّلة')
    expect(html).toContain('500 ج.م')
    expect(html).toContain('المتبقي على العقد :')
    expect(html).toContain('1,500 ج.م')
  })
})
