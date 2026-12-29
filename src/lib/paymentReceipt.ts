import { printPaymentReceiptById } from './printPaymentReceipt'

export function openPaymentReceiptPrint(paymentId: number): void {
  window.open(`/payments/${paymentId}/receipt?print=1`, '_blank', 'noopener,noreferrer')
}

export function collectionReceiptIds(
  data?: { id?: number; related_payment_ids?: number[] } | null,
): number[] {
  const ids = [data?.id, ...(data?.related_payment_ids ?? [])]
    .filter((id): id is number => typeof id === 'number' && id > 0)
  return [...new Set(ids)]
}

/** Print the consolidated receipt directly in the same tab immediately after collection. */
export function openCollectionReceipts(
  data?: { id?: number; related_payment_ids?: number[] } | null,
): void {
  const ids = collectionReceiptIds(data)
  if (ids.length === 0) return
  const lastId = ids[ids.length - 1]
  void printPaymentReceiptById(lastId).catch(() => {
    openPaymentReceiptPrint(lastId)
  })
}
