import { ContractPrintBorder } from '../contracts/ContractPrintBorder'
import { ContractPrintHeader } from '../contracts/ContractPrintHeader'
import type { CustodyVoucher, ProductUnit, ProductUnitHistoryCase, ProductUnitHistoryEvent } from '../../api/types'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { formatNumber } from '../../lib/format'
import { contractCaseStatusLabels, contractCaseTypeLabels } from '../../lib/contractStatus'
import { formatVisitDate, inventoryBucketLabel, maintenanceVisitStatusLabel, productUnitDisplayCode, productUnitStateLabel } from '../../lib/inventoryBuckets'

function formatMaintenanceAmount(value: ProductUnit['maintenance_amount']): string {
  if (value == null || value === '') return '—'
  const formatted = formatNumber(value)
  return formatted === '—' ? '—' : `${formatted} ج.م`
}

function deviceInformation(unit: ProductUnit): Array<[string, string]> {
  const fields: Array<[string, string]> = [
    ['رقم الجهاز', productUnitDisplayCode(unit)],
    ['السريال الفعلي', unit.physical_serial || '—'],
    ['اسم المستخدم', unit.username || '—'],
    ['الموديل', unit.product_model?.name_ar || unit.product_model?.name || '—'],
    ['رقم الشريحة', unit.sim_number || '—'],
    ['التصنيف', inventoryBucketLabel(unit.inventory_bucket) || '—'],
    ['الحالة', productUnitStateLabel(unit.state) || '—'],
    ['الموظف', unit.custody_employee?.name || '—'],
    ['العميل', unit.custody_customer?.name || '—'],
    ['تاريخ الاستلام', formatDatetime12hDisplay(unit.custody_received_at)],
  ]
  if (unit.inventory_bucket === 'custody_maintenance' || unit.state === 'scrapped') fields.push(
    ['حالة الصيانة', maintenanceVisitStatusLabel(unit)],
    ['المسؤول / الفني', unit.maintenance_technician?.name || unit.custody_employee?.name || '—'],
    ['تاريخ الدخول', formatVisitDate(unit.maintenance_entered_on)],
    ['تاريخ الخروج', formatVisitDate(unit.maintenance_exited_on)],
    ['رسوم الصيانة', formatMaintenanceAmount(unit.maintenance_amount)],
    ['التشخيص', unit.maintenance_diagnosis?.trim() || '—'],
    ['ملاحظات الصيانة', unit.maintenance_notes?.trim() || '—'],
  )
  fields.push(['ملاحظات الجهاز', unit.notes?.trim() || '—'])
  return fields
}

const FULL_WIDTH_LABELS = new Set(['ملاحظات الجهاز', 'ملاحظات الصيانة', 'التشخيص'])

export function DeviceInformation({ unit, print = false }: { unit: ProductUnit; print?: boolean }) {
  const fields = deviceInformation(unit)
  if (print) return <table className="device-information"><tbody>{fields.map(([label, value]) => (
    <tr key={label}><th scope="row">{label}</th><td><bdi>{value}</bdi></td></tr>
  ))}</tbody></table>
  return <dl className="grid grid-cols-1 gap-x-6 gap-y-2 rounded-lg border border-outline-variant bg-surface-container-low p-3 text-sm sm:grid-cols-2">
    {fields.map(([label, value]) => <div key={label} className={FULL_WIDTH_LABELS.has(label) ? 'sm:col-span-2' : ''}>
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="whitespace-pre-wrap break-words font-medium"><bdi>{value}</bdi></dd>
    </div>)}
  </dl>
}

export function DeviceHistoryTable({ vouchers }: { vouchers: CustodyVoucher[] }) {
  const sorted = [...vouchers].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id - a.id)
  return <table className="device-history w-full text-start text-xs">
    <thead><tr>{['رقم الإذن', 'نوع الحركة', 'التاريخ والوقت', 'الموظف', 'الفرع', 'الملاحظات'].map((label) =>
      <th scope="col" key={label} className="border-b border-outline-variant bg-surface-container-low p-2 text-start font-medium">{label}</th>,
    )}</tr></thead>
    <tbody>{sorted.length ? sorted.map((voucher) => <tr key={voucher.id}>
      {[
        voucher.voucher_number || `#${voucher.id}`,
        voucher.type === 'receipt' ? 'استلام' : voucher.type === 'issuance' ? `صرف — ${voucher.recipient_type === 'customer' ? 'عميل' : voucher.recipient_type === 'employee' ? 'موظف' : '—'}` : voucher.type,
        formatDatetime12hDisplay(voucher.created_at),
        voucher.employee?.name,
        voucher.branch?.name_ar || voucher.branch?.name, voucher.notes,
      ].map((value, index) => <td key={index} className="border-b border-outline-variant p-2 align-top whitespace-pre-wrap break-words"><bdi>{value || '—'}</bdi></td>)}
    </tr>) : <tr><td colSpan={6} className="p-4 text-center">لا يوجد سجل حركة لهذا الجهاز.</td></tr>}</tbody>
  </table>
}

export function DeviceEventsTable({ events }: { events: ProductUnitHistoryEvent[] }) {
  return <table className="device-history w-full text-start text-xs">
    <thead><tr>{['التاريخ', 'الإجراء', 'التفاصيل', 'المنفّذ', 'العقد'].map((label) =>
      <th scope="col" key={label} className="border-b border-outline-variant bg-surface-container-low p-2 text-start font-medium">{label}</th>,
    )}</tr></thead>
    <tbody>{events.length ? events.map((event) => <tr key={event.id}>
      {[
        formatDatetime12hDisplay(event.occurred_at),
        event.title,
        event.details,
        event.actor_name,
        event.invoice_number,
      ].map((value, index) => <td key={index} className="border-b border-outline-variant p-2 align-top whitespace-pre-wrap break-words"><bdi>{value || '—'}</bdi></td>)}
    </tr>) : <tr><td colSpan={5} className="p-4 text-center">لا توجد إجراءات مسجّلة على هذا الجهاز.</td></tr>}</tbody>
  </table>
}

export function DeviceCasesTable({ cases }: { cases: ProductUnitHistoryCase[] }) {
  return <table className="device-history w-full text-start text-xs">
    <thead><tr>{['التاريخ', 'النوع', 'الحالة', 'السبب', 'العقد', 'العميل'].map((label) =>
      <th scope="col" key={label} className="border-b border-outline-variant bg-surface-container-low p-2 text-start font-medium">{label}</th>,
    )}</tr></thead>
    <tbody>{cases.length ? cases.map((item) => <tr key={item.id}>
      {[
        formatDatetime12hDisplay(item.created_at),
        contractCaseTypeLabels[item.case_type] ?? item.case_type,
        contractCaseStatusLabels[item.status] ?? item.status,
        [item.reason, item.notes].filter(Boolean).join('\n') || '—',
        item.sales_invoice?.invoice_number,
        item.sales_invoice?.customer?.name,
      ].map((value, index) => <td key={index} className="border-b border-outline-variant p-2 align-top whitespace-pre-wrap break-words"><bdi>{value || '—'}</bdi></td>)}
    </tr>) : <tr><td colSpan={6} className="p-4 text-center">لا توجد مشاكل مسجّلة على هذا الجهاز.</td></tr>}</tbody>
  </table>
}

export function DeviceReport({ unit, events, cases, companyName, logoUrl, borderUrl, generatedAt }: {
  unit: ProductUnit
  events: ProductUnitHistoryEvent[]
  cases: ProductUnitHistoryCase[]
  companyName?: string
  logoUrl?: string | null
  borderUrl?: string
  generatedAt: string
}) {
  return <article className="device-report" dir="rtl" lang="ar">
    <ContractPrintBorder src={borderUrl} />
    <ContractPrintHeader title="تقرير بيانات وسجل حياة الجهاز" companyName={companyName} logoUrl={logoUrl || undefined} />
    <div className="report-meta"><span>رقم الجهاز: <bdi>{productUnitDisplayCode(unit)}</bdi></span><span>تاريخ إصدار التقرير: <bdi>{generatedAt}</bdi></span></div>
    <h2>بيانات الجهاز</h2><DeviceInformation unit={unit} print />
    <h2>سجل الإجراءات</h2><DeviceEventsTable events={events} />
    <h2>مشاكل الجهاز</h2><DeviceCasesTable cases={cases} />
    <footer className="report-signatures">{['توقيع العميل', 'توقيع الموظف', 'توقيع المسؤول', 'ختم الشركة'].map((label) => <div key={label}><strong>{label}</strong><span>........................</span></div>)}</footer>
  </article>
}
