import { useAuthStore } from '../../stores/authStore'
import { contractReviewPermissions } from '../../lib/contractReviewPermissions'
import type { ReactNode } from 'react'
import type { SalesInvoice } from '../../api/types'
import {
  cashReviewRows,
  contractSourceLabel,
  fmtContractMoney,
  invoiceContractSummary,
} from '../../lib/contractFields'
import { reconcileContractLedger } from '../../lib/customerContracts'
import { reviewStatusForBadge, reviewStatusLabel } from '../../lib/sales'
import { Icon } from '../Icon'
import { StatusBadge } from '../StatusBadge'

interface ContractReviewDecisionPanelProps {
  invoice: SalesInvoice
  hideChecklistSummary?: boolean
  children?: ReactNode
}

function ReviewChecklistStatusRow({
  checked,
  warn = false,
  checkedLabel,
  uncheckedLabel,
}: {
  checked: boolean
  warn?: boolean
  checkedLabel: string
  uncheckedLabel: string
}) {
  return (
    <div
      className={`flex items-center gap-xs rounded-lg border px-sm py-2 text-[13px] font-medium ${
        checked
          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
          : warn
            ? 'border-amber-300 bg-amber-50 text-amber-950'
            : 'border-outline-variant/70 bg-surface-container-low text-on-surface-variant'
      }`}
    >
      <Icon
        name={checked ? 'check_circle' : warn ? 'warning' : 'cancel'}
        size={16}
        filled={checked}
        className="shrink-0"
      />
      <span>{checked ? checkedLabel : uncheckedLabel}</span>
    </div>
  )
}

export function ContractReviewDecisionPanel({
  invoice,
  hideChecklistSummary = false,
  children,
}: ContractReviewDecisionPanelProps) {
  const user = useAuthStore((state) => state.user)
  if (!contractReviewPermissions(user).canView) return null

  const summary = invoiceContractSummary(invoice)
  const ledger = reconcileContractLedger(invoice)
  const isInstallment = invoice.payment_term === 'installment'
  const cashRows = cashReviewRows(invoice)

  return (
    <aside className="flex flex-col gap-md lg:sticky lg:top-4 lg:self-start">
      <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
        <div className="border-b border-outline-variant/60 bg-primary px-sm py-sm text-on-primary sm:px-md">
          <h2 className="text-[15px] font-extrabold">قرار المراجعة</h2>
          <p className="mt-0.5 text-[12px] opacity-90">
            {invoice.invoice_number ? `${invoice.invoice_number} · ` : ''}
            {invoice.customer?.name ?? '—'}
          </p>
        </div>

        <div className="space-y-sm px-sm py-sm text-sm sm:px-md">
          {summary.lineCount > 0 ? (
            <div className="flex items-start justify-between gap-sm tabular-nums">
              <span className="text-on-surface-variant">
                الأجهزة ({summary.lineCount})
              </span>
              <span className="shrink-0 whitespace-nowrap font-medium text-on-surface">
                {fmtContractMoney(summary.devicesSubtotal)}
              </span>
            </div>
          ) : null}

          {summary.feeNet > 0 ? (
            <div className="flex items-start justify-between gap-sm tabular-nums">
              <span className="text-on-surface-variant">التركيب</span>
              <span className="shrink-0 whitespace-nowrap font-medium text-on-surface">
                {fmtContractMoney(summary.feeNet)}
              </span>
            </div>
          ) : null}

          {summary.transportationFee > 0 ? (
            <div className="flex items-start justify-between gap-sm tabular-nums">
              <span className="text-on-surface-variant">التنقلات (خارج التعاقد)</span>
              <span className="shrink-0 whitespace-nowrap font-medium text-on-surface">
                {fmtContractMoney(summary.transportationFee)}
              </span>
            </div>
          ) : null}

          {summary.serviceLineCount > 0 ? (
            <div className="flex items-start justify-between gap-sm tabular-nums">
              <span className="text-on-surface-variant">
                الخدمات ({summary.serviceLineCount})
              </span>
              <span className="shrink-0 whitespace-nowrap font-medium text-on-surface">
                {fmtContractMoney(summary.servicesSubtotal)}
              </span>
            </div>
          ) : null}

          {cashRows.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-sm tabular-nums">
              <span className="text-on-surface-variant">{row.label}</span>
              <span className="shrink-0 whitespace-nowrap font-medium text-on-surface">
                {row.value}
              </span>
            </div>
          ))}

          {isInstallment ? (
            <>
              <div className="flex items-start justify-between gap-sm tabular-nums">
                <span className="text-on-surface-variant">مسدد مؤكد</span>
                <span className="shrink-0 whitespace-nowrap font-medium text-on-surface">
                  {fmtContractMoney(ledger.confirmedInstallmentPaid)}
                </span>
              </div>
              <div className="rounded-lg border border-tertiary/30 bg-tertiary/10 px-sm py-sm">
                <div className="flex items-center justify-between gap-sm tabular-nums">
                  <span className="font-medium text-on-surface">متبقي مؤكد</span>
                  <span className="whitespace-nowrap text-base font-extrabold text-on-surface">
                    {fmtContractMoney(ledger.confirmedOutstanding)}
                  </span>
                </div>
              </div>
              <div className="flex items-start justify-between gap-sm tabular-nums">
                <span className="text-on-surface-variant">متأخر مؤكد</span>
                <span className="shrink-0 whitespace-nowrap font-medium text-on-surface">
                  {fmtContractMoney(ledger.confirmedOverdue)}
                </span>
              </div>
            </>
          ) : null}

          <div className="border-t border-outline-variant/60 pt-sm">
            <div className="flex items-center justify-between gap-sm tabular-nums">
              <span className="font-bold text-on-surface">صافي التعاقد</span>
              <span className="whitespace-nowrap text-lg font-extrabold text-on-surface">
                {fmtContractMoney(summary.contractAmount)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-xs pt-xs">
            {invoice.payment_status ? (
              <StatusBadge status={invoice.payment_status} />
            ) : null}
            <StatusBadge
              status={reviewStatusForBadge(invoice.review_status)}
              label={reviewStatusLabel(invoice.review_status)}
            />
          </div>
        </div>

        {!hideChecklistSummary ? (
          <div className="space-y-xs border-t border-outline-variant/60 px-sm py-sm sm:px-md">
            <ReviewChecklistStatusRow
              checked={Boolean(invoice.customer_data_reviewed)}
              checkedLabel="تم مراجعة بيانات العميل"
              uncheckedLabel="لم تتم مراجعة بيانات العميل"
            />
            <ReviewChecklistStatusRow
              checked={Boolean(invoice.customer_app_password_updated)}
              warn={!invoice.customer_app_password_updated && invoice.contract_status !== 'returned' && invoice.contract_status !== 'cancelled'}
              checkedLabel="تم تغيير كلمة مرور التطبيق للعميل"
              uncheckedLabel="تنبيه: كلمة مرور التطبيق لم تُحدّث بعد"
            />
          </div>
        ) : null}

        {children ? (
          <div className="space-y-sm border-t border-outline-variant/60 px-sm py-sm sm:px-md">
            {children}
          </div>
        ) : null}

        <p className="border-t border-outline-variant/60 px-sm py-sm text-[11px] leading-relaxed text-on-surface-variant sm:px-md">
          المصدر: {contractSourceLabel(invoice)}. أي قرار يُسجَّل مع الوقت والمستخدم.
        </p>
      </div>
    </aside>
  )
}
