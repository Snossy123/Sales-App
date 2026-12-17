export type OwnershipTransferFeeKey =
  | 'ownership'
  | 'subscription'
  | 'uninstall'
  | 'installation'

export type OwnershipTransferFeePaymentTerm = 'cash' | 'installment'
export type OwnershipTransferFeeIntervalType = 'monthly' | 'weekly'

export interface OwnershipTransferFeeAmounts {
  ownership: number
  subscription?: number
  uninstall?: number
  installation?: number
}

export interface OwnershipTransferInstallmentPlan {
  down_payment: number
  installment_count: number
  installment_amount: number
  interval_type: OwnershipTransferFeeIntervalType
  interval_days: number
  first_due_date: string
}

export interface AllocatedOwnershipTransferFeeLine {
  key: OwnershipTransferFeeKey
  amount: number
  paymentTerm: OwnershipTransferFeePaymentTerm
  downPayment?: number
  /** @deprecated Per-line plans removed; use sharedInstallmentPlan on the allocation result. */
  installmentPlan?: OwnershipTransferInstallmentPlan
}

export interface AllocateOwnershipTransferFeePlansInput {
  fees: OwnershipTransferFeeAmounts
  includeDisassemblyAndAssembly: boolean
  paymentTerm: OwnershipTransferFeePaymentTerm
  downPayment: number
  installmentCount: number
  intervalType: OwnershipTransferFeeIntervalType
  firstDueDate: string
}

export interface TransferredInstallmentSchedule {
  count: number
  intervalType: OwnershipTransferFeeIntervalType
  intervalDays?: number
}

export interface TransferScheduleSource {
  installment_plans?: TransferSchedulePlan[] | null
  installment_plan?: TransferSchedulePlan | null
  lines?: Array<{ installment_plan?: TransferSchedulePlan | null }> | null
}

interface TransferSchedulePlan {
  id?: number
  interval_type?: OwnershipTransferFeeIntervalType | null
  interval_days?: number | null
  items?: TransferScheduleItem[] | null
}

interface TransferScheduleItem {
  due_date?: string | null
  amount?: number | string | null
  paid_amount?: number | string | null
  status?: string | null
  ownership_transferred_at?: string | null
  is_ownership_transferred?: boolean | null
}

export interface OwnershipTransferFeeAllocation {
  lines: AllocatedOwnershipTransferFeeLine[]
  /** One schedule on sum(fees) − down payment; null when cash or fully covered by down. */
  sharedInstallmentPlan: OwnershipTransferInstallmentPlan | null
  feesTotal: number
}

function parseIsoDate(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim())
  if (!match) return null
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
}

function formatIsoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function addDays(iso: string, days: number): string {
  const parts = parseIsoDate(iso)
  if (!parts) return iso.slice(0, 10)
  const utc = new Date(Date.UTC(parts.y, parts.m - 1, parts.d + days))
  return formatIsoDate(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate())
}

function addMonthsNoOverflow(iso: string, months: number): string {
  const parts = parseIsoDate(iso)
  if (!parts) return iso.slice(0, 10)
  const monthIndex = parts.m - 1 + months
  const year = parts.y + Math.floor(monthIndex / 12)
  const month = ((monthIndex % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return formatIsoDate(year, month + 1, Math.min(parts.d, lastDay))
}

function dueDateFrom(
  firstDue: string,
  index: number,
  intervalType: OwnershipTransferFeeIntervalType,
  intervalDays: number,
): string {
  if (intervalType === 'weekly') {
    return addDays(firstDue, Math.max(1, intervalDays) * index)
  }
  return addMonthsNoOverflow(firstDue, index)
}

function nextInterval(
  from: string,
  intervalType: OwnershipTransferFeeIntervalType,
  intervalDays: number,
): string {
  return dueDateFrom(from, 1, intervalType, intervalDays)
}

function isOpenInstallment(item: TransferScheduleItem): boolean {
  if (item.ownership_transferred_at || item.is_ownership_transferred) return false
  if ((item.status ?? '').toLowerCase() === 'paid') return false
  return Number(item.amount ?? 0) - Number(item.paid_amount ?? 0) > 0.009
}

function collectSchedulePlans(source: TransferScheduleSource): TransferSchedulePlan[] {
  const plans: TransferSchedulePlan[] = []
  const seen = new Set<number>()
  const push = (plan?: TransferSchedulePlan | null) => {
    if (!plan) return
    if (plan.id != null) {
      if (seen.has(plan.id)) return
      seen.add(plan.id)
    }
    plans.push(plan)
  }
  for (const plan of source.installment_plans ?? []) push(plan)
  push(source.installment_plan)
  for (const line of source.lines ?? []) push(line.installment_plan)
  return plans
}

/** Unpaid source schedules, oldest first, used to preview the fee start date. */
export function transferredSchedulesFromSource(
  source: TransferScheduleSource | null | undefined,
): TransferredInstallmentSchedule[] {
  if (!source) return []
  return collectSchedulePlans(source)
    .map((plan) => {
      const open = (plan.items ?? []).filter(isOpenInstallment)
      return { plan, open }
    })
    .filter((row) => row.open.length > 0)
    .sort((a, b) => {
      const aDue = [...a.open].sort((x, y) => String(x.due_date).localeCompare(String(y.due_date)))[0]
        ?.due_date
      const bDue = [...b.open].sort((x, y) => String(x.due_date).localeCompare(String(y.due_date)))[0]
        ?.due_date
      return String(aDue ?? '').localeCompare(String(bDue ?? ''))
    })
    .map((row) => ({
      count: row.open.length,
      intervalType: row.plan.interval_type === 'weekly' ? 'weekly' : 'monthly',
      intervalDays: row.plan.interval_days ?? undefined,
    }))
}

/**
 * First fee due date after the transferred schedules that start on `anchorDate`.
 * Returns null when there is no remaining old installment to wait for.
 */
export function feeFirstDueAfterTransferredSchedules(input: {
  schedules: TransferredInstallmentSchedule[]
  anchorDate: string
  feeIntervalType: OwnershipTransferFeeIntervalType
  feeIntervalDays?: number
}): string | null {
  const anchor = input.anchorDate.trim().slice(0, 10)
  if (!parseIsoDate(anchor)) return null

  let cursor = anchor
  let started = false
  for (const schedule of input.schedules) {
    if (schedule.count < 1) continue
    const intervalType = schedule.intervalType === 'weekly' ? 'weekly' : 'monthly'
    const intervalDays = schedule.intervalDays ?? (intervalType === 'weekly' ? 7 : 30)
    if (started) {
      cursor = nextInterval(cursor, intervalType, intervalDays)
    }
    started = true
    cursor = dueDateFrom(cursor, schedule.count - 1, intervalType, intervalDays)
  }
  if (!started) return null

  const feeInterval = input.feeIntervalType === 'weekly' ? 'weekly' : 'monthly'
  const feeDays = input.feeIntervalDays ?? (feeInterval === 'weekly' ? 7 : 30)
  return nextInterval(cursor, feeInterval, feeDays)
}

export function formatTransferDueDate(iso: string): string {
  const parts = parseIsoDate(iso)
  if (!parts) return iso
  return `${String(parts.d).padStart(2, '0')}/${String(parts.m).padStart(2, '0')}/${parts.y}`
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function positiveAmount(value: number | undefined): number {
  const n = Number(value) || 0
  return n > 0 ? n : 0
}

function buildFeeEntries(
  fees: OwnershipTransferFeeAmounts,
  includeDisassemblyAndAssembly: boolean,
): Array<{ key: OwnershipTransferFeeKey; amount: number }> {
  const entries: Array<{ key: OwnershipTransferFeeKey; amount: number }> = []
  const ownership = positiveAmount(fees.ownership)
  if (ownership > 0) {
    entries.push({ key: 'ownership', amount: ownership })
  }
  const subscription = positiveAmount(fees.subscription)
  if (subscription > 0) {
    entries.push({ key: 'subscription', amount: subscription })
  }
  if (includeDisassemblyAndAssembly) {
    const uninstall = positiveAmount(fees.uninstall)
    if (uninstall > 0) {
      entries.push({ key: 'uninstall', amount: uninstall })
    }
    const installation = positiveAmount(fees.installation)
    if (installation > 0) {
      entries.push({ key: 'installation', amount: installation })
    }
  }
  return entries
}

function cashLine(
  key: OwnershipTransferFeeKey,
  amount: number,
): AllocatedOwnershipTransferFeeLine {
  return { key, amount, paymentTerm: 'cash' }
}

function sharedPlan(input: {
  feesTotal: number
  downPayment: number
  installmentCount: number
  intervalType: OwnershipTransferFeeIntervalType
  firstDueDate: string
}): OwnershipTransferInstallmentPlan | null {
  const count = Math.max(1, input.installmentCount || 1)
  const down = round2(Math.min(input.feesTotal, Math.max(0, input.downPayment)))
  const financed = round2(Math.max(0, input.feesTotal - down))
  if (financed < 0.01) {
    return null
  }
  return {
    down_payment: down,
    installment_count: count,
    installment_amount: round2(financed / count),
    interval_type: input.intervalType,
    interval_days: input.intervalType === 'weekly' ? 7 : 30,
    first_due_date: input.firstDueDate,
  }
}

/**
 * Build per-service fee invoice lines plus one shared installment schedule on
 * the total of those fees (not one plan per service line).
 */
export function allocateOwnershipTransferFeePlans(
  input: AllocateOwnershipTransferFeePlansInput,
): OwnershipTransferFeeAllocation {
  const entries = buildFeeEntries(
    input.fees,
    input.includeDisassemblyAndAssembly,
  )
  const feesTotal = round2(entries.reduce((sum, entry) => sum + entry.amount, 0))

  if (entries.length === 0) {
    return { lines: [], sharedInstallmentPlan: null, feesTotal: 0 }
  }

  if (input.paymentTerm !== 'installment') {
    return {
      lines: entries.map((entry) => cashLine(entry.key, entry.amount)),
      sharedInstallmentPlan: null,
      feesTotal,
    }
  }

  const plan = sharedPlan({
    feesTotal,
    downPayment: input.downPayment,
    installmentCount: input.installmentCount,
    intervalType: input.intervalType,
    firstDueDate: input.firstDueDate,
  })

  if (!plan) {
    return {
      lines: entries.map((entry) => cashLine(entry.key, entry.amount)),
      sharedInstallmentPlan: null,
      feesTotal,
    }
  }

  return {
    lines: entries.map((entry) => ({
      key: entry.key,
      amount: entry.amount,
      paymentTerm: 'installment' as const,
    })),
    sharedInstallmentPlan: plan,
    feesTotal,
  }
}
