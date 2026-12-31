import { afterEach, describe, expect, it, vi } from 'vitest'

const printByIdsMock = vi.hoisted(() => vi.fn())
const apiGetMock = vi.hoisted(() => vi.fn())

vi.mock('./printPaymentReceipt', () => ({
  printPaymentReceiptsByIds: printByIdsMock,
  printPaymentReceiptById: (id: number, opts?: { reprint?: boolean }) =>
    printByIdsMock([id], opts),
}))

vi.mock('../api/client', () => ({
  api: { get: apiGetMock },
}))

import {
  autoPrintInvoicePaymentReceipt,
  openCollectionReceipts,
  openPaymentReceiptPrint,
  openPaymentReceiptsPrint,
  resetAutoPrintReceiptCacheForTests,
} from './paymentReceipt'

describe('payment receipt printing', () => {
  afterEach(() => {
    resetAutoPrintReceiptCacheForTests()
    vi.unstubAllGlobals()
    printByIdsMock.mockReset()
    apiGetMock.mockReset()
  })

  it('opens the printable receipt for a manual reprint with reprint flag', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openPaymentReceiptPrint(44)
    expect(open).toHaveBeenCalledWith('/payments/44/receipt?print=1', '_blank', 'noopener,noreferrer')

    openPaymentReceiptPrint(44, { reprint: true })
    expect(open).toHaveBeenCalledWith('/payments/44/receipt?print=1&reprint=1', '_blank', 'noopener,noreferrer')
  })

  it('opens all contract receipts in ONE tab via ids query param for multi-receipt reprint', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openPaymentReceiptsPrint([501, 499, 500, 499], { reprint: true })
    expect(open).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith(
      '/payments/499/receipt?ids=499%2C500%2C501&print=1&reprint=1',
      '_blank',
      'noopener,noreferrer',
    )
  })

  it('auto-prints ALL THREE receipts (down payment, installation, transport) together ONCE with zero writes', async () => {
    printByIdsMock.mockResolvedValueOnce(undefined)
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    const invoice = {
      id: 269,
      paid_amount: 740,
      payment_transactions: [
        { id: 499, transaction_number: 'PAY-000499', amount: 500, status: 'active', payment_source: 'down_payment', payment_method: 'cash' },
        { id: 500, transaction_number: 'PAY-000500', amount: 150, status: 'active', payment_source: 'pos_cash', notes: 'رسوم تركيب', payment_method: 'cash' },
        { id: 501, transaction_number: 'PAY-000501', amount: 90, status: 'active', payment_source: 'transportation_fee', payment_method: 'wallet' },
      ],
    }

    expect(await autoPrintInvoicePaymentReceipt(invoice)).toBe(true)
    expect(printByIdsMock).toHaveBeenCalledTimes(1)
    expect(printByIdsMock).toHaveBeenCalledWith([499, 500, 501], { reprint: false })
    expect(open).not.toHaveBeenCalled()
    expect(apiGetMock).not.toHaveBeenCalled()

    // Duplicate call is deduped — does NOT re-print or trigger any write
    expect(await autoPrintInvoicePaymentReceipt(invoice)).toBe(false)
    expect(printByIdsMock).toHaveBeenCalledTimes(1)
  })

  it('auto-prints any subset of payments (e.g., 2 receipts) and skips zero/unpaid invoices', async () => {
    printByIdsMock.mockResolvedValue(undefined)
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    // Zero payment -> never prints
    expect(await autoPrintInvoicePaymentReceipt({ id: 100, paid_amount: 0 })).toBe(false)
    expect(printByIdsMock).not.toHaveBeenCalled()

    // 2 receipts subset (installation + transport only)
    const subset = {
      id: 270,
      paid_amount: 240,
      payment_transactions: [
        { id: 601, transaction_number: 'PAY-000601', amount: 150, status: 'active', payment_source: 'pos_cash', payment_method: 'cash' },
        { id: 602, transaction_number: 'PAY-000602', amount: 90, status: 'active', payment_source: 'transportation_fee', payment_method: 'wallet' },
      ],
    }
    expect(await autoPrintInvoicePaymentReceipt(subset)).toBe(true)
    expect(printByIdsMock).toHaveBeenCalledWith([601, 602], { reprint: false })
  })

  it('fetches payments when not embedded and falls back to multi-receipt tab if direct print fails', async () => {
    apiGetMock.mockResolvedValueOnce({ data: { data: [] } })
    expect(await autoPrintInvoicePaymentReceipt({ id: 202, paid_amount: 300 })).toBe(false)
    expect(apiGetMock).toHaveBeenCalledWith('/sales-invoices/202/payments')

    printByIdsMock.mockRejectedValueOnce(new Error('print failed'))
    const open = vi.fn()
    vi.stubGlobal('window', { open })
    apiGetMock.mockResolvedValueOnce({
      data: {
        data: [
          { id: 499, amount: 500, status: 'active' },
          { id: 500, amount: 150, status: 'active' },
          { id: 501, amount: 90, status: 'active' },
        ],
      },
    })
    expect(await autoPrintInvoicePaymentReceipt({ id: 269, paid_amount: 740 })).toBe(true)
    expect(open).toHaveBeenCalledWith(
      '/payments/499/receipt?ids=499%2C500%2C501&print=1',
      '_blank',
      'noopener,noreferrer',
    )
  })

  it('prints all related collection receipts together in one job', async () => {
    printByIdsMock.mockResolvedValueOnce(undefined)
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openCollectionReceipts({ id: 12, related_payment_ids: [12, 13] })
    await Promise.resolve()

    expect(printByIdsMock).toHaveBeenCalledTimes(1)
    expect(printByIdsMock).toHaveBeenCalledWith([12, 13])
    expect(open).not.toHaveBeenCalled()
  })
})
