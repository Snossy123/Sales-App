import { api } from '../api/client'
import type { PaymentTransaction, SalesInvoice } from '../api/types'
import { printPaymentReceiptsByIds } from './printPaymentReceipt'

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

export function normalizeReceiptIds(ids: Array<number | undefined | null>): number[] {
  return [...new Set(ids.filter((id): id is number => typeof id === 'number' && id > 0))].sort(
    (a, b) => a - b,
  )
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

export function openPaymentReceiptsPrint(
  paymentIds: number[],
  options?: { reprint?: boolean; autoPrint?: boolean },
): void {
  const ids = normalizeReceiptIds(paymentIds)
  if (ids.length === 0) return
  if (ids.length === 1) {
    openPaymentReceiptPrint(ids[0], options)
    return
  }

  const params = new URLSearchParams()
  params.set('ids', ids.join(','))
  if (options?.autoPrint !== false) params.set('print', '1')
  if (options?.reprint) params.set('reprint', '1')
  window.open(`/payments/${ids[0]}/receipt?${params.toString()}`, '_blank', 'noopener,noreferrer')
}

export function collectionReceiptIds(
  data?: { id?: number; related_payment_ids?: number[] } | null,
): number[] {
  return normalizeReceiptIds([data?.id, ...(data?.related_payment_ids ?? [])])
}

/** Print ALL related receipts independently inside a single print job immediately after collection. */
export function openCollectionReceipts(
  data?: { id?: number; related_payment_ids?: number[] } | null,
): void {
  const ids = collectionReceiptIds(data)
  if (ids.length === 0) return
  void printPaymentReceiptsByIds(ids).catch(() => {
    openPaymentReceiptsPrint(ids)
  })
}

/**
 * Automatically print ALL active positive payment receipts on a contract/service/renewal/transfer
 * (e.g., down payment + installation fee + transportation fee) ONCE after save/confirm.
 * Each receipt is printed independently with its own number, amount, source label, payment method,
 * approval status, and remaining contract balance. Strictly read-only (never creates/duplicates payments).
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

  const ids = normalizeReceiptIds(activePayments.map((tx) => tx.id))
  if (ids.length === 0) return false

  const dedupeKey = `invoice:${invoice.id}:payments:${ids.join(',')}`
  if (!markAutoPrinted(dedupeKey)) return false

  try {
    await printPaymentReceiptsByIds(ids, { reprint: false })
  } catch {
    openPaymentReceiptsPrint(ids, { reprint: false })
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
