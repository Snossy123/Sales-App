import { Link } from 'react-router-dom'
import type { ProductUnitHistoryCase } from '../../api/types'
import { AsyncState } from '../AsyncState'
import { StatusBadge } from '../StatusBadge'
import { contractCaseStatusLabels, contractCaseTypeLabels } from '../../lib/contractStatus'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'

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
  const visibleCases =
    salesInvoiceId != null
      ? cases.filter((item) => !item.sales_invoice?.id || item.sales_invoice.id === salesInvoiceId)
      : cases

  return (
    <AsyncState isLoading={isLoading} isError={isError} error={error}>
      <div className="space-y-3">
        {problemReason && (
          <div className="rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm">
            <span className="font-medium text-error">سبب المشكلة الحالي: </span>
            {problemReason}
          </div>
        )}
        {visibleCases.length === 0 ? (
          <p className="rounded-lg border border-outline-variant p-4 text-center text-sm text-on-surface-variant">
            لا توجد مشاكل مسجّلة على جهاز هذا العقد.
          </p>
        ) : (
          <ul className="space-y-2">
            {visibleCases.map((item) => {
              const prelimHours =
                item.execution_stage === 'preliminary' && item.created_at
                  ? Math.floor((Date.now() - new Date(item.created_at).getTime()) / 36e5)
                  : null
              return (
              <li key={item.id} className="rounded-lg border border-outline-variant bg-surface-container-low p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{contractCaseTypeLabels[item.case_type] ?? item.case_type}</strong>
                    {item.execution_stage === 'preliminary' ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                        مبدئي{prelimHours != null ? ` (${prelimHours} س)` : ''}
                      </span>
                    ) : item.execution_stage === 'cancelled' ? (
                      <span className="rounded bg-surface-container px-2 py-0.5 text-xs text-on-surface-variant">
                        ملغي
                      </span>
                    ) : (
                      <span className="rounded bg-surface-container px-2 py-0.5 text-xs text-on-surface-variant">
                        نهائي
                      </span>
                    )}
                    {prelimHours != null && prelimHours >= 48 ? (
                      <span className="rounded bg-error-container/40 px-2 py-0.5 text-[11px] font-medium text-error">
                        تجاوز 48 ساعة
                      </span>
                    ) : null}
                    {item.sub_reason ? (
                      <span className="rounded bg-surface-container px-2 py-0.5 text-xs">
                        {item.sub_reason}
                      </span>
                    ) : null}
                  </div>
                  <StatusBadge
                    status={item.status}
                    label={contractCaseStatusLabels[item.status] ?? item.status}
                  />
                </div>
                {item.reason && <p className="mt-1 whitespace-pre-wrap break-words">{item.reason}</p>}
                {item.notes && <p className="mt-1 whitespace-pre-wrap break-words text-on-surface-variant">{item.notes}</p>}
                <div className="mt-1 flex flex-wrap gap-3 text-xs text-on-surface-variant">
                  {item.serial_number && <span>السيريال: {item.serial_number}</span>}
                  <span>فُتحت: {formatDatetime12hDisplay(item.created_at)}</span>
                  {item.completed_at && <span>اكتملت: {formatDatetime12hDisplay(item.completed_at)}</span>}
                  {item.opened_by?.name && <span>بواسطة: {item.opened_by.name}</span>}
                  {item.completed_by?.name && <span>أغلقها: {item.completed_by.name}</span>}
                  {item.device_exchange?.old_serial && <span>السيريال القديم: {item.device_exchange.old_serial}</span>}
                  {item.device_exchange?.new_serial && <span>السيريال الجديد: {item.device_exchange.new_serial}</span>}
                  {item.sales_invoice?.id && (
                    <Link to={`/contracts/${item.sales_invoice.id}`} className="font-semibold text-primary underline underline-offset-2">
                      {item.sales_invoice.invoice_number || `عقد #${item.sales_invoice.id}`}
                    </Link>
                  )}
                  {canRevert && item.execution_stage !== 'preliminary' && item.execution_stage !== 'cancelled' && REVERTIBLE.has(item.status) && onRevert ? (
                    <button
                      type="button"
                      className="font-semibold text-error underline underline-offset-2 disabled:opacity-50"
                      disabled={reverting}
                      onClick={() => {
                        onRevert(item.id)
                      }}
                    >
                      إرجاع الحالة
                    </button>
                  ) : null}
                </div>
              </li>
              )
            })}
          </ul>
        )}
      </div>
    </AsyncState>
  )
}
