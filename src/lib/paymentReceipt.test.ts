import { afterEach, describe, expect, it, vi } from 'vitest'
import { openCollectionReceipts, openPaymentReceiptPrint } from './paymentReceipt'

describe('payment receipt printing', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens the printable receipt for a collected payment', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openPaymentReceiptPrint(44)
    expect(open).toHaveBeenCalledWith('/payments/44/receipt?print=1', '_blank', 'noopener,noreferrer')
  })

  it('opens a single consolidated receipt after a split collection', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openCollectionReceipts({ id: 12, related_payment_ids: [12, 13] })

    expect(open).toHaveBeenCalledTimes(1)
    expect(open).toHaveBeenCalledWith('/payments/13/receipt?print=1', '_blank', 'noopener,noreferrer')
  })
})
