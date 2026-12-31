import type { InstallmentItem, InstallmentPlan, PaymentTransaction, SalesInvoice } from '../api/types'
import { collectionPaymentMethodLabel, resolveCollectionPaymentMethod, resolveLinePlan } from './contractFields'
import { formatNumber } from './format'
import { installmentDueDate } from './installmentSchedule'
import { formatInvoiceDate } from './sales'

export type ContractStatusFilter = 'confirmed' | 'unconfirmed' | 'all'

export interface ContractSummary {
  downPayment: number
  installmentCount: number
  paidAmount: number
  remaining: number
}

function getInstallmentPlan(invoice: SalesInvoice) {
  return resolveLinePlan(invoice.lines?.[0], invoice)
}

function planIdentity(plan: InstallmentPlan): string {
  if (plan.id != null) return `id:${plan.id}`
  if (plan.sales_invoice_line_id != null) return `line:${plan.sales_invoice_line_id}`
  return 'invoice'
}

/** An invoice-level plan is returned for every line. Count that plan once. */
function uniqueResolvedPlans(invoice: SalesInvoice): InstallmentPlan[] {
  const lines = invoice.lines ?? []
  const seen = new Set<string>()
  const plans: InstallmentPlan[] = []

  const add = (plan: InstallmentPlan | null | undefined) => {
    if (!plan) return
    const key = planIdentity(plan)
    if (seen.has(key)) return
    seen.add(key)
    plans.push(plan)
  }

  if (lines.length > 0) {
    for (const line of lines) add(resolveLinePlan(line, invoice))
  } else {
    add(getInstallmentPlan(invoice))
  }

  // Invoice-level plans (return debt, cash remainder) are not on the line.
  for (const plan of invoice.installment_plans ?? []) add(plan)
  const camelPlans = (
    invoice as SalesInvoice & { installmentPlans?: InstallmentPlan[] }
  ).installmentPlans
  for (const plan of camelPlans ?? []) add(plan)

  return plans
}

export function filterContracts(
  invoices: SalesInvoice[],
  statusFilter: ContractStatusFilter,
): SalesInvoice[] {
  if (statusFilter === 'all') {
    return invoices
  }

  if (statusFilter === 'confirmed') {
    return invoices.filter((invoice) => invoice.status === 'confirmed' && invoice.review_status === 'approved')
  }

  return invoices.filter((invoice) => invoice.status !== 'confirmed' || invoice.review_status !== 'approved')
}

export function formatPaymentTerm(term: string): string {
  return term === 'installment' ? 'قسط' : 'كاش'
}

export function formatIntervalType(type?: string | null): string | null {
  if (!type) return null
  if (type === 'monthly') return 'شهري'
  if (type === 'weekly') return 'أسبوعي'
  return type
}

export function normalizeInstallmentStatus(
  status: string,
  dueDate?: string | null,
): 'paid' | 'partial' | 'pending' | 'overdue' | 'cancelled' {
  if (status === 'cancelled') return 'cancelled'
  if (status === 'paid') return 'paid'
  if (status === 'overdue') return 'overdue'
  if (status === 'partial') return 'partial'
  if (dueDate && status !== 'paid') {
    const due = new Date(dueDate)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    if (!Number.isNaN(due.getTime()) && due < today) return 'overdue'
  }
  return 'pending'
}

export type InstallmentStatusLabelItem = Partial<
  Pick<
    InstallmentItem,
    'is_ownership_transferred' | 'ownership_transferred_at' | 'is_suspended' | 'suspended_at' | 'discount_amount' | 'paid_amount' | 'closed_by_discount'
  >
>

export function installmentDiscountAmount(item: Pick<InstallmentItem, 'discount_amount'>): number {
  return Math.max(0, Number(item.discount_amount ?? 0))
}

export function installmentStatusLabel(
  status: string,
  dueDate?: string | null,
  item?: InstallmentStatusLabelItem | null,
): string {
  if (status === 'cancelled') {
    return 'ملغي'
  }
  if (item?.is_ownership_transferred || item?.ownership_transferred_at) {
    return 'تم نقل ملكية'
  }
  if (item?.is_suspended || item?.suspended_at) {
    return 'موقوف'
  }
  const normalized = normalizeInstallmentStatus(status, dueDate)
  if (normalized === 'paid') {
    const discount = Number(item?.discount_amount ?? 0)
    const cashPaid = Number(item?.paid_amount ?? 0)
    if (item?.closed_by_discount || discount > 0.009) {
      return cashPaid <= 0.009 ? 'مسدد بخصم' : 'مغلق بخصم'
    }
    return 'مدفوع'
  }
  if (normalized === 'partial') return 'جزئي'
  if (normalized === 'overdue') return 'متأخر'
  return 'قادم'
}

/** Split current transfer fees from outstanding installments copied from the previous contract. */
export function splitOwnershipTransferInstallmentItems(invoice: SalesInvoice): {
  feeItems: InstallmentItem[]
  transferredBalanceItems: InstallmentItem[]
} {
  const feeItems: InstallmentItem[] = []
  const transferredBalanceItems: InstallmentItem[] = []
  const seen = new Set<string>()
  const plans: InstallmentPlan[] = []

  const addPlan = (plan: InstallmentPlan | null | undefined) => {
    if (!plan) return
    const key = planIdentity(plan)
    if (seen.has(key)) return
    seen.add(key)
    plans.push(plan)
  }

  // Invoice-level plans include transfer_origin=transferred_balance (no line id).
  for (const plan of invoice.installment_plans ?? []) addPlan(plan)
  const camelPlans = (
    invoice as SalesInvoice & { installmentPlans?: InstallmentPlan[] }
  ).installmentPlans
  for (const plan of camelPlans ?? []) addPlan(plan)
  for (const plan of uniqueResolvedPlans(invoice)) addPlan(plan)

  for (const plan of plans) {
    const rows = plan.items ?? []
    if (rows.length === 0) continue
    if (plan.transfer_origin === 'transferred_balance') {
      transferredBalanceItems.push(...rows)
    } else {
      // ownership_transfer_fee, null, or missing → treat as fees (fallback)
      feeItems.push(...rows)
    }
  }

  if (feeItems.length === 0 && transferredBalanceItems.length === 0) {
    feeItems.push(...(invoice.installment_items ?? []))
  }

  return { feeItems, transferredBalanceItems }
}

export function buildContractSummary(invoice: SalesInvoice): ContractSummary {
  const paidAmount = Number(invoice.paid_amount ?? 0)
  const remaining = Number(invoice.balance_due ?? 0)

  // Cash with a partial down payment stores that amount on the same plan as the deferred rows.
  let downPayment = 0
  let installmentCount = 0

  for (const plan of uniqueResolvedPlans(invoice)) {
    downPayment += Number(plan.down_payment ?? 0)
    installmentCount += Number(plan.installment_count ?? 0)
  }

  return {
    downPayment,
    installmentCount,
    paidAmount,
    remaining,
  }
}

function plannedItemsFromPlan(
  plan: InstallmentPlan,
  invoice: SalesInvoice,
  lineTotal: number,
): InstallmentItem[] {
  const count = Number(plan.installment_count ?? 0)
  const firstDue = plan.first_due_date
  if (count < 1 || !firstDue) return []

  const financed = Math.max(0, Math.round((lineTotal - Number(plan.down_payment ?? 0)) * 100) / 100)
  if (financed <= 0) return []

  const fixed = plan.installment_amount != null ? Number(plan.installment_amount) : null
  const baseAmount = fixed ?? Math.floor((financed / count) * 100) / 100
  let remainingCents = Math.round(financed * 100)

  const isClosedContract =
    invoice.contract_status === 'returned' || invoice.contract_status === 'cancelled'

  return Array.from({ length: count }, (_, index) => {
    const amountCents = index === count - 1
      ? remainingCents
      : Math.min(Math.round(baseAmount * 100), remainingCents)
    remainingCents -= amountCents
    const sequence = index + 1
    return {
      id: -((plan.id ?? 1) * 1000 + sequence),
      sales_invoice_id: invoice.id,
      installment_plan_id: plan.id,
      installment_number: sequence,
      sequence,
      due_date: installmentDueDate(firstDue, index, plan.interval_type, plan.interval_days),
      amount: amountCents / 100,
      paid_amount: 0,
      status: isClosedContract ? 'cancelled' : 'pending',
    }
  })
}

function normalizeClosedContractItems(
  invoice: SalesInvoice,
  items: InstallmentItem[],
): InstallmentItem[] {
  const isClosedContract =
    invoice.contract_status === 'returned' || invoice.contract_status === 'cancelled'
  if (!isClosedContract) return items

  const returnDebtPlanId = invoice.return_settlement?.installment_plan_id ?? null

  return items.map((item) => {
    if (item.status === 'paid' || item.status === 'cancelled') return item
    if (returnDebtPlanId != null && item.installment_plan_id === returnDebtPlanId) {
      return item
    }
    return {
      ...item,
      status: 'cancelled' as const,
      suspended_at: null,
      is_suspended: false,
    }
  })
}

export function getInstallmentItems(invoice: SalesInvoice): InstallmentItem[] {
  const aggregated: InstallmentItem[] = []

  for (const plan of uniqueResolvedPlans(invoice)) {
    if (plan.items?.length) {
      aggregated.push(...plan.items)
    }
  }

  if (aggregated.length > 0) {
    return normalizeClosedContractItems(invoice, aggregated)
  }

  const plan = getInstallmentPlan(invoice)
  if (plan?.items?.length) {
    return normalizeClosedContractItems(invoice, plan.items)
  }

  if (invoice.installment_items?.length) {
    return normalizeClosedContractItems(invoice, invoice.installment_items)
  }

  const planned: InstallmentItem[] = []
  for (const resolved of uniqueResolvedPlans(invoice)) {
    const line = (invoice.lines ?? []).find((candidate) => candidate.id === resolved.sales_invoice_line_id)
    const lineTotal = line
      ? Number(line.line_total ?? line.unit_price ?? 0)
      : Number(invoice.total ?? 0)
    planned.push(...plannedItemsFromPlan(resolved, invoice, lineTotal))
  }

  return normalizeClosedContractItems(invoice, planned)
}

export interface LegacyScheduleCredit {
  installmentItemId: number
  installmentNumber: number | null
  amount: number
  paidAt: string | null
}

export interface ContractLedger {
  downPayment: number
  downPaymentConfirmed: number
  downPaymentUnverified: number
  installmentPrincipal: number
  confirmedInstallmentPaid: number
  confirmedRewardPaid: number
  installmentDiscountTotal: number
  confirmedOutstanding: number
  confirmedOverdue: number
  legacyCredit: number
  legacyCredits: LegacyScheduleCredit[]
  unallocated: number
  confirmedPayments: PaymentTransaction[]
}

function isConfirmedPayment(payment: PaymentTransaction): boolean {
  return payment.status !== 'refunded' && payment.status !== 'void' && payment.status !== 'voided'
}

/** Confirmed money comes only from payment transactions. Schedule paid amounts that no transaction covers stay legacy. */
export function reconcileContractLedger(invoice: SalesInvoice): ContractLedger {
  const items = getInstallmentItems(invoice)
  const downPayment = buildContractSummary(invoice).downPayment
  const confirmedPayments = (invoice.payment_transactions ?? []).filter(isConfirmedPayment)

  const appliedByItem = new Map<number, number>()
  const rewardPaidByItem = new Map<number, number>()
  for (const app of invoice.reward_applications ?? []) {
    if (app.reversed_at || app.installment_discount_id != null) continue
    const itemId = app.installment_item_id
    if (itemId != null) {
      rewardPaidByItem.set(itemId, (rewardPaidByItem.get(itemId) ?? 0) + Number(app.amount ?? 0))
    }
  }
  const allocatedReceipts = new Set(confirmedPayments.filter((payment) => !payment.refund_of_id && payment.active_installment_allocations?.length).map((payment) => payment.id))
  let downApplied = 0
  let unallocated = 0

  for (const payment of confirmedPayments) {
    if (payment.payment_source === 'contract_disbursement') continue
    const amount = Number(payment.amount ?? 0)
    if (amount < 0 && !payment.refund_of_id) continue
    if (payment.refund_of_id && allocatedReceipts.has(payment.refund_of_id)) continue
    if (payment.active_installment_allocations?.length) {
      if (!payment.refund_of_id) {
        for (const allocation of payment.active_installment_allocations) {
          const id = allocation.installment_item_id
          appliedByItem.set(id, (appliedByItem.get(id) ?? 0) + Number(allocation.principal))
        }
      }
      continue
    }
    if (payment.installment_item_id != null) {
      const itemId = payment.installment_item_id
      appliedByItem.set(itemId, (appliedByItem.get(itemId) ?? 0) + amount)
      continue
    }
    const room = Math.max(0, downPayment - downApplied)
    const toDown = Math.min(amount, room)
    downApplied += toDown
    unallocated += amount - toDown
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const legacyCredits: LegacyScheduleCredit[] = []
  let confirmedOverdue = 0

  let activeOutstanding = 0
  let totalDiscount = 0
  const isClosedContract =
    invoice.contract_status === 'returned' || invoice.contract_status === 'cancelled'
  const returnDebtPlanId = invoice.return_settlement?.installment_plan_id ?? null

  for (const item of items) {
    const confirmed = appliedByItem.get(item.id) ?? 0
    const rewardPaid = rewardPaidByItem.get(item.id) ?? 0
    const discount = installmentDiscountAmount(item)
    totalDiscount += discount
    const isReturnDebtItem = returnDebtPlanId != null && item.installment_plan_id === returnDebtPlanId
    const isInactive =
      item.status === 'cancelled' ||
      Boolean(item.is_suspended || item.suspended_at) ||
      Boolean(item.is_ownership_transferred || item.ownership_transferred_at) ||
      (isClosedContract && !isReturnDebtItem)
    const legacy = Math.max(0, Number(item.paid_amount ?? 0) - confirmed - rewardPaid)
    if (legacy > 0.009) {
      legacyCredits.push({
        installmentItemId: item.id,
        installmentNumber: item.installment_number ?? item.sequence ?? null,
        amount: legacy,
        paidAt: item.paid_at ?? null,
      })
    }
    const remainder = Math.max(0, Number(item.amount ?? 0) - confirmed - rewardPaid - discount)
    if (!isInactive) {
      activeOutstanding += remainder
      const due = item.due_date ? new Date(item.due_date) : null
      if (due && !Number.isNaN(due.getTime()) && due < today && remainder > 0.009) {
        confirmedOverdue += remainder
      }
    }
  }

  const installmentPrincipal = items.reduce((sum, item) => sum + Number(item.amount ?? 0), 0)
  const confirmedInstallmentPaid = [...appliedByItem.values()].reduce((sum, amount) => sum + amount, 0)
  const confirmedRewardPaid = [...rewardPaidByItem.values()].reduce((sum, amount) => sum + amount, 0)
  const invoiceDiscountTotal = Number(invoice.installment_discount_total ?? 0)
  const installmentDiscountTotal = Math.max(totalDiscount, invoiceDiscountTotal)

  return {
    downPayment,
    downPaymentConfirmed: downApplied,
    downPaymentUnverified: Math.max(0, downPayment - downApplied),
    installmentPrincipal,
    confirmedInstallmentPaid,
    confirmedRewardPaid,
    installmentDiscountTotal,
    confirmedOutstanding: activeOutstanding,
    confirmedOverdue,
    legacyCredit: legacyCredits.reduce((sum, credit) => sum + credit.amount, 0),
    legacyCredits,
    unallocated,
    confirmedPayments,
  }
}

export function legacyCreditForItem(ledger: ContractLedger, itemId: number): number {
  return ledger.legacyCredits.find((credit) => credit.installmentItemId === itemId)?.amount ?? 0
}

export interface PaymentVerificationInput {
  action: 'link' | 'record'
  installmentItemId?: number | null
  downPayment?: boolean
  paymentTransactionId?: number | null
  amount?: number | null
  paymentMethod?: string | null
  paidAt?: string | null
  collectorUserId?: number | null
}

export function assertPaymentVerification(
  invoice: SalesInvoice,
  input: PaymentVerificationInput,
): { amount: number } {
  const ledger = reconcileContractLedger(invoice)
  const forDownPayment = Boolean(input.downPayment) && input.installmentItemId == null
  const legacy = forDownPayment
    ? ledger.downPaymentUnverified
    : legacyCreditForItem(ledger, Number(input.installmentItemId))

  if (!forDownPayment && (input.installmentItemId == null || legacy <= 0.009)) {
    throw new Error('لا يوجد مبلغ غير مؤكد على هذا القسط')
  }
  if (forDownPayment && ledger.downPaymentUnverified <= 0.009) {
    throw new Error('المقدمة مؤكدة بالفعل')
  }

  if (input.action === 'link') {
    if (forDownPayment) {
      throw new Error('السند غير المرتبط محسوب على المقدمة. سجّل سنداً جديداً للمبلغ غير المؤكد.')
    }
    const payment = (invoice.payment_transactions ?? []).find(
      (row) => row.id === input.paymentTransactionId,
    )
    if (!payment || payment.status === 'refunded' || payment.status === 'void') {
      throw new Error('السند غير متاح للربط')
    }
    if (payment.installment_item_id != null) {
      throw new Error('السند مرتبط بقسط بالفعل')
    }
    const amount = Number(payment.amount ?? 0)
    if (amount <= 0.009 || amount > legacy + 0.009) {
      throw new Error('مبلغ السند لا يطابق السجل غير المؤكد')
    }
    return { amount }
  }

  if (!input.paymentMethod?.trim()) throw new Error('طريقة الدفع مطلوبة')
  if (!input.paidAt?.trim()) throw new Error('تاريخ الدفع مطلوب')
  if (!input.collectorUserId) throw new Error('المحصّل مطلوب')
  const amount = Number(input.amount ?? 0)
  if (amount <= 0.009 || amount > legacy + 0.009) {
    throw new Error('المبلغ أكبر من السجل غير المؤكد')
  }
  return { amount }
}

export function ownershipTransferInstallmentSummary(
  invoice: SalesInvoice,
  targetLineIdOrSerial?: number | string | null,
): {
  paidCount: number
  remaining: number
} {
  if (invoice.contract_kind === 'ownership_transfer') {
    const { feeItems, transferredBalanceItems } = splitOwnershipTransferInstallmentItems(invoice)
    const items = [...feeItems, ...transferredBalanceItems].filter(
      (item) => !item.ownership_transferred_at && !item.is_ownership_transferred,
    )
    return {
      paidCount: items.filter((item) => item.status === 'paid' || Number(item.paid_amount) > 0).length,
      remaining: items.length > 0
        ? items.reduce((sum, item) => sum + (item.status === 'paid' ? 0 : installmentRemainingAmount(item)), 0)
        : Number(invoice.balance_due ?? 0),
    }
  }

  const lines = invoice.lines ?? []
  let targetLine = lines.find(
    (l) =>
      (targetLineIdOrSerial && l.id === Number(targetLineIdOrSerial)) ||
      (targetLineIdOrSerial && l.serial_number === String(targetLineIdOrSerial)),
  )

  if (!targetLine && lines.length === 1) {
    targetLine = lines[0]
  }

  if (targetLine) {
    const targetPlan = resolveLinePlan(targetLine, invoice)
    if (targetPlan?.items?.length) {
      const paid = targetPlan.items.filter(
        (item) => Number(item.paid_amount ?? 0) > 0 || item.status === 'paid',
      )
      const remaining = targetPlan.items.reduce(
        (sum, item) => sum + installmentRemainingAmount(item),
        0,
      )
      return { paidCount: paid.length, remaining }
    }

    if (lines.length > 1 && invoice.total) {
      const lineTotal = Number(targetLine.line_total ?? targetLine.unit_price ?? 0)
      const lineShare = lineTotal / Number(invoice.total || 1)
      const lineRemaining = Math.round(Number(invoice.balance_due ?? 0) * lineShare * 100) / 100
      const plan = resolveLinePlan(targetLine, invoice)
      const calculatedRemaining = Math.max(
        0,
        lineRemaining > 0 ? lineRemaining : lineTotal - Number(plan?.down_payment ?? 0),
      )
      return { paidCount: 0, remaining: calculatedRemaining }
    }
  }

  const items = getInstallmentItems(invoice)
  const paid = items.filter(
    (item) => Number(item.paid_amount ?? 0) > 0 || item.status === 'paid',
  )
  let remaining = items.reduce(
    (sum, item) => sum + installmentRemainingAmount(item),
    0,
  )

  if (items.length === 0) {
    remaining = Number(invoice.balance_due ?? 0)
    if (remaining <= 0) {
      const plan = getInstallmentPlan(invoice)
      const lineTotal = Number(invoice.lines?.[0]?.line_total ?? invoice.total ?? 0)
      remaining = Math.max(0, lineTotal - Number(plan?.down_payment ?? 0))
    }
  }

  return { paidCount: paid.length, remaining }
}

export function paymentStatusLabel(status?: string | null): string {
  if (status === 'paid') return 'مدفوع بالكامل'
  if (status === 'partial') return 'مدفوع جزئياً'
  return 'غير مدفوع'
}

export function installmentRemainingAmount(item: InstallmentItem): number {
  if (item.status === 'cancelled') return 0
  return Math.max(0, Number(item.amount) - Number(item.paid_amount ?? 0) - installmentDiscountAmount(item))
}

export function formatContractMoney(value: number): string {
  return `${formatNumber(value)} ج.م`
}

export function buildContractSummaryLine(invoice: SalesInvoice): string {
  const contractAmount = Math.max(
    0,
    Number(invoice.total ?? 0) - Number(invoice.transportation_fee ?? 0),
  )
  const actualMethodLabel =
    invoice.payment_term === 'installment'
      ? formatPaymentTerm(invoice.payment_term)
      : collectionPaymentMethodLabel(resolveCollectionPaymentMethod(invoice), 'كاش')
  const parts = [
    formatInvoiceDate(invoice.invoice_date),
    formatContractMoney(contractAmount),
    actualMethodLabel,
  ]

  if (invoice.payment_term === 'installment') {
    const interval = formatIntervalType(getInstallmentPlan(invoice)?.interval_type)
    if (interval) {
      parts.push(interval)
    }
  }

  if (invoice.payment_status) {
    parts.push(paymentStatusLabel(invoice.payment_status))
  }

  return parts.join(' · ')
}

export function invoiceStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    confirmed: 'مؤكدة',
    pending_review: 'بانتظار المراجعة',
    rejected: 'مرفوضة',
  }
  return labels[status] ?? status
}

export function getInstallmentNumber(item: InstallmentItem): number {
  return (
    item.installment_number ??
    (item as InstallmentItem & { sequence?: number }).sequence ??
    0
  )
}
