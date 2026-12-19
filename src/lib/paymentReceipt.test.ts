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

  it('opens collection receipts after a successful collection instead of doing nothing', () => {
    const open = vi.fn()
    vi.stubGlobal('window', { open })

    openCollectionReceipts({ id: 12, related_payment_ids: [13] })

    expect(open).toHaveBeenCalledWith('/payments/12/receipt?print=1', '_blank', 'noopener,noreferrer')
    expect(open).toHaveBeenCalledWith('/payments/13/receipt?print=1', '_blank', 'noopener,noreferrer')
  })
})
