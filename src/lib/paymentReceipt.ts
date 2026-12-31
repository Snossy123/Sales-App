import { api } from '../api/client'
import type { PaymentTransaction, SalesInvoice } from '../api/types'
import { printPaymentReceiptById } from './printPaymentReceipt'

const autoPrintedKeys = new Set<string>()

function markAutoPrinted(key: string): boolean {
  if (autoPrintedKeys.has(key)) return false
  autoPrintedKeys.add(key)
  try {
    const storageKey = `gps:receipt-auto-printed:${key}`
    if (window.sessionStorage.getItem(storageKey) === '1') {
      return false
    }
    window.sessionStorage.setItem(storageKey, '1')
  } catch {
    // ignore storage errors in restricted contexts
  }
  return true
}

export function openPaymentReceiptPrint(
  paymentId: number,
  options?: { reprint?: boolean; autoPrint?: boolean },
): void {
  const params = new URLSearchParams()
  if (options?.autoPrint !== false) params.set('print', '1')
  if (options?.reprint) params.set('reprint', '1')
  const qs = params.toString()
  window.open(`/payments/${paymentId}/receipt${qs ? `?${qs}` : ''}`, '_blank', 'noopener,noreferrer')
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

/**
 * Automatically print the payment receipt ONCE after saving/confirming a contract,
 * service, renewal, or ownership transfer ONLY when an actual payment > 0 exists.
 */
export async function autoPrintInvoicePaymentReceipt(
  invoice?: Pick<SalesInvoice, 'id' | 'paid_amount' | 'payment_transactions'> | null,
): Promise<boolean> {
  if (!invoice?.id) return false
  if (Number(invoice.paid_amount ?? 0) <= 0) return false

  let activePayments: PaymentTransaction[] = (invoice.payment_transactions ?? []).filter(
    (tx) => tx.status === 'active' && Number(tx.amount ?? 0) > 0,
  )

  if (activePayments.length === 0) {
    try {
      const { data } = await api.get<{ data?: PaymentTransaction[] }>(
        `/sales-invoices/${invoice.id}/payments`,
      )
      activePayments = (data?.data ?? []).filter(
        (tx) => tx.status === 'active' && Number(tx.amount ?? 0) > 0,
      )
    } catch {
      return false
    }
  }

  if (activePayments.length === 0) return false

  const target = activePayments[activePayments.length - 1]
  const dedupeKey = `invoice:${invoice.id}:payment:${target.id}`
  if (!markAutoPrinted(dedupeKey)) return false

  try {
    await printPaymentReceiptById(target.id, { reprint: false })
  } catch {
    openPaymentReceiptPrint(target.id, { reprint: false })
  }
  return true
}

export function resetAutoPrintReceiptCacheForTests(): void {
  autoPrintedKeys.clear()
  try {
    const keys: string[] = []
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i)
      if (key?.startsWith('gps:receipt-auto-printed:')) keys.push(key)
    }
    for (const key of keys) window.sessionStorage.removeItem(key)
  } catch {
    // ignore
  }
}
