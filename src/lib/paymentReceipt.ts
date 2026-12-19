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

/** Open the printable receipt after a successful collection. */
export function openCollectionReceipts(
  data?: { id?: number; related_payment_ids?: number[] } | null,
): void {
  collectionReceiptIds(data).forEach((id) => openPaymentReceiptPrint(id))
}
