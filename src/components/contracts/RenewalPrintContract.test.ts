import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { SalesInvoice } from '../../api/types'
import { InstallmentContractDocument } from './InstallmentContractDocument'
import {
  collectionPaymentMethodLabel,
  convertToInstallmentLabel,
  resolveCollectionPaymentMethod,
  reversedPaidTotal,
} from '../../lib/contractFields'

function makeRenewalInvoice(overrides: Partial<SalesInvoice> = {}): SalesInvoice {
  return {
    id: 9001,
    organization_id: 1,
    branch_id: 1,
    invoice_number: 'QA-REN-20261228-1',
    customer_id: 501,
    status: 'confirmed',
    review_status: 'approved',
    contract_status: 'active',
    payment_term: 'cash',
    payment_status: 'paid',
    contract_kind: 'subscription_renewal',
    renewal_type: 'annual',
    invoice_date: '2026-12-28',
    subscription_renewal_date: '2027-12-28',
    subtotal: '825.00',
    discount_amount: '0.00',
    installation_fee: '0.00',
    transportation_fee: '0.00',
    tax_amount: '0.00',
    total: '825.00',
    paid_amount: '825.00',
    balance_due: '0.00',
    customer: {
      id: 501,
      name: 'عميل تجريبي QA',
      phone: '01000000001',
      phone_2: '01100000002',
    },
    branch: {
      id: 1,
      name: 'Test Branch',
      name_ar: 'الفرع الرئيسي',
    },
    lines: [
      {
        id: 1,
        sales_invoice_id: 9001,
        line_type: 'device',
        line_contract_kind: 'subscription_renewal',
        quantity: 1,
        unit_price: '825.00',
        discount: '0.00',
        line_total: '825.00',
        payment_term: 'cash',
        cash_schedule: 'immediate',
        renewal_type: 'annual',
        subscription_renewal_date: '2027-12-28',
        serial_number: '860000000000001',
        sim_number: '01000000099',
        username: 'Eleraqy90001',
      },
    ],
    payment_transactions: [
      {
        id: 10,
        transaction_number: 'PAY-000010',
        amount: '825.00',
        payment_method: 'cash',
        payment_source: 'pos_cash',
        status: 'active',
        paid_at: '2026-12-28T10:00:00Z',
      },
    ],
    ...overrides,
  } as SalesInvoice
}

describe('Subscription renewal print and payment method labels', () => {
  it('resolves wallet and transfer methods instead of mislabeling as cash', () => {
    const walletInvoice = makeRenewalInvoice({
      payment_transactions: [
        {
          id: 11,
          transaction_number: 'PAY-000011',
          amount: '825.00',
          payment_method: 'wallet',
          payment_source: 'pos_cash',
          status: 'active',
          paid_at: '2026-12-28T10:00:00Z',
        },
      ],
    })
    expect(resolveCollectionPaymentMethod(walletInvoice)).toBe('wallet')
    expect(collectionPaymentMethodLabel(resolveCollectionPaymentMethod(walletInvoice))).toBe('محفظة')
    expect(collectionPaymentMethodLabel('instapay')).toBe('إنستاباي')
    expect(collectionPaymentMethodLabel('bank_transfer')).toBe('تحويل بنكي')
  })

  it('renders cash renewal print with exact reference structure and no hardcoded names', () => {
    const html = renderToStaticMarkup(
      createElement(InstallmentContractDocument, { invoice: makeRenewalInvoice() }),
    )
    expect(html).toContain('تجديد إشتراك كاش')
    expect(html).toContain('السيد /')
    expect(html).toContain('اسم المستخدم /')
    expect(html).toContain('السيريال /')
    expect(html).toContain('الموبايل 1 /')
    expect(html).toContain('الموبايل 2 /')
    expect(html).toContain('تاريخ تجديد الاشتراك :')
    expect(html).toContain('تجديد اشتراك ( كاش )')
    expect(html).toContain('رسوم تجديد الاشتراك (')
    expect(html).toContain('( خالص )')
    expect(html).toContain('امضاء المسئول')
    expect(html).toContain('مدير الفرع')
    expect(html).not.toContain('sama.khaled')
    expect(html).not.toContain('Hossam Eleraqy')
  })

  it('never labels wallet renewal print as cash', () => {
    const walletInvoice = makeRenewalInvoice({
      payment_transactions: [
        {
          id: 12,
          transaction_number: 'PAY-000012',
          amount: '825.00',
          payment_method: 'wallet',
          payment_source: 'pos_cash',
          status: 'active',
          paid_at: '2026-12-28T10:00:00Z',
        },
      ],
    })
    const html = renderToStaticMarkup(
      createElement(InstallmentContractDocument, { invoice: walletInvoice }),
    )
    expect(html).toContain('تجديد إشتراك — محفظة')
    expect(html).toContain('تجديد اشتراك ( محفظة )')
    expect(html).not.toContain('تجديد اشتراك ( كاش )')
    expect(html).not.toContain('تجديد إشتراك كاش')
  })

  it('renders lifetime renewal note and cancelled status accurately', () => {
    const lifetime = makeRenewalInvoice({
      renewal_type: 'permanent',
      subscription_renewal_date: null,
      lines: [
        {
          ...makeRenewalInvoice().lines![0],
          renewal_type: 'permanent',
          subscription_renewal_date: null,
        },
      ],
    })
    const lifetimeHtml = renderToStaticMarkup(
      createElement(InstallmentContractDocument, { invoice: lifetime }),
    )
    expect(lifetimeHtml).toContain('تجديد الاشتراك مرة واحدة مدى الحياة.')

    const cancelled = makeRenewalInvoice({
      contract_status: 'cancelled',
      paid_amount: '0.00',
      payment_status: 'unpaid',
    })
    const cancelledHtml = renderToStaticMarkup(
      createElement(InstallmentContractDocument, { invoice: cancelled }),
    )
    expect(cancelledHtml).toContain('( ملغى )')
    expect(cancelledHtml).not.toContain('( خالص )')
  })

  it('uses renewal invoice_date (not stacked expiry), hides empty phone_2, and renders all 6 installments with shared contact header', () => {
    const sixInstallment = makeRenewalInvoice({
      invoice_date: '2026-12-28',
      subscription_renewal_date: '2028-12-28',
      payment_term: 'installment',
      payment_status: 'unpaid',
      paid_amount: '0.00',
      balance_due: '825.00',
      customer: {
        id: 501,
        name: 'عميل تجريبي QA',
        phone: '01000000001',
        phone_2: '',
        status: 'active',
      },
      lines: [
        {
          ...makeRenewalInvoice().lines![0],
          payment_term: 'installment',
          subscription_renewal_date: '2028-12-28',
          installment_plan: {
            id: 77,
            installment_count: 6,
            installment_amount: '137.50',
            down_payment: '0.00',
            interval_type: 'monthly',
            items: Array.from({ length: 6 }, (_, i) => ({
              id: 700 + i,
              installment_number: i + 1,
              sequence: i + 1,
              due_date: `2027-0${i + 1}-28`,
              amount: '137.50',
              paid_amount: '0.00',
              status: 'pending',
            })),
          },
        },
      ],
      payment_transactions: [],
    } as unknown as Partial<SalesInvoice>)

    const html = renderToStaticMarkup(
      createElement(InstallmentContractDocument, { invoice: sixInstallment }),
    )
    // Shared fixed header English block
    expect(html).toContain('Company')
    expect(html).toContain('Eleraqy Trading')
    expect(html).toContain('Security Systems')
    // Renewal execution date (NOT stacked 2028 expiry)
    expect(html).toContain('28 / 12 / 2026')
    expect(html).not.toContain('28 / 12 / 2028')
    // Empty phone_2 hidden
    expect(html).not.toContain('الموبايل 2 /')
    // All 6 installments rendered in dense grid
    expect(html).toContain('ic-renewal-grid-boxes--dense')
    expect(html).toContain('القسط 1')
    expect(html).toContain('القسط 6')
  })

  it('preserves wallet label on voided receipts, formats convert label dynamically, and exposes reversal total', () => {
    const rejectedWallet = makeRenewalInvoice({
      review_status: 'rejected',
      contract_status: 'cancelled',
      paid_amount: 0,
      payment_status: 'unpaid',
      payment_transactions: [
        {
          id: 77,
          amount: 825,
          payment_method: 'wallet',
          status: 'voided',
          paid_at: '2026-12-28T10:00:00Z',
        } as unknown as NonNullable<SalesInvoice['payment_transactions']>[number],
      ],
    })
    expect(resolveCollectionPaymentMethod(rejectedWallet)).toBe('wallet')
    expect(collectionPaymentMethodLabel(resolveCollectionPaymentMethod(rejectedWallet))).toBe('محفظة')
    expect(convertToInstallmentLabel(rejectedWallet)).toBe('تحويل من محفظة لقسط')
    expect(reversedPaidTotal(rejectedWallet)).toBe(825)

    const cashInvoice = makeRenewalInvoice({
      payment_transactions: [
        {
          id: 78,
          amount: 825,
          payment_method: 'cash',
          status: 'active',
          paid_at: '2026-12-28T10:00:00Z',
        } as unknown as NonNullable<SalesInvoice['payment_transactions']>[number],
      ],
    })
    expect(convertToInstallmentLabel(cashInvoice)).toBe('تحويل من كاش لقسط')
  })
})
