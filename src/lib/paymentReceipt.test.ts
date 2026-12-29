import { afterEach, describe, expect, it, vi } from 'vitest'

const printByIdMock = vi.hoisted(() => vi.fn())

vi.mock('./printPaymentReceipt', () => ({
  printPaymentReceiptById: printByIdMock,
}))

import { openCollectionReceipts, openPaymentReceiptPrint } from './paymentReceipt'

describe('payment receipt printing', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    printByIdMock.mockReset()
  })

  it('opens the printable receipt for a manual reprint', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openPaymentReceiptPrint(44)
    expect(open).toHaveBeenCalledWith('/payments/44/receipt?print=1', '_blank', 'noopener,noreferrer')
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
