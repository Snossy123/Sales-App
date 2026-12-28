import type {
  Customer,
  InstallmentItem,
  InstallmentPlan,
  PaymentTransaction,
  SalesInvoice,
  SalesInvoiceLine,
} from '../api/types'
import { formatCairoDateTime12h } from './format'
import {
  cashRemainder,
  cashScheduleOptions,
  cashSchedulePaymentCount,
  isDeferredCashSchedule,
  linePaidNow,
  type CashSchedule,
} from './cashSchedule'
import { installmentDueDate } from './installmentSchedule'
import { distributorLabel, isServiceDetailLine } from './sales'

export const vehicleTypeLabels: Record<string, string> = {
  car: 'سيارة',
  tuk_tuk: 'توك توك',
  motorcycle: 'دراجة',
  other: 'أخرى',
}

export const renewalTypeLabels: Record<string, string> = {
  annual: 'اشتراك سنوي',
  permanent: 'اشتراك مدى الحياة',
}

export const intervalTypeLabels: Record<string, string> = {
  monthly: 'شهري',
  weekly: 'أسبوعي',
}

const CONTRACT_NUM_LOCALE = 'en-GB'

export function fmtContractMoney(value: string | number | null | undefined, suffix = true): string {
  if (value == null || value === '') return '—'
  const num = Number(value).toLocaleString(CONTRACT_NUM_LOCALE)
  return suffix ? `${num} ج` : num
}

export function fmtContractDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) {
    // Keep Latin digits if the raw string already has them; strip Arabic-Indic if present.
    return String(value).replace(/[٠-٩]/g, (digit) =>
      String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)),
    )
  }
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}/${mm}/${dd}`
}

const AR_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

export function fmtContractDateWithWeekday(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return fmtContractDate(value)
  const dayName = AR_WEEKDAYS[d.getDay()] ?? ''
  const dateStr = fmtContractDate(value)
  return dayName ? `${dayName} ${dateStr}` : dateStr
}

export function fmtContractDateTime(value: string | null | undefined): string {
  return formatCairoDateTime12h(value)
}

export function fmtInvoiceContractDateTime(
  invoice: Pick<SalesInvoice, 'confirmed_at' | 'invoice_date'>,
): string {
  return fmtContractDateTime(invoice.confirmed_at ?? invoice.invoice_date)
}

export function contractSortTimestamp(
  invoice: Pick<SalesInvoice, 'confirmed_at' | 'invoice_date' | 'id'>,
): number {
  const value = invoice.confirmed_at ?? invoice.invoice_date
  if (!value) return invoice.id ?? 0
  const time = new Date(value).getTime()
  return Number.isNaN(time) ? invoice.id ?? 0 : time
}

export function displayValue(value: string | number | null | undefined): string {
  if (value == null || value === '') return '—'
  return String(value)
}

export function resolveInvoiceLine(invoice: SalesInvoice, lineId?: number): SalesInvoiceLine | undefined {
  const lines = invoice.lines ?? []
  if (!lines.length) return undefined
  if (lineId) {
    return lines.find((line) => line.id === lineId) ?? lines[0]
  }
  return lines[0]
}

export function resolveLinePaymentTerm(
  line: SalesInvoiceLine | undefined,
  invoice: SalesInvoice,
): 'cash' | 'installment' {
  const term = line?.payment_term ?? invoice.payment_term
  return term === 'cash' ? 'cash' : 'installment'
}

/** Cash contract layout only for immediate cash; deferred cash uses installment layout. */
export function usesCashContractTemplate(
  line: SalesInvoiceLine | undefined,
  invoice: SalesInvoice,
): boolean {
  if (resolveLinePaymentTerm(line, invoice) !== 'cash') return false
  return !isDeferredCashSchedule(line?.cash_schedule)
}

export function resolveSerial(line?: SalesInvoiceLine, customer?: Customer | null): string {
  return (
    line?.serial_number?.trim() ||
    line?.product_unit?.serial_number?.trim() ||
    line?.product_unit?.imei?.trim() ||
    customer?.device_serial?.trim() ||
    ''
  )
}

export function resolveImei(line?: SalesInvoiceLine): string {
  return line?.product_unit?.imei ?? ''
}

export function resolveProductModelName(line?: SalesInvoiceLine): string {
  const model = line?.product_unit?.product_model
  if (model?.name_ar || model?.name) {
    return model.name_ar ?? model.name ?? ''
  }
  return line?.product_name_ar ?? ''
}

export function resolveSim(line?: SalesInvoiceLine, customer?: Customer | null): string {
  return (
    line?.sim_number?.trim() ||
    line?.product_unit?.sim_number?.trim() ||
    customer?.sim_number?.trim() ||
    ''
  )
}

export function resolveVehicle(line?: SalesInvoiceLine, invoice?: SalesInvoice): string {
  const typeKey = line?.vehicle_type || invoice?.vehicle_type || ''
  const type = typeKey ? (vehicleTypeLabels[typeKey] ?? typeKey) : ''

  let detail = ''
  if (typeKey === 'other') {
    const info = (line?.vehicle_info ?? invoice?.vehicle_info ?? '').trim()
    detail = info && info.toLowerCase() !== 'other' ? info : ''
  } else if (typeKey === 'tuk_tuk') {
    const chassis = (line?.chassis_number ?? invoice?.chassis_number ?? '').trim()
    const engine = (line?.engine_number ?? invoice?.engine_number ?? '').trim()
    if (chassis && engine) detail = `${chassis} — ${engine}`
    else detail = chassis || engine
  } else if (line || invoice) {
    const letters = (line?.vehicle_plate_letters ?? invoice?.vehicle_plate_letters ?? '').trim()
    const numbers = (line?.vehicle_plate_numbers ?? invoice?.vehicle_plate_numbers ?? '').trim()
    const plate = `${letters} ${numbers}`.trim()
    detail = plate
  }

  if (!detail) {
    const fallback = (invoice?.vehicle_info ?? line?.vehicle_info ?? '').trim()
    if (fallback && fallback.toLowerCase() !== 'other' && fallback !== type) {
      detail = vehicleTypeLabels[fallback] ?? fallback
    }
  }

  if (type && detail) return `${type} — ${detail}`
  return type || detail || ''
}

export function resolveUsername(line?: SalesInvoiceLine, customer?: Customer | null): string {
  return line?.username?.trim() || customer?.username?.trim() || ''
}

export function displayPersonName(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  return parts.slice(0, 2).join(' ')
}

export function resolveTechnician(line?: SalesInvoiceLine, invoice?: SalesInvoice): string {
  return displayPersonName(
    line?.technician?.name ?? invoice?.technician?.name ?? invoice?.technician_name ?? '',
  )
}

type InstallmentPlanCarrier = {
  installment_plan?: InstallmentPlan | null
  installmentPlan?: InstallmentPlan | null
  installment_plans?: InstallmentPlan[]
  installmentPlans?: InstallmentPlan[]
}

export function resolveLinePlan(
  line?: SalesInvoiceLine,
  invoice?: SalesInvoice | null,
): InstallmentPlan | null | undefined {
  if (!line && !invoice) return undefined

  const linePlan =
    line?.installment_plan ??
    (line as SalesInvoiceLine & { installmentPlan?: InstallmentPlan | null })?.installmentPlan
  if (linePlan) return linePlan

  const carrier = invoice as (SalesInvoice & InstallmentPlanCarrier) | null | undefined
  const plans = carrier?.installment_plans ?? carrier?.installmentPlans ?? []

  if (line?.id && plans.length > 0) {
    const planForLine = plans.find((plan) => plan.sales_invoice_line_id === line.id)
    if (planForLine) return planForLine
  }

  const invoicePlan = carrier?.installment_plan ?? carrier?.installmentPlan
  if (invoicePlan && (!invoicePlan.sales_invoice_line_id || !line?.id)) {
    return invoicePlan
  }

  if (plans.length === 1) return plans[0]

  return invoicePlan ?? undefined
}

/** Contract-scope installment plan: one schedule for every line, shown in the header. */
export function planIsSharedAcrossLines(
  plan: InstallmentPlan | null | undefined,
  invoice?: SalesInvoice | null,
): boolean {
  if (!plan || plan.sales_invoice_line_id != null) return false
  return (invoice?.lines?.length ?? 0) > 1
}

export function resolveRenewalLabel(
  line?: SalesInvoiceLine,
  invoice?: SalesInvoice,
): string {
  const renewalType = line?.renewal_type ?? invoice?.renewal_type
  const renewalDate = line?.subscription_renewal_date ?? invoice?.subscription_renewal_date
  if (renewalType === 'permanent') return renewalTypeLabels.permanent
  if (renewalDate) return fmtContractDate(renewalDate)
  if (renewalType) return renewalTypeLabels[renewalType] ?? renewalType
  return '—'
}

export function resolveIntervalLabel(plan?: InstallmentPlan | null): string {
  if (!plan) return '—'
  if (plan.interval_type && intervalTypeLabels[plan.interval_type]) {
    return intervalTypeLabels[plan.interval_type]
  }
  if (plan.interval_days) return `كل ${plan.interval_days} يوم`
  return '—'
}

export interface LineFinancialSummary {
  installationShare: number
  paid: number
  balance: number
}

export function lineFinancialSummary(
  line: SalesInvoiceLine,
  invoice: SalesInvoice,
): LineFinancialSummary {
  const plan = resolveLinePlan(line, invoice)
  const lineCount = Math.max(1, invoice.lines?.length ?? 1)
  const installationShare = Number(invoice.installation_fee ?? 0) / lineCount
  const lineTotal = Number(line.line_total ?? 0)
  const isInvoiceLevelPlan = Boolean(plan) && plan?.sales_invoice_line_id == null

  if (isInvoiceLevelPlan) {
    return {
      installationShare,
      paid: Number(invoice.paid_amount ?? 0),
      balance: Number(
        invoice.balance_due ??
          Math.max(0, Number(invoice.total ?? 0) - Number(invoice.paid_amount ?? 0)),
      ),
    }
  }

  if (usesCashContractTemplate(line, invoice)) {
    return {
      installationShare,
      paid: lineTotal + installationShare,
      balance: 0,
    }
  }

  const downPayment = Number(plan?.down_payment ?? 0)
  const items = plan?.items ?? []
  if (items.length > 0) {
    const installmentsPaid = items.reduce(
      (sum, item) => sum + Number(item.paid_amount ?? 0),
      0,
    )
    const remaining = items.reduce(
      (sum, item) =>
        sum + Math.max(0, Number(item.amount) - Number(item.paid_amount ?? 0)),
      0,
    )
    return {
      installationShare,
      paid: downPayment + installmentsPaid,
      balance: remaining,
    }
  }

  return {
    installationShare,
    paid: downPayment,
    balance: Math.max(0, lineTotal - downPayment),
  }
}

export function installmentTableColumnCount(count: number): 1 | 2 | 3 {
  if (count <= 12) return 1
  if (count <= 24) return 2
  return 3
}

export interface InstallmentTableCell {
  amount: string
  due: string
  paid: string
}

const emptyInstallmentCell = (): InstallmentTableCell => ({
  amount: '',
  due: '',
  paid: '',
})

/** Day/month/year without leading zeros, matching the printed installment contract. */
function fmtInstallmentDMY(value: string | Date | null | undefined): string {
  if (value == null || value === '') return ''
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    return `${value.getDate()}/${value.getMonth() + 1}/${value.getFullYear()}`
  }
  const match = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) {
    return `${Number(match[3])}/${Number(match[2])}/${Number(match[1])}`
  }
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
}

function computeInstallmentDueDate(
  plan: InstallmentPlan | null | undefined,
  indexZeroBased: number,
  fallbackStart?: string | null,
): string {
  const start = plan?.first_due_date || fallbackStart
  if (!start) return ''
  const iso = installmentDueDate(
    start,
    indexZeroBased,
    plan?.interval_type,
    plan?.interval_days,
  )
  return fmtInstallmentDMY(iso)
}

export function buildInstallmentRows(
  line?: SalesInvoiceLine,
  invoice?: SalesInvoice,
): InstallmentTableCell[] {
  const plan = resolveLinePlan(line, invoice)
  const items: InstallmentItem[] = plan?.items ?? []
  const maxItemNum = items.reduce(
    (max, item) => Math.max(max, item.installment_number ?? item.sequence ?? 0),
    0,
  )
  const count = Math.max(plan?.installment_count ?? 0, items.length, maxItemNum)
  const rows: InstallmentTableCell[] = Array.from({ length: count }, emptyInstallmentCell)

  items.forEach((item) => {
    const num = item.installment_number ?? item.sequence
    if (num != null && num >= 1 && num <= count) {
      rows[num - 1] = formatInstallmentCell(item, invoice, plan, num - 1)
    }
  })

  if (plan && items.length === 0 && plan.installment_count > 0) {
    const quantity = Math.max(1, Number(line?.quantity ?? 1))
    const unit = Number(line?.unit_price ?? 0)
    const explicitTotal = Number(line?.line_total ?? 0)
    const lineTotal =
      explicitTotal > 0
        ? explicitTotal
        : unit > 0
          ? unit * quantity
          : Number(invoice?.subtotal ?? invoice?.total ?? 0)
    const financed = lineTotal - Number(plan.down_payment ?? 0)
    const fixed = plan.installment_amount != null ? Number(plan.installment_amount) : null
    const perInstallment =
      fixed ?? Math.floor((financed / plan.installment_count) * 100) / 100
    let remainingCents = Math.round(financed * 100)
    for (let i = 0; i < Math.min(plan.installment_count, count); i++) {
      const amountCents = i === plan.installment_count - 1
        ? remainingCents
        : Math.min(Math.round(perInstallment * 100), remainingCents)
      remainingCents -= amountCents
      rows[i] = {
        amount: fmtContractMoney(amountCents / 100),
        due: computeInstallmentDueDate(plan, i, invoice?.invoice_date),
        paid: '',
      }
    }
  }

  return rows
}

export function resolveInstallmentPaidAt(
  item: InstallmentItem,
  invoice?: SalesInvoice,
): string | null {
  if (item.paid_at) return item.paid_at

  const payments = invoice?.payment_transactions ?? []
  const related = payments
    .filter(
      (payment: PaymentTransaction) =>
        payment.installment_item_id === item.id &&
        payment.status !== 'refunded' &&
        payment.status !== 'void',
    )
    .map((payment) => payment.paid_at)
    .filter(Boolean) as string[]

  if (related.length === 0) return null
  return related.sort((a, b) => b.localeCompare(a))[0]
}

function formatInstallmentCell(
  item: InstallmentItem,
  invoice?: SalesInvoice,
  plan?: InstallmentPlan | null,
  indexZeroBased?: number,
): InstallmentTableCell {
  const paid = Number(item.paid_amount ?? 0)
  const amount = Number(item.amount)
  const amountStr =
    paid > 0 && paid < amount
      ? `${paid.toLocaleString(CONTRACT_NUM_LOCALE)}/${amount.toLocaleString(CONTRACT_NUM_LOCALE)} ج`
      : `${amount.toLocaleString(CONTRACT_NUM_LOCALE)} ج`

  let dueStr = item.due_date ? fmtInstallmentDMY(item.due_date) : ''
  if (!dueStr) {
    const idx =
      indexZeroBased ??
      Math.max(0, (item.installment_number ?? item.sequence ?? 1) - 1)
    dueStr = computeInstallmentDueDate(plan, idx, invoice?.invoice_date)
  }

  let paidStr = ''
  if (paid >= amount) {
    const paidAt = resolveInstallmentPaidAt(item, invoice)
    if (paidAt) paidStr = fmtInstallmentDMY(paidAt)
  }

  return {
    amount: amountStr,
    due: dueStr && dueStr !== '—' ? dueStr : '',
    paid: paidStr,
  }
}

export function branchLabel(invoice: SalesInvoice): string {
  return invoice.branch?.name_ar ?? invoice.branch?.name ?? '—'
}

export function contractSourceLabel(invoice: SalesInvoice): string {
  if (invoice.sales_user_id || invoice.sales_user) {
    const name = invoice.sales_user?.name
    return name ? `موظف ${name}` : 'موظف —'
  }
  if (invoice.distributor_id || invoice.distributor) {
    const name = distributorLabel(invoice.distributor)
    if (name === '—') return '—'
    return name.startsWith('موزع') ? name : `موزع ${name}`
  }
  const branch = branchLabel(invoice)
  return branch !== '—' ? `فرع ${branch}` : '—'
}

export interface PerDeviceFee {
  gross: number
  discount: number
  net: number
}

export interface InvoiceContractSummary {
  lineCount: number
  deviceQuantity: number
  serviceLineCount: number
  feeGross: number
  feeDiscount: number
  feeNet: number
  transportationFee: number
  devicesGross: number
  devicesDiscount: number
  devicesSubtotal: number
  servicesGross: number
  servicesDiscount: number
  servicesSubtotal: number
  grandGross: number
  grandDiscount: number
  /** Cash obligation including transportation */
  total: number
  /** Contract value excluding transportation (stats / إجمالي التعاقد) */
  contractAmount: number
  perDeviceFee: PerDeviceFee | null
}

function lineQuantity(line: SalesInvoiceLine): number {
  const quantity = Number(line.quantity ?? 1)
  return quantity > 0 ? quantity : 1
}

export interface LineDiscountSummary {
  gross: number
  discountAmount: number
  discountPercent: number
  net: number
}

export function resolveLineDiscountSummary(
  line: SalesInvoiceLine | undefined,
  invoice: SalesInvoice,
): LineDiscountSummary {
  if (line) {
    const gross = Number(line.unit_price ?? 0) * lineQuantity(line)
    const discountAmount = Number(line.discount ?? 0)
    const net =
      line.line_total != null && line.line_total !== ''
        ? Number(line.line_total)
        : Math.max(0, gross - discountAmount)
    const discountPercent =
      gross > 0 && discountAmount > 0
        ? Math.round((discountAmount / gross) * 10000) / 100
        : 0
    return { gross, discountAmount, discountPercent, net }
  }
  const discountAmount = Number(invoice.discount_amount ?? 0)
  const net = Number(invoice.total ?? 0)
  const gross = net + discountAmount
  const discountPercent =
    gross > 0 && discountAmount > 0
      ? Math.round((discountAmount / gross) * 10000) / 100
      : 0
  return { gross, discountAmount, discountPercent, net }
}

export function resolveLineDiscountPercent(
  line: SalesInvoiceLine | undefined,
  invoice: SalesInvoice,
): number {
  return resolveLineDiscountSummary(line, invoice).discountPercent
}

function lineExtendedTotal(line: SalesInvoiceLine): number {
  const explicit = Number(line.line_total ?? 0)
  if (explicit > 0) return explicit
  const gross = Number(line.unit_price ?? 0) * lineQuantity(line)
  return Math.max(0, gross - Number(line.discount ?? 0))
}

function sumLineField(
  lines: SalesInvoiceLine[],
  field: 'unit_price' | 'discount' | 'line_total',
): number {
  return lines.reduce((sum, line) => {
    if (field === 'unit_price') return sum + Number(line.unit_price ?? 0) * lineQuantity(line)
    if (field === 'discount') return sum + Number(line.discount ?? 0)
    return sum + lineExtendedTotal(line)
  }, 0)
}

export function resolveVehicleDistinctiveDetail(
  line: SalesInvoiceLine,
  invoice?: SalesInvoice,
): string {
  const typeKey = line.vehicle_type || invoice?.vehicle_type || ''
  if (typeKey === 'tuk_tuk') {
    const chassis = (line.chassis_number ?? invoice?.chassis_number)?.trim()
    const engine = (line.engine_number ?? invoice?.engine_number)?.trim()
    if (chassis && engine) return `${chassis} / ${engine}`
    return chassis || engine || displayValue(line.vehicle_info ?? invoice?.vehicle_info)
  }
  const letters = (line.vehicle_plate_letters ?? invoice?.vehicle_plate_letters)?.trim() ?? ''
  const numbers = (line.vehicle_plate_numbers ?? invoice?.vehicle_plate_numbers)?.trim() ?? ''
  const plate = `${letters} ${numbers}`.trim()
  if (plate) return plate
  return displayValue(line.vehicle_info ?? invoice?.vehicle_info)
}

export function invoiceContractSummary(invoice: SalesInvoice): InvoiceContractSummary {
  const allLines = invoice.lines ?? []
  const deviceLines = allLines.filter((line) => !isServiceDetailLine(line, invoice))
  const serviceLines = allLines.filter((line) => isServiceDetailLine(line, invoice))
  const lineCount = deviceLines.length
  const deviceQuantity = deviceLines.reduce((sum, line) => sum + lineQuantity(line), 0)
  const serviceLineCount = serviceLines.length
  const feeDiscount = Number(invoice.discount_amount ?? 0)
  const feeNet = Number(invoice.installation_fee ?? 0)
  const feeGross = feeNet + feeDiscount
  const transportationFee = Number(invoice.transportation_fee ?? 0)
  const perDeviceFee =
    lineCount > 0
      ? {
          gross: feeGross / lineCount,
          discount: feeDiscount / lineCount,
          net: feeNet / lineCount,
        }
      : null

  const devicesGross = sumLineField(deviceLines, 'unit_price')
  const devicesDiscount = sumLineField(deviceLines, 'discount')
  const devicesSubtotal = sumLineField(deviceLines, 'line_total')
  const servicesGross = sumLineField(serviceLines, 'unit_price')
  const servicesDiscount = sumLineField(serviceLines, 'discount')
  const servicesSubtotal = sumLineField(serviceLines, 'line_total')
  const grandGross = feeGross + devicesGross + servicesGross
  const grandDiscount = feeDiscount + devicesDiscount + servicesDiscount
  const total = Number(invoice.total ?? 0)
  const contractAmount = Math.max(0, Math.round((total - transportationFee) * 100) / 100)

  return {
    lineCount,
    deviceQuantity,
    serviceLineCount,
    feeGross,
    feeDiscount,
    feeNet,
    transportationFee,
    devicesGross,
    devicesDiscount,
    devicesSubtotal,
    servicesGross,
    servicesDiscount,
    servicesSubtotal,
    grandGross,
    grandDiscount,
    total,
    contractAmount,
    perDeviceFee,
  }
}

export function resolvePlateLabel(line?: SalesInvoiceLine): string {
  const letters = line?.vehicle_plate_letters?.trim() ?? ''
  const numbers = line?.vehicle_plate_numbers?.trim() ?? ''
  const combined = `${letters} ${numbers}`.trim()
  return combined || '—'
}

export function cashScheduleLabel(schedule?: string | null): string {
  const match = cashScheduleOptions.find((option) => option.value === schedule)
  return match?.label ?? 'فوري'
}

export interface CashDuePayment {
  amount: number
  dueDate: string
}

export interface LinePaymentDisplay {
  isCash: boolean
  scheduleLabel: string | null
  downPayment: number
  showDownPayment: boolean
  remainder: number
  paymentsLabel: string | null
  payments: CashDuePayment[]
}

function schedulePaymentsLabel(plan: InstallmentPlan | null | undefined): string | null {
  if (!plan) return null

  const custom = plan.custom_schedule
  const rows =
    custom && custom.length > 0
      ? custom
      : (plan.items ?? []).map((item) => ({
          amount: item.amount,
          due_date: item.due_date,
        }))

  if (rows.length > 0) {
    return rows
      .map((row) => `${fmtContractMoney(row.amount)} في ${fmtContractDate(row.due_date)}`)
      .join(' · ')
  }

  const count = plan.installment_count ?? 0
  if (count > 0 && plan.first_due_date) {
    const countLabel = count === 1 ? 'دفعة واحدة' : count === 2 ? 'دفعتان' : `${count} دفعات`
    return `${countLabel}، أول استحقاق ${fmtContractDate(plan.first_due_date)}`
  }

  return null
}

/** Cash shows its schedule (فوري / شهر / شهرين / …). المقدم appears only when money was paid up front. */
export function linePaymentDisplay(
  line: SalesInvoiceLine | undefined,
  invoice: SalesInvoice,
): LinePaymentDisplay {
  const term = resolveLinePaymentTerm(line, invoice)
  const plan = resolveLinePlan(line, invoice)
  const downPayment = Number(plan?.down_payment ?? 0)
  const lineTotal = Number(line?.line_total ?? 0)

  if (term !== 'cash') {
    return {
      isCash: false,
      scheduleLabel: null,
      downPayment,
      showDownPayment: true,
      remainder: Math.max(0, lineTotal - Math.min(lineTotal, Math.max(0, downPayment))),
      paymentsLabel: null,
      payments: [],
    }
  }

  const schedule = (line?.cash_schedule ?? 'immediate') as CashSchedule
  const paidNow = linePaidNow('cash', schedule, lineTotal, downPayment)
  const remainder =
    paidNow >= lineTotal ? 0 : cashRemainder(lineTotal, downPayment)
  const payments = cashDuePayments(schedule, invoice, plan, remainder)

  return {
    isCash: true,
    scheduleLabel: cashScheduleLabel(schedule),
    downPayment,
    showDownPayment: downPayment > 0,
    remainder,
    paymentsLabel: remainder > 0 ? schedulePaymentsLabel(plan) : null,
    payments,
  }
}

function addCalendarMonths(isoDate: string, months: number): string {
  return installmentDueDate(isoDate, months, 'monthly')
}

function splitAmount(total: number, count: number): number[] {
  if (count < 1) return []
  const cents = Math.round(total * 100)
  const each = Math.floor(cents / count)
  const extra = cents - each * count
  return Array.from({ length: count }, (_, index) => (each + (index === count - 1 ? extra : 0)) / 100)
}

function storedCashPayments(plan: InstallmentPlan | null | undefined): CashDuePayment[] {
  if (!plan) return []
  const custom = plan.custom_schedule
  if (custom && custom.length > 0) {
    return custom.map((row) => ({ amount: Number(row.amount), dueDate: row.due_date }))
  }
  const items = plan.items ?? []
  if (items.length === 0) return []
  return items.map((item) => ({ amount: Number(item.amount), dueDate: item.due_date }))
}

function derivedCashPayments(
  schedule: CashSchedule,
  invoice: SalesInvoice,
  plan: InstallmentPlan | null | undefined,
  remainder: number,
): CashDuePayment[] {
  const presetCount = cashSchedulePaymentCount(schedule)
  if (presetCount > 0 && invoice.invoice_date) {
    const amounts = splitAmount(remainder, presetCount)
    return amounts.map((amount, index) => ({
      amount,
      dueDate: addCalendarMonths(invoice.invoice_date, index + 1),
    }))
  }

  const count = plan?.installment_count ?? 0
  if (count < 1 || remainder <= 0) return []
  const anchor = plan?.first_due_date
    ? plan.first_due_date
    : invoice.invoice_date
      ? addCalendarMonths(invoice.invoice_date, 1)
      : null
  if (!anchor) return []
  const amounts = splitAmount(remainder, count)
  return amounts.map((amount, index) => ({
    amount,
    dueDate: addCalendarMonths(anchor, index),
  }))
}

/** Stored cash rows win. Preset schedules (شهر / شهرين / 3 شهور) are dated from the contract date. */
function cashDuePayments(
  schedule: CashSchedule,
  invoice: SalesInvoice,
  plan: InstallmentPlan | null | undefined,
  remainder: number,
): CashDuePayment[] {
  if (schedule === 'immediate') return []
  const stored = storedCashPayments(plan)
  if (stored.length > 0) return stored
  if (remainder <= 0) return []
  return derivedCashPayments(schedule, invoice, plan, remainder)
}

export const COLLECTION_PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'كاش',
  wallet: 'محفظة',
  instapay: 'إنستاباي',
  bank_transfer: 'تحويل بنكي',
  card: 'بطاقة',
  distributor_balance: 'رصيد موزع',
}

export function resolveCollectionPaymentMethod(invoice: SalesInvoice): string | null {
  const fromField = (invoice as SalesInvoice & { collection_payment_method?: string | null })
    .collection_payment_method
  if (typeof fromField === 'string' && fromField.trim() !== '') {
    return fromField.trim()
  }

  const positiveReceipts = (invoice.payment_transactions ?? []).filter(
    (tx) => Number(tx.amount ?? 0) > 0 && !tx.refund_of_id && Boolean(tx.payment_method?.trim()),
  )
  const activeMethods = positiveReceipts
    .filter((tx) => tx.status !== 'void' && tx.status !== 'voided')
    .map((tx) => tx.payment_method!.trim())

  const sourceMethods = activeMethods.length > 0
    ? activeMethods
    : positiveReceipts.map((tx) => tx.payment_method!.trim())

  const unique = [...new Set(sourceMethods)]
  if (unique.length > 0) {
    return unique.join(',')
  }

  return null
}

export function convertToInstallmentLabel(invoice: SalesInvoice): string {
  const method = resolveCollectionPaymentMethod(invoice)
  const methodLabel = collectionPaymentMethodLabel(method, 'كاش')
  return `تحويل من ${methodLabel} لقسط`
}

export function reversedPaidTotal(invoice: SalesInvoice): number {
  const explicitVoided = Number(invoice.voided_paid_total ?? 0)
  const explicitRefunded = Number(invoice.refunded_paid_total ?? 0)
  if (explicitVoided > 0 || explicitRefunded > 0) {
    return Math.round(Math.max(explicitVoided, explicitRefunded) * 100) / 100
  }
  const txs = invoice.payment_transactions ?? []
  const voided = txs
    .filter(
      (tx) =>
        Number(tx.amount ?? 0) > 0 &&
        !tx.refund_of_id &&
        (tx.status === 'void' || tx.status === 'voided'),
    )
    .reduce((sum, tx) => sum + Number(tx.amount ?? 0), 0)
  const refunded = txs
    .filter((tx) => Number(tx.amount ?? 0) < 0 || Boolean(tx.refund_of_id))
    .reduce((sum, tx) => sum + Math.abs(Number(tx.amount ?? 0)), 0)
  return Math.round(Math.max(voided, refunded) * 100) / 100
}

export function collectionPaymentMethodLabel(
  method?: string | null,
  fallback = 'كاش',
): string {
  if (!method?.trim()) return fallback
  const labels = method
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => COLLECTION_PAYMENT_METHOD_LABELS[part] ?? part)
  return labels.length > 0 ? labels.join(' + ') : fallback
}

export function resolveCollectionMethodLabelForInvoice(invoice: SalesInvoice): string {
  const method = resolveCollectionPaymentMethod(invoice)
  return collectionPaymentMethodLabel(method, 'كاش')
}

export function cashReviewRows(invoice: SalesInvoice): { label: string; value: string }[] {
  const lines = (invoice.lines ?? []).filter(
    (line) => resolveLinePaymentTerm(line, invoice) === 'cash',
  )
  if (lines.length === 0) return []

  const seenPlans = new Set<number>()
  let downPayment = 0
  let remainder = 0
  const scheduleLabels: string[] = []

  for (const line of lines) {
    const display = linePaymentDisplay(line, invoice)
    if (display.scheduleLabel) scheduleLabels.push(display.scheduleLabel)

    const plan = resolveLinePlan(line, invoice)
    if (plan?.id != null) {
      if (seenPlans.has(plan.id)) continue
      seenPlans.add(plan.id)
    }

    downPayment += display.downPayment
    remainder += display.remainder
  }

  const method = resolveCollectionPaymentMethod(invoice)
  const methodLabel = method ? collectionPaymentMethodLabel(method) : null
  const uniqueSchedules = [...new Set(scheduleLabels)]
  const rows: { label: string; value: string }[] = []
  if (methodLabel) {
    rows.push({ label: 'طريقة التحصيل', value: methodLabel })
  }
  rows.push({
    label: methodLabel && method !== 'cash' ? 'موعد السداد' : 'موعد الكاش',
    value: uniqueSchedules.length === 1 ? uniqueSchedules[0] : uniqueSchedules.join(' · '),
  })
  if (downPayment > 0) rows.push({ label: 'المقدم', value: fmtContractMoney(downPayment) })
  if (remainder > 0) {
    rows.push({ label: 'المتبقي بعد المقدم', value: fmtContractMoney(remainder) })
  }
  return rows
}

export function resolveInstallmentMethodLabel(
  line?: SalesInvoiceLine,
  invoice?: SalesInvoice,
): string {
  const paymentTerm = line?.payment_term ?? invoice?.payment_term
  if (paymentTerm !== 'installment') return '—'

  const plan = resolveLinePlan(line, invoice)
  if (!plan) return '—'

  const count = plan.installment_count ?? '—'
  const interval = resolveIntervalLabel(plan)
  return `${count} قسط — ${interval}`
}

export function resolveRenewalTypeLabel(
  line?: SalesInvoiceLine,
  invoice?: SalesInvoice,
): string {
  const renewalType = line?.renewal_type ?? invoice?.renewal_type
  if (!renewalType) return '—'
  return renewalTypeLabels[renewalType] ?? renewalType
}

export interface ContractPaymentField {
  label: string
  value: string
}

export interface ContractPaymentSummary {
  uniform: boolean
  headerFields: ContractPaymentField[]
  lineDetails: Record<number, string>
}

function moneyKey(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2)
}

function resolvedInstallmentAmount(
  line: SalesInvoiceLine,
  plan: InstallmentPlan | null | undefined,
): number | null {
  if (!plan) return null
  if (plan.installment_amount != null && plan.installment_amount !== '') {
    return Number(plan.installment_amount)
  }
  const count = plan.installment_count ?? 0
  if (count < 1) return null
  const down = Number(plan.down_payment ?? 0)
  const total = Number(line.line_total ?? 0)
  return Math.max(0, Math.round(((total - down) / count) * 100) / 100)
}

function customScheduleKey(plan: InstallmentPlan | null | undefined): string {
  if (!plan) return ''
  const custom = plan.custom_schedule
  const rows =
    custom && custom.length > 0
      ? custom
      : (plan.items ?? []).map((item) => ({
          amount: item.amount,
          due_date: item.due_date,
        }))
  return rows.map((row) => `${moneyKey(Number(row.amount))}@${row.due_date}`).join(',')
}

function linePaymentSignature(line: SalesInvoiceLine, invoice: SalesInvoice): string {
  const term = resolveLinePaymentTerm(line, invoice)
  const plan = resolveLinePlan(line, invoice)
  const down = moneyKey(Number(plan?.down_payment ?? 0))

  if (term === 'cash') {
    const schedule = line.cash_schedule ?? 'immediate'
    const display = linePaymentDisplay(line, invoice)
    const custom = schedule === 'custom' ? customScheduleKey(plan) : ''
    return `cash|${schedule}|${down}|${moneyKey(display.remainder)}|${custom}`
  }

  const amount = resolvedInstallmentAmount(line, plan)
  return [
    'installment',
    down,
    String(plan?.installment_count ?? 0),
    amount == null ? 'none' : moneyKey(amount),
    resolveIntervalLabel(plan),
  ].join('|')
}

function perLineAmountSuffix(lines: SalesInvoiceLine[], invoice: SalesInvoice): string {
  if (lines.length < 2) return ''
  const eachLineHasOwnPlan = lines.every((line) => {
    const plan = resolveLinePlan(line, invoice)
    return plan != null && plan.sales_invoice_line_id != null
  })
  return eachLineHasOwnPlan ? ' لكل بند' : ''
}

function lineDetailLabel(line: SalesInvoiceLine, invoice: SalesInvoice): string {
  const term = resolveLinePaymentTerm(line, invoice)
  const payment = linePaymentDisplay(line, invoice)
  const plan = resolveLinePlan(line, invoice)

  if (term === 'cash') {
    const method = resolveCollectionPaymentMethod(invoice)
    const methodLabel = collectionPaymentMethodLabel(method, 'كاش')
    const rows = [`${methodLabel} · ${payment.scheduleLabel ?? cashScheduleLabel(line.cash_schedule)}`]
    if (payment.showDownPayment) {
      rows.push(`مقدم ${fmtContractMoney(payment.downPayment)}`)
      if (payment.remainder > 0) rows.push(`المتبقي ${fmtContractMoney(payment.remainder)}`)
    }
    if ((line.cash_schedule ?? 'immediate') === 'custom' && payment.paymentsLabel) {
      rows.push(payment.paymentsLabel)
    }
    return rows.join('\n')
  }

  const rows = ['تقسيط']
  if (!plan) return rows.join('\n')
  rows.push(`مقدم ${fmtContractMoney(plan.down_payment ?? 0)}`)
  const method = resolveInstallmentMethodLabel(line, invoice)
  if (method !== '—') rows.push(method)
  const amount = resolvedInstallmentAmount(line, plan)
  if (amount != null) rows.push(`قيمة القسط ${fmtContractMoney(amount)}`)
  return rows.join('\n')
}

function uniformHeaderFields(
  line: SalesInvoiceLine,
  invoice: SalesInvoice,
  amountSuffix: string,
): ContractPaymentField[] {
  const term = resolveLinePaymentTerm(line, invoice)

  if (term === 'cash') {
    const method = resolveCollectionPaymentMethod(invoice)
    return method && method !== 'cash'
      ? [{ label: 'طريقة التحصيل', value: collectionPaymentMethodLabel(method) }]
      : []
  }

  const plan = resolveLinePlan(line, invoice)
  const fields: ContractPaymentField[] = [{ label: 'طريقة الدفع', value: 'تقسيط' }]
  if (!plan) return fields
  fields.push({
    label: 'المقدم',
    value: `${fmtContractMoney(plan.down_payment ?? 0)}${amountSuffix}`,
  })
  const method = resolveInstallmentMethodLabel(line, invoice)
  if (method !== '—') fields.push({ label: 'الأقساط', value: method })
  const amount = resolvedInstallmentAmount(line, plan)
  if (amount != null) {
    fields.push({
      label: 'قيمة القسط',
      value: `${fmtContractMoney(amount)}${amountSuffix}`,
    })
  }
  return fields
}

/** One header summary when every line shares a payment plan; otherwise per-line detail. */
export function contractPaymentSummary(invoice: SalesInvoice): ContractPaymentSummary {
  const lines = invoice.lines ?? []
  const lineDetails: Record<number, string> = {}
  const signatures: string[] = []

  for (const line of lines) {
    lineDetails[line.id] = lineDetailLabel(line, invoice)
    signatures.push(linePaymentSignature(line, invoice))
  }

  const uniform = signatures.every((signature) => signature === signatures[0])
  if (lines.length === 0 || !uniform) {
    return {
      uniform: lines.length === 0 || uniform,
      headerFields:
        lines.length === 0 ? [] : [{ label: 'طريقة الدفع', value: 'متعددة' }],
      lineDetails,
    }
  }

  return {
    uniform: true,
    headerFields: uniformHeaderFields(lines[0], invoice, perLineAmountSuffix(lines, invoice)),
    lineDetails,
  }
}
