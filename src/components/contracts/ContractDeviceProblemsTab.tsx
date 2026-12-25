import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ProductUnitHistoryCase } from '../../api/types'
import { AsyncState } from '../AsyncState'
import { CopyableText } from '../CopyableText'
import { CaseStageChip, CaseStatusBadge, CaseTypeBadge } from './ContractCaseBadges'
import { MAINTENANCE_STATUS_LABELS } from '../../lib/inventoryBuckets'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { formatRelativeAgeAr, localizeAuditNoteLine } from '../../lib/relativeTimeAr'

const REVERTIBLE = new Set(['open', 'in_progress', 'completed'])

interface ContractDeviceProblemsTabProps {
  salesInvoiceId?: number
  cases: ProductUnitHistoryCase[]
  problemReason?: string | null
  isLoading?: boolean
  isError?: boolean
  error?: unknown
  canRevert?: boolean
  reverting?: boolean
  onRevert?: (caseId: number) => void
}

export function ContractDeviceProblemsTab({
  salesInvoiceId,
  cases,
  problemReason,
  isLoading = false,
  isError = false,
  error = null,
  canRevert = false,
  reverting = false,
  onRevert,
}: ContractDeviceProblemsTabProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const visibleCases =
    salesInvoiceId != null
      ? cases.filter((item) => !item.sales_invoice?.id || item.sales_invoice.id === salesInvoiceId)
      : cases

  return (
    <AsyncState isLoading={isLoading} isError={isError} error={error}>
      <div className="space-y-3">
        {problemReason ? (
          <p className="rounded-lg border border-outline-variant/60 bg-surface-container-low px-sm py-2 text-[13px] text-on-surface-variant">
            ملخص السبب المسجل: <strong className="text-on-surface">{localizeAuditNoteLine(problemReason)}</strong>
          </p>
        ) : null}
        {visibleCases.length === 0 ? (
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 text-center text-sm text-on-surface-variant">
            لا توجد مشاكل مسجّلة على جهاز هذا العقد.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {visibleCases.map((item) => {
              const isOpen = item.status === 'open' || item.status === 'in_progress'
              const isExpanded = expandedId === item.id || isOpen
              const exactOpened = item.created_at ? formatDatetime12hDisplay(item.created_at) : ''
              const exactCompleted = item.completed_at ? formatDatetime12hDisplay(item.completed_at) : ''

              return (
                <li
                  key={item.id}
                  className={`rounded-xl border p-3.5 text-sm transition-colors ${
                    isOpen
                      ? 'border-amber-300 bg-amber-50/30'
                      : 'border-outline-variant bg-surface-container-lowest'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CaseTypeBadge caseType={item.case_type} />
                      <CaseStageChip
                        stage={item.execution_stage}
                        createdAt={item.created_at}
                        status={item.status}
                      />
                      {item.sub_reason ? (
                        <span className="rounded bg-surface-container-high px-2 py-0.5 text-xs font-semibold text-on-surface">
                          {item.sub_reason}
                        </span>
                      ) : null}
                      <span
                        className="text-[13px] text-on-surface-variant"
                        title={exactOpened || undefined}
                      >
                        {formatRelativeAgeAr(item.created_at)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <CaseStatusBadge status={item.status} />
                      {!isOpen ? (
                        <button
                          type="button"
                          onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
                          className="rounded-md border border-outline-variant px-2 py-0.5 text-xs font-medium text-on-surface hover:bg-surface-container"
                        >
                          {isExpanded ? 'إخفاء التفاصيل' : 'التفاصيل'}
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {item.reason ? (
                    <p className="mt-2 whitespace-pre-wrap break-words text-[13px] font-medium text-on-surface">
                      {localizeAuditNoteLine(item.reason)}
                    </p>
                  ) : null}

                  {isExpanded ? (
                    <div className="mt-2 space-y-2 border-t border-outline-variant/50 pt-2 text-[13px]">
                      {item.notes ? (
                        <p className="whitespace-pre-line break-words text-on-surface-variant">
                          {localizeAuditNoteLine(item.notes)}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-on-surface-variant">
                        {item.serial_number ? (
                          <span>
                            السيريال: <CopyableText value={item.serial_number} label="السيريال" />
                          </span>
                        ) : null}
                        <span>فُتحت: <strong className="text-on-surface">{exactOpened || '—'}</strong></span>
                        {item.opened_by?.name ? (
                          <span>بواسطة: <strong className="text-on-surface">{item.opened_by.name}</strong></span>
                        ) : null}
                        {exactCompleted ? (
                          <span>أُغلقت: <strong className="text-on-surface">{exactCompleted}</strong></span>
                        ) : null}
                        {item.completed_by?.name ? (
                          <span>بواسطة: <strong className="text-on-surface">{item.completed_by.name}</strong></span>
                        ) : null}
                        {item.device_exchange?.old_serial || item.device_exchange?.new_serial ? (
                          <span>
                            من سيريال: <span dir="ltr" className="tabular-nums text-on-surface">{item.device_exchange.old_serial || '—'}</span>
                            {' إلى سيريال: '}
                            <span dir="ltr" className="tabular-nums text-on-surface">{item.device_exchange.new_serial || '—'}</span>
                          </span>
                        ) : null}
                        {item.maintenance_unit?.maintenance_status ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                            الصيانة: {MAINTENANCE_STATUS_LABELS[item.maintenance_unit.maintenance_status] ?? item.maintenance_unit.maintenance_status}
                          </span>
                        ) : null}
                        {item.maintenance_task ? (
                          <span className="text-xs text-on-surface-variant">
                            مهمة صيانة{' '}
                            <span dir="ltr" className="font-semibold tabular-nums text-on-surface">
                              #{item.maintenance_task.id}
                            </span>
                            {item.maintenance_task.employee_name ? ` (${item.maintenance_task.employee_name})` : ''}
                          </span>
                        ) : null}
                        <span className="text-xs text-on-surface-variant">
                          سجل <span dir="ltr" className="tabular-nums">#{item.id}</span>
                        </span>
                        {item.sales_invoice?.id && salesInvoiceId !== item.sales_invoice.id ? (
                          <Link
                            to={`/contracts/${item.sales_invoice.id}`}
                            dir="ltr"
                            className="font-semibold text-primary underline underline-offset-2"
                          >
                            {item.sales_invoice.invoice_number || `#${item.sales_invoice.id}`}
                          </Link>
                        ) : null}
                      </div>

                      {canRevert && item.execution_stage !== 'preliminary' && item.execution_stage !== 'cancelled' && REVERTIBLE.has(item.status) && onRevert ? (
                        <div className="pt-1">
                          <button
                            type="button"
                            className="rounded-lg border border-error/40 bg-error/5 px-3 py-1 text-xs font-semibold text-error hover:bg-error/10 disabled:opacity-50"
                            disabled={reverting}
                            onClick={() => onRevert(item.id)}
                          >
                            إرجاع الحالة
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </AsyncState>
  )
}
