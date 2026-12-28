import type { InstallmentItem, InstallmentPlan, SalesInvoice, SalesInvoiceLine } from '../api/types'
import { fmtContractDate } from './contractFields'

export interface OwnershipTransferFinancialBreakdown {
  transferDate: string
  ownershipTransferFee: number
  subscriptionRenewalFee: number
  disassemblyInstallationFee: number
  remainingInstallmentsOnSource: number
  paidAmount: number
  remainingBalance: number
  paymentSchedule: { frequency: string; firstDueDate: string; summary?: string } | null
}

function lineAmount(line: SalesInvoiceLine): number {
  const total = line.line_total != null ? Number(line.line_total) : NaN
  if (Number.isFinite(total)) {
    return Math.max(0, total)
  }
  const qty = Number(line.quantity ?? 1)
  const unit = Number(line.unit_price ?? 0)
  const discount = Number(line.discount ?? 0)
  return Math.max(0, unit * qty - discount)
}

function isServiceLine(line: SalesInvoiceLine): boolean {
  if (line.line_type === 'service' || line.service_id) {
    return true
  }
  return line.line_type !== 'device' && lineAmount(line) > 0
}

export function resolveServiceCategory(line: SalesInvoiceLine): string {
  const fromService = line.service?.category
  if (fromService) {
    return fromService
  }
  const desc = (line.description ?? '').toLowerCase()
  if (desc.includes('نقل ملكية') || desc.includes('ownership')) {
    return 'ownership_transfer'
  }
  if (desc.includes('اشتراك') || desc.includes('subscription')) {
    return 'subscription'
  }
  if (desc.includes('فك') || desc.includes('uninstall')) {
    return 'uninstall'
  }
  if (desc.includes('تركيب') || desc.includes('installation')) {
    return 'installation'
  }
  return 'other'
}

export function sumLinesByCategories(
  lines: SalesInvoiceLine[] | undefined,
  categories: string[],
): number {
  if (!lines?.length) {
    return 0
  }
  const set = new Set(categories)
  return lines.reduce((sum, line) => {
    if (!isServiceLine(line)) {
      return sum
    }
    const category = resolveServiceCategory(line)
    if (!set.has(category)) {
      return sum
    }
    return sum + lineAmount(line)
  }, 0)
}

const DISPLAYED_FEE_CATEGORIES = [
  'ownership_transfer',
  'subscription',
  'uninstall',
  'installation',
]

function isDeferredCash(schedule?: string | null): boolean {
  return Boolean(schedule) && schedule !== 'immediate'
}

function lineCollectedNow(line: SalesInvoiceLine): number {
  const amount = lineAmount(line)
  const term = line.payment_term ?? ''
  if (term === 'installment') {
    const down = Number(line.installment_plan?.down_payment ?? 0)
    return Math.round(Math.min(amount, Math.max(0, down)) * 100) / 100
  }
  if (term !== 'cash' || isDeferredCash(line.cash_schedule)) {
    return 0
  }
  return amount
}

function invoiceLevelDownPayment(invoice: SalesInvoice): number {
  const plan =
    invoice.installment_plan ??
    invoice.installment_plans?.find((candidate) => candidate.sales_invoice_line_id == null)

  return Math.max(0, Number(plan?.down_payment ?? 0))
}

function collectedOnDisplayedLines(invoice: SalesInvoice): number {
  const lines = invoice.lines
  if (!lines?.length) {
    return 0
  }
  const set = new Set(DISPLAYED_FEE_CATEGORIES)
  const sum = lines.reduce((total, line) => {
    if (!isServiceLine(line) || !set.has(resolveServiceCategory(line))) {
      return total
    }
    return total + lineCollectedNow(line)
  }, 0)
  return Math.round((sum + invoiceLevelDownPayment(invoice)) * 100) / 100
}

function remainingOnSource(invoice: SalesInvoice): number {
  const fromRecord = invoice.ownership_transfer_record?.remaining_balance_at_transfer
  if (fromRecord != null && fromRecord !== '') {
    return Math.max(0, Number(fromRecord))
  }
  const fromSource = invoice.source_invoice?.balance_due
  if (fromSource != null && fromSource !== '') {
    return Math.max(0, Number(fromSource))
  }
  return 0
}

function intervalLabel(intervalType?: string | null): string {
  if (intervalType === 'weekly') {
    return 'أسبوعياً'
  }
  return 'شهرياً'
}

function buildScheduleFromPlan(
  intervalType: string | undefined | null,
  firstDueDate: string | undefined | null,
): OwnershipTransferFinancialBreakdown['paymentSchedule'] {
  if (!firstDueDate) {
    return null
  }
  const date = fmtContractDate(firstDueDate)
  if (date === '—') {
    return null
  }
  return { frequency: intervalLabel(intervalType), firstDueDate: date }
}

function findTransferServiceInstallmentPlan(invoice: SalesInvoice) {
  for (const line of invoice.lines ?? []) {
    if (!isServiceLine(line)) {
      continue
    }
    if (line.payment_term !== 'installment' && !line.installment_plan) {
      continue
    }
    const plan = line.installment_plan
    if (plan?.first_due_date) {
      return plan
    }
  }
  for (const plan of invoice.installment_plans ?? []) {
    if (plan.first_due_date) {
      return plan
    }
  }
  if (invoice.installment_plan?.first_due_date) {
    return invoice.installment_plan
  }
  return null
}

function findNextUnpaidSourceItem(invoice: SalesInvoice): InstallmentItem | null {
  const source = invoice.source_invoice
  if (!source) {
    return null
  }
  const items: InstallmentItem[] = []
  for (const plan of source.installment_plans ?? []) {
    if (plan.items?.length) {
      items.push(...plan.items)
    }
  }
  if (source.installment_plan?.items?.length) {
    items.push(...source.installment_plan.items)
  }
  if (source.installment_items?.length) {
    items.push(...source.installment_items)
  }
  const unpaid = items
    .filter((item) => {
      const status = (item.status ?? '').toLowerCase()
      if (status === 'paid') {
        return false
      }
      const amount = Number(item.amount ?? 0)
      const paid = Number(item.paid_amount ?? 0)
      return amount - paid > 0.009
    })
    .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))
  return unpaid[0] ?? null
}

function collectInvoicePlans(invoice: SalesInvoice): InstallmentPlan[] {
  const plans: InstallmentPlan[] = []
  const seen = new Set<number>()
  const push = (plan?: InstallmentPlan | null) => {
    if (!plan) return
    if (plan.id != null) {
      if (seen.has(plan.id)) return
      seen.add(plan.id)
    }
    plans.push(plan)
  }
  for (const line of invoice.lines ?? []) push(line.installment_plan)
  for (const plan of invoice.installment_plans ?? []) push(plan)
  push(invoice.installment_plan)
  return plans
}

function resolvePaymentSchedule(invoice: SalesInvoice) {
  const plans = collectInvoicePlans(invoice)
  const transferred = plans.find(
    (plan) => plan.transfer_origin === 'transferred_balance' && plan.first_due_date,
  )
  const fee = plans.find(
    (plan) => plan.transfer_origin === 'ownership_transfer_fee' && plan.first_due_date,
  )
  if (transferred?.first_due_date && fee?.first_due_date) {
    const oldSchedule = buildScheduleFromPlan(transferred.interval_type, transferred.first_due_date)
    const feeSchedule = buildScheduleFromPlan(fee.interval_type, fee.first_due_date)
    if (oldSchedule && feeSchedule) {
      return {
        ...oldSchedule,
        summary: `يتم سداد الأقساط المنقولة ${oldSchedule.frequency} من ${oldSchedule.firstDueDate}، ثم رسوم النقل ${feeSchedule.frequency} من ${feeSchedule.firstDueDate}`,
      }
    }
  }
  if (transferred?.first_due_date) {
    const schedule = buildScheduleFromPlan(transferred.interval_type, transferred.first_due_date)
    if (schedule) return schedule
  }

  const transferPlan = findTransferServiceInstallmentPlan(invoice)
  if (transferPlan) {
    const schedule = buildScheduleFromPlan(transferPlan.interval_type, transferPlan.first_due_date)
    if (schedule) {
      return schedule
    }
  }

  const nextItem = findNextUnpaidSourceItem(invoice)
  if (nextItem?.due_date) {
    const sourcePlan =
      invoice.source_invoice?.installment_plans?.[0] ??
      invoice.source_invoice?.installment_plan
    const interval = sourcePlan?.interval_type ?? 'monthly'
    return buildScheduleFromPlan(interval, nextItem.due_date)
  }

  return null
}

export function buildOwnershipTransferFinancialBreakdown(
  invoice: SalesInvoice,
): OwnershipTransferFinancialBreakdown {
  const lines = invoice.lines ?? []
  const ownershipTransferFee = sumLinesByCategories(lines, ['ownership_transfer'])
  const subscriptionRenewalFee = sumLinesByCategories(lines, ['subscription'])
  const disassemblyInstallationFee = sumLinesByCategories(lines, ['uninstall', 'installation'])
  const remainingInstallmentsOnSource = remainingOnSource(invoice)
  const displayedFees =
    ownershipTransferFee + subscriptionRenewalFee + disassemblyInstallationFee
  const paidAmount = Math.min(displayedFees, collectedOnDisplayedLines(invoice))
  const charges =
    ownershipTransferFee +
    subscriptionRenewalFee +
    disassemblyInstallationFee +
    remainingInstallmentsOnSource
  const remainingBalance = Math.max(0, Math.round((charges - paidAmount) * 100) / 100)

  return {
    transferDate: fmtContractDate(
      invoice.ownership_transfer_record?.transferred_at ??
        invoice.invoice_date ??
        invoice.confirmed_at,
    ),
    ownershipTransferFee,
    subscriptionRenewalFee,
    disassemblyInstallationFee,
    remainingInstallmentsOnSource,
    paidAmount,
    remainingBalance,
    paymentSchedule: resolvePaymentSchedule(invoice),
  }
}
