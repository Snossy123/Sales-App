import { Link } from 'react-router-dom'
import type { SalesInvoice, SalesInvoiceLine } from '../../api/types'
import {
  displayValue,
  cashScheduleLabel,
  collectionPaymentMethodLabel,
  contractPaymentSummary,
  fmtContractDate,
  fmtContractMoney,
  invoiceContractSummary,
  linePaymentDisplay,
  planIsSharedAcrossLines,
  type CashDuePayment,
  resolveCollectionPaymentMethod,
  resolveInstallmentMethodLabel,
  resolveLinePlan,
  resolveProductModelName,
  resolveRenewalTypeLabel,
  resolveSerial,
  resolveSim,
  resolveTechnician,
  resolveUsername,
  resolveVehicleDistinctiveDetail,
} from '../../lib/contractFields'
import { contractKindLabel } from '../../lib/contractKinds'
import {
  resolveOwnershipTransferNewOwner,
  resolveOwnershipTransferPreviousOwner,
} from '../../lib/ownershipTransferContract'
import { isMixedRenewalLine, isServiceDetailLine, paymentTermLabel } from '../../lib/sales'
import { CustomerAttachmentsSection } from '../customers/CustomerAttachmentsSection'
import { DataTable } from '../DataTable'
import { CopyableText } from '../CopyableText'
import { PosSectionCard } from '../pos/PosSectionCard'
import { StatusBadge } from '../StatusBadge'
import { canViewFullPii, displayAddress, displayIdentifier, displayNationalId, displayPhone } from '../../lib/pii'
import { useAuthStore } from '../../stores/authStore'

function hasAmount(value: string | number | null | undefined): boolean {
  return Number(value ?? 0) > 0
}

function moneyOrDash(value: string | number | null | undefined): string {
  return hasAmount(value) ? fmtContractMoney(value) : '—'
}

function resolveServiceLineLabel(line: SalesInvoiceLine): string {
  const explicit =
    line.description?.trim() ||
    line.service?.name_ar?.trim() ||
    line.service?.name?.trim() ||
    line.product_name_ar?.trim()
  if (explicit) return explicit
  if (line.line_contract_kind === 'subscription_renewal' || line.renewal_type) {
    return 'تجديد اشتراك سنوي'
  }
  return '—'
}

function CashDueList({ payments }: { payments: CashDuePayment[] }) {
  if (payments.length === 0) return null
  return (
    <div className="border-t border-outline-variant/40 px-sm py-sm">
      <p className="mb-xs text-xs font-bold text-on-surface">مواعيد الكاش</p>
      <ul className="space-y-1">
        {payments.map((payment, index) => (
          <li
            key={`${payment.dueDate}-${index}`}
            className="flex items-center justify-between gap-sm text-sm"
          >
            <span className="text-on-surface-variant">{fmtContractDate(payment.dueDate)}</span>
            <span className="font-medium tabular-nums text-on-surface">
              {fmtContractMoney(payment.amount)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function MetricCell({
  label,
  value,
  dir,
  bold,
}: {
  label: string
  value: string
  dir?: 'ltr' | 'rtl'
  bold?: boolean
}) {
  return (
    <div className="rounded-lg border border-outline-variant/50 bg-surface-container-low/30 px-sm py-2">
      <p className="text-[11px] text-on-surface-variant">{label}</p>
      <p
        className={`mt-0.5 whitespace-nowrap text-sm tabular-nums ${bold ? 'font-bold text-on-surface' : 'font-medium text-on-surface'}`}
        dir={dir}
      >
        {value}
      </p>
    </div>
  )
}

function DeviceIdentifiersTable({
  lines,
  customer,
  invoice,
  lineDetails,
}: {
  lines: SalesInvoiceLine[]
  customer: SalesInvoice['customer']
  invoice: SalesInvoice
  lineDetails?: Record<number, string> | null
}) {
  const showPayment = lineDetails != null
  const user = useAuthStore((s) => s.user)
  const allowFull = canViewFullPii(user)
  return (
    <div className="overflow-x-auto rounded-lg border border-outline-variant/60">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="border-b border-outline-variant/60 bg-surface-container-low text-xs text-on-surface-variant">
            <th className="whitespace-nowrap px-sm py-2 text-start align-middle font-bold">#</th>
            <th className="whitespace-nowrap px-sm py-2 text-start align-middle font-bold">العدد</th>
            <th className="whitespace-nowrap px-sm py-2 text-start align-middle font-bold">سعر الوحدة</th>
            <th className="whitespace-nowrap px-sm py-2 text-start align-middle font-bold">السيريال</th>
            <th className="whitespace-nowrap px-sm py-2 text-start align-middle font-bold">اسم المستخدم</th>
            <th className="whitespace-nowrap px-sm py-2 text-start align-middle font-bold">رقم الشريحة</th>
            <th className="px-sm py-2 text-start align-middle font-bold">بيانات / علامة المركبة</th>
            {showPayment ? (
              <th className="whitespace-nowrap px-sm py-2 text-start align-middle font-bold">الدفع</th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={line.id} className="border-b border-outline-variant/30 last:border-0">
              <td className="whitespace-nowrap px-sm py-2 text-start align-middle font-medium text-on-surface">
                {index + 1}
              </td>
              <td className="whitespace-nowrap px-sm py-2 text-start align-middle font-medium tabular-nums">
                {line.quantity ?? 1}
              </td>
              <td className="whitespace-nowrap px-sm py-2 text-start align-middle font-medium tabular-nums">
                {fmtContractMoney(line.unit_price)}
              </td>
              <td className="whitespace-nowrap px-sm py-2 text-start align-middle font-medium">
                <CopyableText value={displayIdentifier(resolveSerial(line, customer), allowFull)} label="السيريال" />
              </td>
              <td className="whitespace-nowrap px-sm py-2 text-start align-middle font-medium">
                <CopyableText value={resolveUsername(line, customer)} label="اسم المستخدم" />
              </td>
              <td className="whitespace-nowrap px-sm py-2 text-start align-middle font-medium">
                <CopyableText value={displayIdentifier(resolveSim(line, customer), allowFull)} label="رقم الشريحة" />
              </td>
              <td className="px-sm py-2 text-start align-middle font-medium">
                {resolveVehicleDistinctiveDetail(line, invoice)}
              </td>
              {showPayment ? (
                <td className="whitespace-pre-line px-sm py-2 text-start align-middle font-medium text-on-surface">
                  {lineDetails[line.id]}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function shortPaymentLabel(line: SalesInvoiceLine, invoice: SalesInvoice): string {
  const term = line.payment_term ?? invoice.payment_term
  if (term !== 'cash') return paymentTermLabel(term)
  const method = resolveCollectionPaymentMethod(invoice)
  const label = collectionPaymentMethodLabel(method, 'كاش')
  return `${label} · ${cashScheduleLabel(line.cash_schedule)}`
}

function ServiceLinesTable({
  lines,
  invoice,
  lineDetails,
}: {
  lines: SalesInvoiceLine[]
  invoice: SalesInvoice
  lineDetails?: Record<number, string> | null
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-outline-variant/60">
      <table className="w-full min-w-[28rem] text-sm">
        <thead>
          <tr className="border-b border-outline-variant/60 bg-surface-container-low text-[11px] text-on-surface-variant">
            <th className="px-sm py-2 text-start font-bold">#</th>
            <th className="px-sm py-2 text-start font-bold">الخدمة</th>
            <th className="px-sm py-2 text-start font-bold">السعر</th>
            <th className="px-sm py-2 text-start font-bold">الخصم</th>
            <th className="px-sm py-2 text-start font-bold">الصافي</th>
            <th className="px-sm py-2 text-start font-bold">الدفع</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => (
            <tr key={line.id} className="border-b border-outline-variant/30 last:border-0">
              <td className="px-sm py-2 font-medium text-on-surface">{index + 1}</td>
              <td className="px-sm py-2 font-medium">{resolveServiceLineLabel(line)}</td>
              <td className="px-sm py-2 tabular-nums">{fmtContractMoney(line.unit_price)}</td>
              <td className="px-sm py-2 tabular-nums">
                {hasAmount(line.discount) ? fmtContractMoney(line.discount) : '—'}
              </td>
              <td className="px-sm py-2 font-medium tabular-nums">
                {fmtContractMoney(line.line_total)}
              </td>
              <td className="whitespace-pre-line px-sm py-2 text-on-surface-variant">
                {lineDetails
                  ? lineDetails[line.id]
                  : shortPaymentLabel(line, invoice)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function FinancialSummaryCard({
  title,
  metrics,
}: {
  title: string
  metrics: { label: string; value: string }[]
}) {
  const visible = metrics.filter((m) => m.value !== '—' && m.value !== '0')
  if (visible.length === 0) return null

  return (
    <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
      <h4 className="mb-sm text-xs font-bold text-on-surface">{title}</h4>
      <div className={`grid gap-sm ${visible.length >= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
        {visible.map((metric) => (
          <MetricCell key={metric.label} label={metric.label} value={metric.value} />
        ))}
      </div>
    </div>
  )
}

function CustomerField({
  label,
  value,
  dir,
}: {
  label: string
  value: string
  dir?: 'ltr' | 'rtl'
}) {
  if (!value || value === '—') return null
  return (
    <div className="rounded-lg border border-outline-variant/50 bg-surface-container-low/20 px-sm py-2">
      <p className="text-[11px] text-on-surface-variant">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-on-surface" dir={dir}>
        {value}
      </p>
    </div>
  )
}

function DeviceDetailCard({
  line,
  index,
  invoice,
  perDeviceFee,
}: {
  line: SalesInvoiceLine
  index: number
  invoice: SalesInvoice
  perDeviceFee: { gross: number; discount: number; net: number } | null
}) {
  const paymentTerm = line.payment_term ?? invoice.payment_term
  const modelName = resolveProductModelName(line)

  const cells: { label: string; value: string; dir?: 'ltr' | 'rtl' }[] = [
    { label: 'سعر الجهاز', value: fmtContractMoney(line.unit_price) },
  ]
  if (hasAmount(line.discount)) {
    cells.push({ label: 'خصم الجهاز', value: fmtContractMoney(line.discount) })
  }
  cells.push({ label: 'صافي الجهاز', value: fmtContractMoney(line.line_total) })

  if (perDeviceFee && perDeviceFee.gross > 0) {
    cells.push({ label: 'سعر الرسوم', value: fmtContractMoney(perDeviceFee.gross) })
  }
  if (perDeviceFee && perDeviceFee.discount > 0) {
    cells.push({ label: 'خصم الرسوم', value: fmtContractMoney(perDeviceFee.discount) })
  }
  if (perDeviceFee && perDeviceFee.net > 0) {
    cells.push({ label: 'صافي الرسوم', value: fmtContractMoney(perDeviceFee.net) })
  }

  const technician = resolveTechnician(line, invoice)
  if (technician) cells.push({ label: 'الفني', value: technician })

  const contractDate = fmtContractDate(invoice.invoice_date)
  if (contractDate && contractDate !== '—') {
    cells.push({ label: 'تاريخ التعاقد', value: contractDate })
  }

  const subscriptionKind = line.renewal_type ?? invoice.renewal_type
  if (subscriptionKind === 'annual') {
    const renewalDate = fmtContractDate(
      line.subscription_renewal_date ?? invoice.subscription_renewal_date,
    )
    if (renewalDate && renewalDate !== '—') {
      cells.push({ label: 'تاريخ تجديد الاشتراك', value: renewalDate })
    }
  }

  const actualMethod = resolveCollectionPaymentMethod(invoice)
  cells.push({
    label: 'طريقة الدفع',
    value: paymentTerm === 'cash'
      ? collectionPaymentMethodLabel(actualMethod, 'كاش')
      : paymentTermLabel(paymentTerm),
  })

  const payment = linePaymentDisplay(line, invoice)
  const sharedPlan = planIsSharedAcrossLines(resolveLinePlan(line, invoice), invoice)
  if (payment.scheduleLabel) {
    cells.push({ label: 'موعد الكاش', value: payment.scheduleLabel })
  }
  if (payment.showDownPayment && !sharedPlan) {
    cells.push({ label: 'المقدم', value: fmtContractMoney(payment.downPayment) })
  }
  if (payment.isCash && payment.remainder > 0) {
    cells.push({ label: 'المتبقي بعد المقدم', value: fmtContractMoney(payment.remainder) })
  }

  const installmentMethod = resolveInstallmentMethodLabel(line, invoice)
  if (installmentMethod && installmentMethod !== '—' && !sharedPlan) {
    cells.push({ label: 'طريقة الأقساط', value: installmentMethod })
  }
  if (isMixedRenewalLine(line, invoice.contract_kind)) {
    const renewalLabel = resolveRenewalTypeLabel(line)
    if (renewalLabel !== '—') cells.push({ label: 'نوع الاشتراك', value: renewalLabel })
    if (line.subscription_renewal_date) {
      cells.push({ label: 'تاريخ تجديد الاشتراك', value: fmtContractDate(line.subscription_renewal_date) })
    }
    const serial = resolveSerial(line, invoice.customer)
    if (serial !== '—') cells.push({ label: 'السيريال', value: serial })
    const username = resolveUsername(line, invoice.customer)
    if (username !== '—') cells.push({ label: 'المستخدم', value: username })
    const sim = resolveSim(line, invoice.customer)
    if (sim !== '—') cells.push({ label: 'رقم الشريحة', value: sim })
  }

  const renewalTypeLabel = resolveRenewalTypeLabel(line, invoice)
  if (renewalTypeLabel && renewalTypeLabel !== '—') {
    cells.push({ label: 'نوع الاشتراك', value: renewalTypeLabel })
  }
  if (invoice.contract_status === 'returned') {
    cells.push({ label: 'حالة الاشتراك', value: 'موقوف / منتهٍ بسبب الاسترجاع' })
  }

  return (
    <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-sm bg-primary px-sm py-sm text-on-primary sm:px-md">
        <div className="min-w-0">
          <p className="text-sm font-bold">جهاز {index + 1}</p>
          <p className="truncate text-[13px] opacity-90">{modelName || resolveSerial(line, invoice.customer)}</p>
        </div>
        <p className="shrink-0 text-base font-extrabold tabular-nums">
          {fmtContractMoney(line.line_total)}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-sm p-sm sm:grid-cols-3 lg:grid-cols-4">
        {cells.map((cell) => (
          <MetricCell key={cell.label} {...cell} />
        ))}
      </div>
      <CashDueList payments={payment.payments} />
    </div>
  )
}

function ServiceDetailCard({
  line,
  index,
  invoice,
}: {
  line: SalesInvoiceLine
  index: number
  invoice: SalesInvoice
}) {
  const label = resolveServiceLineLabel(line)
  const cells: { label: string; value: string }[] = [
    { label: 'السعر', value: fmtContractMoney(line.unit_price) },
  ]
  if (hasAmount(line.discount)) {
    cells.push({ label: 'الخصم', value: fmtContractMoney(line.discount) })
  }
  cells.push({ label: 'الصافي', value: fmtContractMoney(line.line_total) })
  cells.push({
    label: 'طريقة الدفع',
    value: line.payment_term === 'cash'
      ? collectionPaymentMethodLabel(resolveCollectionPaymentMethod(invoice), 'كاش')
      : paymentTermLabel(line.payment_term),
  })

  const payment = linePaymentDisplay(line, invoice)
  const sharedPlan = planIsSharedAcrossLines(resolveLinePlan(line, invoice), invoice)
  if (payment.scheduleLabel) {
    cells.push({ label: 'موعد الكاش', value: payment.scheduleLabel })
  }
  if (payment.showDownPayment && !sharedPlan) {
    cells.push({ label: 'المقدم', value: fmtContractMoney(payment.downPayment) })
  }
  if (payment.isCash && payment.remainder > 0) {
    cells.push({ label: 'المتبقي بعد المقدم', value: fmtContractMoney(payment.remainder) })
  }

  const installmentMethod = resolveInstallmentMethodLabel(line, invoice)
  if (installmentMethod && installmentMethod !== '—' && !sharedPlan) {
    cells.push({ label: 'طريقة الأقساط', value: installmentMethod })
  }
  if (isMixedRenewalLine(line, invoice.contract_kind)) {
    const renewalLabel = resolveRenewalTypeLabel(line)
    if (renewalLabel !== '—') cells.push({ label: 'نوع الاشتراك', value: renewalLabel })
    if (line.subscription_renewal_date) {
      cells.push({ label: 'تاريخ تجديد الاشتراك', value: fmtContractDate(line.subscription_renewal_date) })
    }
    const serial = resolveSerial(line, invoice.customer)
    if (serial !== '—') cells.push({ label: 'السيريال', value: serial })
    const username = resolveUsername(line, invoice.customer)
    if (username !== '—') cells.push({ label: 'المستخدم', value: username })
    const sim = resolveSim(line, invoice.customer)
    if (sim !== '—') cells.push({ label: 'رقم الشريحة', value: sim })
  }

  return (
    <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-sm border-b border-outline-variant/60 px-sm py-sm sm:px-md">
        <div className="min-w-0">
          <p className="text-sm font-bold text-on-surface">خدمة {index + 1}</p>
          <p className="truncate text-[13px] text-on-surface-variant">{label}</p>
        </div>
        <div className="flex shrink-0 items-center gap-sm">
          <StatusBadge
            status={line.payment_term === 'cash' ? 'paid' : 'pending'}
            label={paymentTermLabel(line.payment_term)}
          />
          <p className="text-base font-extrabold tabular-nums text-on-surface">
            {fmtContractMoney(line.line_total)}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-sm p-sm sm:grid-cols-3">
        {cells.map((cell) => (
          <MetricCell key={cell.label} {...cell} />
        ))}
      </div>
      <CashDueList payments={payment.payments} />
    </div>
  )
}

interface ContractReviewDetailsProps {
  invoice: SalesInvoice
}

function ContractKindReviewNotice({ invoice }: { invoice: SalesInvoice }) {
  const kind = invoice.contract_kind

  if (kind === 'ownership_transfer') {
    const sourceInvoice =
      invoice.source_invoice ??
      (invoice as SalesInvoice & { sourceInvoice?: SalesInvoice }).sourceInvoice
    // After transfer, source_invoice.customer is the NEW owner — use the transfer record.
    const previousOwner = resolveOwnershipTransferPreviousOwner(invoice)
    const newOwner = resolveOwnershipTransferNewOwner(invoice)
    const transferDateRaw =
      invoice.ownership_transfer_record?.transferred_at ??
      invoice.invoice_date ??
      invoice.confirmed_at
    const transferDateDisplay = fmtContractDate(transferDateRaw)
    const remainingOnSource =
      invoice.ownership_transfer_record?.remaining_balance_at_transfer ??
      sourceInvoice?.balance_due

    return (
      <div className="min-w-0 overflow-hidden rounded-xl border border-primary/30 bg-primary/5 p-md">
        <p className="font-semibold text-on-surface">{contractKindLabel(kind)}</p>
        <p className="mt-xs text-sm text-on-surface-variant">
          بعد الاعتماد يُنقل التعاقد الأصلي والأقساط المتبقية إلى المالك الجديد فوراً.
        </p>
        <dl className="mt-md grid gap-sm text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-on-surface-variant">تاريخ النقل</dt>
            <dd className="break-words font-medium tabular-nums">
              {transferDateDisplay !== '—' ? transferDateDisplay : 'غير محدد'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-on-surface-variant">التعاقد الأصلي</dt>
            <dd className="break-words font-medium tabular-nums">
              {sourceInvoice
                ? (sourceInvoice.invoice_number ?? `#${sourceInvoice.id}`)
                : 'غير مرتبط — تحقق من بيانات نقطة البيع'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-on-surface-variant">المالك السابق</dt>
            <dd className="break-words font-medium">
              {previousOwner?.name ?? 'غير مسجل'}
              {previousOwner?.phone ? ` — ${previousOwner.phone}` : ''}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-on-surface-variant">المالك الجديد</dt>
            <dd className="break-words font-medium">
              {newOwner?.name ?? 'غير مسجل'}
              {newOwner?.phone ? ` — ${newOwner.phone}` : ''}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-on-surface-variant">حالة السداد (الأصلي)</dt>
            <dd className="break-words font-medium">
              {sourceInvoice ? paymentTermLabel(sourceInvoice.payment_term) : 'غير متوفر'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-on-surface-variant">المتبقي على التعاقد الأصلي</dt>
            <dd className="break-words font-medium tabular-nums">
              {remainingOnSource != null ? fmtContractMoney(remainingOnSource) : 'غير متوفر'}
            </dd>
          </div>
        </dl>
      </div>
    )
  }

  if (invoice.ownership_transferred_at || invoice.ownership_transfer) {
    const transfer = invoice.ownership_transfer
    const currentOwner = transfer?.to_customer
    const transferInvoiceId = transfer?.transfer_sales_invoice_id ?? transfer?.transfer_invoice?.id
    const transferInvoiceNumber = transfer?.transfer_invoice?.invoice_number
    const transferDateDisplay = fmtContractDate(
      transfer?.transferred_at ?? invoice.ownership_transferred_at,
    )

    return (
      <div className="min-w-0 overflow-hidden rounded-xl border border-primary/30 bg-primary/5 p-md">
        <p className="font-semibold text-on-surface">تم نقل ملكية هذا الجهاز</p>
        <p className="mt-xs text-sm text-on-surface-variant">
          هذا العقد سجل تاريخي للمالك السابق. التحصيل يتم من عقد النقل فقط.
        </p>
        <dl className="mt-md grid gap-sm text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-on-surface-variant">تاريخ النقل</dt>
            <dd className="break-words font-medium tabular-nums">
              {transferDateDisplay !== '—' ? transferDateDisplay : 'غير محدد'}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-on-surface-variant">المالك الحالي للجهاز</dt>
            <dd className="break-words font-medium">
              {currentOwner?.name ?? 'غير مسجل'}
              {currentOwner?.phone ? ` — ${currentOwner.phone}` : ''}
            </dd>
          </div>
          {transferInvoiceId ? (
            <div className="min-w-0">
              <dt className="text-on-surface-variant">عقد النقل</dt>
              <dd className="break-words">
                <Link to={`/contracts/${transferInvoiceId}`} className="font-medium text-primary hover:underline">
                  {transferInvoiceNumber ?? `عقد #${transferInvoiceId}`}
                </Link>
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
    )
  }

  if (kind === 'external_device') {
    return (
      <div className="rounded-xl border border-secondary/30 bg-secondary/5 p-md">
        <p className="font-semibold text-on-surface">{contractKindLabel(kind)}</p>
        <p className="mt-xs text-sm text-on-surface-variant">
          جهاز لم يُبَع من مخزون الشركة — يُسجَّل في النظام بدون خصم من المخزون.
        </p>
      </div>
    )
  }

  return null
}

export function ContractReviewDetails({ invoice }: ContractReviewDetailsProps) {
  const canSeeFullPii = canViewFullPii(useAuthStore((s) => s.user))
  const customer = invoice.customer
  const allLines = invoice.lines ?? []
  const deviceLines = allLines.filter((line) => !isServiceDetailLine(line, invoice))
  const serviceLines = allLines.filter((line) => isServiceDetailLine(line, invoice))
  const guarantors = customer?.guarantors ?? []
  const summary = invoiceContractSummary(invoice)
  const paymentSummary = contractPaymentSummary(invoice)
  const mixedPaymentDetails = paymentSummary.uniform ? null : paymentSummary.lineDetails

  let sectionNumber = 1

  const financialCards = [
    summary.feeGross > 0 || summary.feeNet > 0 ? (
      <FinancialSummaryCard
        key="fee"
        title="التركيب"
        metrics={[
          { label: 'رسوم', value: fmtContractMoney(summary.feeGross) },
          { label: 'خصم', value: moneyOrDash(summary.feeDiscount) },
          { label: 'صافي', value: fmtContractMoney(summary.feeNet) },
        ]}
      />
    ) : null,
    summary.transportationFee > 0 ? (
      <FinancialSummaryCard
        key="transportation"
        title="التنقلات"
        metrics={[
          { label: 'رسوم', value: fmtContractMoney(summary.transportationFee) },
          { label: 'النوع', value: 'خارج التعاقد' },
          { label: 'صافي', value: fmtContractMoney(summary.transportationFee) },
        ]}
      />
    ) : null,
    summary.lineCount > 0 ? (
      <FinancialSummaryCard
        key="devices"
        title="الأجهزة"
        metrics={[
          { label: 'عدد', value: String(summary.deviceQuantity || summary.lineCount) },
          {
            label: 'سعر الوحدة',
            value:
              deviceLines.length === 1
                ? fmtContractMoney(deviceLines[0]?.unit_price)
                : 'متعدد',
          },
          { label: 'خصم', value: moneyOrDash(summary.devicesDiscount) },
          { label: 'إجمالي', value: fmtContractMoney(summary.devicesSubtotal) },
        ]}
      />
    ) : null,
    summary.serviceLineCount > 0 ? (
      <FinancialSummaryCard
        key="services"
        title="الخدمات"
        metrics={[
          { label: 'عدد', value: String(summary.serviceLineCount) },
          { label: 'رسوم', value: fmtContractMoney(summary.servicesGross) },
          { label: 'خصم', value: moneyOrDash(summary.servicesDiscount) },
          { label: 'صافي', value: fmtContractMoney(summary.servicesSubtotal) },
        ]}
      />
    ) : null,
  ].filter(Boolean)

  return (
    <div className="space-y-md">
      <ContractKindReviewNotice invoice={invoice} />

      <PosSectionCard
        number={sectionNumber++}
        title="بيانات التعاقد"
        subtitle={[contractKindLabel(invoice.contract_kind), `${deviceLines.length + serviceLines.length} بند`]
          .filter(Boolean)
          .join(' · ')}
        contentClassName="space-y-md p-sm sm:p-md"
      >
        <div className="grid grid-cols-1 gap-sm sm:grid-cols-3">
          <CustomerField label="تاريخ التعاقد" value={fmtContractDate(invoice.invoice_date)} />
          <CustomerField label="مصدر التعاقد" value={invoice.distributor?.name_ar || invoice.distributor?.name || invoice.sales_user?.name || invoice.branch?.name_ar || invoice.branch?.name || '—'} />
          <CustomerField label="فرع تنفيذ البيع" value={invoice.action_branch?.name_ar || invoice.action_branch?.name || 'غير مسجل'} />
          <CustomerField label="منفذ البيع" value={invoice.user?.name || 'غير مسجل'} />
          {paymentSummary.headerFields.map((field) => (
            <CustomerField key={field.label} label={field.label} value={field.value} />
          ))}
        </div>

        <div className="flex flex-wrap gap-xs">
          <StatusBadge
            status="active"
            label={contractKindLabel(invoice.contract_kind)}
          />
        </div>

        {deviceLines.length > 0 ? (
          <div>
            <h4 className="mb-sm text-xs font-bold text-on-surface-variant">جدول الأجهزة</h4>
            <DeviceIdentifiersTable
              lines={deviceLines}
              customer={customer}
              invoice={invoice}
              lineDetails={mixedPaymentDetails}
            />
          </div>
        ) : null}

        {serviceLines.length > 0 ? (
          <div>
            <h4 className="mb-sm text-xs font-bold text-on-surface-variant">جدول الخدمات</h4>
            <ServiceLinesTable
              lines={serviceLines}
              invoice={invoice}
              lineDetails={mixedPaymentDetails}
            />
          </div>
        ) : null}

        {financialCards.length > 0 ? (
          <div className="grid grid-cols-1 gap-sm md:grid-cols-3">{financialCards}</div>
        ) : null}

        <div className="rounded-lg border border-primary/20 bg-primary/8 px-sm py-sm">
          <div className="grid grid-cols-3 gap-sm text-center">
            <div>
              <p className="text-[11px] text-on-surface-variant">إجمالي الرسوم</p>
              <p className="text-sm font-bold tabular-nums">{fmtContractMoney(summary.grandGross)}</p>
            </div>
            {summary.grandDiscount > 0 ? (
              <div>
                <p className="text-[11px] text-on-surface-variant">الخصم</p>
                <p className="text-sm font-bold tabular-nums">
                  {fmtContractMoney(summary.grandDiscount)}
                </p>
              </div>
            ) : null}
            <div className={summary.grandDiscount > 0 ? '' : 'col-span-2'}>
              <p className="text-[11px] text-on-surface-variant">إجمالي التعاقد</p>
              <p className="text-lg font-extrabold tabular-nums text-primary">
                {fmtContractMoney(summary.contractAmount)}
              </p>
            </div>
          </div>
        </div>
      </PosSectionCard>

      <PosSectionCard
        number={sectionNumber++}
        title={invoice.contract_kind === 'ownership_transfer' ? 'بيانات المالك الجديد' : 'بيانات العميل'}
        subtitle={customer?.name ?? undefined}
        contentClassName="p-sm sm:p-md"
      >
        <div className="grid grid-cols-1 gap-sm sm:grid-cols-2 lg:grid-cols-3">
          <CustomerField label="الاسم" value={customer?.name ?? ''} />
          <CustomerField
            label="الرقم القومي"
            value={displayNationalId(customer?.national_id, canSeeFullPii)}
            dir="ltr"
          />
          <CustomerField label="رقم الهاتف 1" value={displayPhone(customer?.phone, canSeeFullPii)} dir="ltr" />
          <CustomerField label="رقم الهاتف 2" value={displayPhone(customer?.phone_2, canSeeFullPii)} dir="ltr" />
          <CustomerField label="العنوان" value={displayAddress(customer?.address, canSeeFullPii)} />
          <CustomerField label="علامة مميزة" value={displayValue(customer?.distinctive_mark)} />
        </div>

        {guarantors.length > 0 ? (
          <div className="mt-md">
            <h4 className="mb-sm text-xs font-bold text-on-surface-variant">الضامنون</h4>
            <DataTable
              data={guarantors as unknown as Record<string, unknown>[]}
              keyExtractor={(row) => Number(row.id)}
              pageSize={10}
              columns={[
                { key: 'name', header: 'الاسم', render: (row) => String(row.name ?? '—') },
                { key: 'phone', header: 'الجوال', render: (row) => displayPhone(String(row.phone ?? ''), canSeeFullPii) },
                {
                  key: 'national_id',
                  header: 'الرقم القومي',
                  render: (row) => displayNationalId(String(row.national_id ?? ''), canSeeFullPii),
                },
                {
                  key: 'relationship',
                  header: 'الصلة',
                  render: (row) => String(row.relationship ?? '—'),
                },
              ]}
            />
          </div>
        ) : null}
      </PosSectionCard>

      {deviceLines.length > 0 ? (
        <PosSectionCard
          number={sectionNumber++}
          title="تفاصيل الأجهزة"
          subtitle={`${invoiceContractSummary(invoice).deviceQuantity} جهاز`}
          contentClassName="flex flex-col gap-sm p-sm sm:p-md"
        >
          {deviceLines.map((line, index) => (
            <DeviceDetailCard
              key={line.id}
              line={line}
              index={index}
              invoice={invoice}
              perDeviceFee={summary.perDeviceFee}
            />
          ))}
        </PosSectionCard>
      ) : null}

      {serviceLines.length > 0 ? (
        <PosSectionCard
          number={sectionNumber++}
          title="تفاصيل الخدمات"
          subtitle={`${serviceLines.length} خدمة`}
          contentClassName="flex flex-col gap-sm p-sm sm:p-md"
        >
          {serviceLines.map((line, index) => (
            <ServiceDetailCard key={line.id} line={line} index={index} invoice={invoice} />
          ))}
        </PosSectionCard>
      ) : null}

      {invoice.customer_id ? (
        <PosSectionCard
          number={sectionNumber}
          title="المرفقات"
          contentClassName="p-sm sm:p-md"
        >
          <CustomerAttachmentsSection
            customerId={invoice.customer_id}
            mode="view"
            canManage={false}
          />
        </PosSectionCard>
      ) : null}
    </div>
  )
}
