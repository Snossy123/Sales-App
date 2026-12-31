import type { PaymentReceiptBatchLine, PaymentTransactionReceipt } from '../api/types'
import { extractTransferDetail, paymentMethodLabels } from './paymentSources'

const paymentSourceLabels: Record<string, string> = {
  installment: 'قسط',
  external: 'تحصيل خارجي',
  down_payment: 'مقدم',
  pos_cash: 'دفعة تعاقد',
  transportation_fee: 'رسوم تنقلات',
  contract_disbursement: 'استرداد استرجاع',
  service: 'خدمة',
  subscription_renewal: 'تجديد اشتراك',
  ownership_transfer: 'نقل ملكية',
  contract_return_debt: 'مديونية استرجاع',
  distributor_balance: 'رصيد موزع',
  verification: 'تحقق من سجل قديم',
  refund: 'استرداد',
}

export function resolveReceiptOperationLabel(payment: PaymentTransactionReceipt): string {
  const source = payment.payment_source ?? ''
  const notes = (payment.notes ?? '').toLowerCase()
  const isNewContract = payment.sales_invoice?.contract_kind === 'new_contract'

  if (source === 'down_payment') {
    return isNewContract ? 'مقدم جهاز GPS' : 'مقدم'
  }
  if (source === 'contract_disbursement') {
    return Number(payment.amount ?? 0) < 0 ? 'استرداد استرجاع' : 'أمر دفع'
  }
  if (source === 'transportation_fee') {
    return 'رسوم تنقلات'
  }
  if (source === 'pos_cash') {
    if (notes.includes('تركيب') || notes.includes('installation')) {
      return 'رسوم تركيب'
    }
    if (notes.includes('تنقل') || notes.includes('transport')) {
      return 'رسوم تنقلات'
    }
    if (notes.includes('مقدم') || notes.includes('down payment')) {
      return isNewContract ? 'مقدم جهاز GPS' : 'مقدم'
    }
    return 'دفعة تعاقد'
  }

  return paymentSourceLabels[source] ?? source ?? '—'
}

export function resolvePaymentMethodLabel(method?: string | null): string {
  if (!method?.trim()) return '—'
  return paymentMethodLabels[method] ?? method
}

/**
 * Consolidates multiple payment transactions from the same contract/action
 * into ONE single itemized payment receipt document (strictly read-only).
 */
export function consolidatePaymentReceipts(
  payments: PaymentTransactionReceipt[],
): PaymentTransactionReceipt | null {
  if (payments.length === 0) return null

  const sorted = [...payments].sort((a, b) => a.id - b.id)
  if (sorted.length === 1) {
    return sorted[0]
  }

  const latest = sorted[sorted.length - 1]
  const total = Math.round(sorted.reduce((sum, p) => sum + Number(p.amount ?? 0), 0) * 100) / 100
  const uniqueMethods = [
    ...new Set(
      sorted
        .map((p) => p.payment_method?.trim())
        .filter((m): m is string => Boolean(m)),
    ),
  ]
  const methodSummary = uniqueMethods.map((m) => resolvePaymentMethodLabel(m)).join(' + ') || '—'
  const txnNumbers = sorted
    .map((p) => p.transaction_number?.trim())
    .filter((num): num is string => Boolean(num))

  const batchLines: PaymentReceiptBatchLine[] = sorted.map((p) => {
    const transfer = extractTransferDetail(p)
    return {
      id: p.id,
      transaction_number: p.transaction_number ?? `#${p.id}`,
      label: resolveReceiptOperationLabel(p),
      amount: Number(p.amount ?? 0),
      payment_method: p.payment_method ?? null,
      payment_method_label: resolvePaymentMethodLabel(p.payment_method),
      reference: p.reference?.trim() || transfer?.sender_transfer_number?.trim() || null,
      account_number: transfer?.account_number ?? null,
      beneficiary_name: transfer?.beneficiary_name ?? null,
      bank_name: transfer?.bank_name ?? null,
    }
  })

  const baseWithInvoice = sorted.find((p) => p.sales_invoice) ?? latest
  const baseWithCustomer = sorted.find((p) => p.customer) ?? latest
  const baseWithSerial = sorted.find((p) => p.device_serial?.trim()) ?? latest
  const baseWithUser = sorted.find((p) => p.user?.name) ?? latest

  return {
    ...latest,
    customer: baseWithCustomer.customer,
    sales_invoice: baseWithInvoice.sales_invoice,
    device_serial: baseWithSerial.device_serial,
    user: baseWithUser.user,
    contract_balance_after:
      typeof latest.contract_balance_after === 'number'
        ? latest.contract_balance_after
        : baseWithInvoice.contract_balance_after,
    amount: total,
    batch_total: total,
    batch_payment_ids: sorted.map((p) => p.id),
    batch_transaction_numbers: txnNumbers,
    batch_lines: batchLines,
    payment_method_summary: methodSummary,
    has_mixed_payment_methods: uniqueMethods.length > 1,
  }
}
