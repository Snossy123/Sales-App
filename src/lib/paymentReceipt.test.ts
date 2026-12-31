import { afterEach, describe, expect, it, vi } from 'vitest'

const printByIdMock = vi.hoisted(() => vi.fn())
const apiGetMock = vi.hoisted(() => vi.fn())

vi.mock('./printPaymentReceipt', () => ({
  printPaymentReceiptById: printByIdMock,
}))

vi.mock('../api/client', () => ({
  api: { get: apiGetMock },
}))

import {
  autoPrintInvoicePaymentReceipt,
  openCollectionReceipts,
  openPaymentReceiptPrint,
  resetAutoPrintReceiptCacheForTests,
} from './paymentReceipt'

describe('payment receipt printing', () => {
  afterEach(() => {
    resetAutoPrintReceiptCacheForTests()
    vi.unstubAllGlobals()
    printByIdMock.mockReset()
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

  it('auto-prints ONCE when paid_amount > 0 and never for zero/unpaid invoices', async () => {
    printByIdMock.mockResolvedValue(undefined)
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    // Zero payment -> must NOT print
    const zeroPrinted = await autoPrintInvoicePaymentReceipt({ id: 100, paid_amount: 0 })
    expect(zeroPrinted).toBe(false)
    expect(printByIdMock).not.toHaveBeenCalled()

    // Positive payment embedded -> prints ONCE
    const invoice = {
      id: 101,
      paid_amount: 500,
      payment_transactions: [
        { id: 77, transaction_number: 'PAY-77', amount: 500, status: 'active', payment_method: 'wallet' },
      ],
    }
    expect(await autoPrintInvoicePaymentReceipt(invoice)).toBe(true)
    expect(printByIdMock).toHaveBeenCalledTimes(1)
    expect(printByIdMock).toHaveBeenCalledWith(77, { reprint: false })

    // Repeated call for same invoice+payment -> deduped, must NOT print twice
    expect(await autoPrintInvoicePaymentReceipt(invoice)).toBe(false)
    expect(printByIdMock).toHaveBeenCalledTimes(1)
  })

  it('fetches payments when not embedded and skips printing when no active payment exists', async () => {
    printByIdMock.mockResolvedValue(undefined)
    apiGetMock.mockResolvedValueOnce({ data: { data: [] } })

    expect(await autoPrintInvoicePaymentReceipt({ id: 202, paid_amount: 300 })).toBe(false)
    expect(apiGetMock).toHaveBeenCalledWith('/sales-invoices/202/payments')
    expect(printByIdMock).not.toHaveBeenCalled()

    apiGetMock.mockResolvedValueOnce({
      data: {
        data: [{ id: 88, transaction_number: 'PAY-88', amount: 300, status: 'active', payment_method: 'instapay' }],
      },
    })
    expect(await autoPrintInvoicePaymentReceipt({ id: 203, paid_amount: 300 })).toBe(true)
    expect(printByIdMock).toHaveBeenCalledWith(88, { reprint: false })
  })

  it('prints a single consolidated receipt directly in the same tab after collection', async () => {
    printByIdMock.mockResolvedValueOnce(undefined)
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openCollectionReceipts({ id: 12, related_payment_ids: [12, 13] })
    await Promise.resolve()

    expect(printByIdMock).toHaveBeenCalledTimes(1)
    expect(printByIdMock).toHaveBeenCalledWith(13)
    expect(open).not.toHaveBeenCalled()
  })

  it('falls back to opening the receipt tab if direct printing fails', async () => {
    printByIdMock.mockRejectedValueOnce(new Error('print failed'))
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openCollectionReceipts({ id: 19 })
    await Promise.resolve()
    await Promise.resolve()

    expect(printByIdMock).toHaveBeenCalledWith(19)
    expect(open).toHaveBeenCalledWith('/payments/19/receipt?print=1', '_blank', 'noopener,noreferrer')
  })
})
