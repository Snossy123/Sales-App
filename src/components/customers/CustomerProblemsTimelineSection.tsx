import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { PaginatedResponse } from '../../api/types'
import { StatusBadge } from '../StatusBadge'
import { contractCaseStatusLabels, contractCaseTypeLabels } from '../../lib/contractStatus'
import { formatInvoiceDate } from '../../lib/sales'

interface CustomerCaseRow {
  id: number
  case_type: string
  status: string
  execution_stage?: string | null
  reason?: string | null
  sub_reason?: string | null
  notes?: string | null
  device_debt_amount?: string | number | null
  disbursement_amount?: string | number | null
  debt_collection_amount?: string | number | null
  created_at?: string | null
  completed_at?: string | null
  opened_by_user?: { id: number; name: string } | null
  completed_by_user?: { id: number; name: string } | null
  sales_invoice?: { id: number; invoice_number: string } | null
  device_exchange?: { old_serial?: string | null; new_serial?: string | null } | null
}

function money(val?: string | number | null) {
  if (val == null || val === '') return null
  const num = Number(val)
  if (Number.isNaN(num) || num <= 0) return null
  return num.toLocaleString('ar-EG', { numberingSystem: 'latn' }) + ' ج.م'
}

export function CustomerProblemsTimelineSection({ customerId }: { customerId: number }) {
  const query = useQuery({
    queryKey: ['contract-cases', 'customer-timeline', customerId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<CustomerCaseRow>>('/contract-cases', {
        params: { customer_id: customerId, per_page: 100 },
      })
      return data.data ?? []
    },
    enabled: Boolean(customerId),
  })

  const rows = query.data ?? []

  return (
    <section className="mb-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
      <h2 className="mb-sm text-lg font-semibold">سجل المشاكل والإجراءات عبر كل العقود</h2>

      {query.isLoading && <p className="text-sm text-on-surface-variant">جاري تحميل سجل المشاكل...</p>}
      {query.isError && <p className="text-sm text-error">{getErrorMessage(query.error)}</p>}

      {!query.isLoading && !query.isError && rows.length === 0 && (
        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm text-sm text-on-surface-variant">
          لا توجد مشاكل أو إجراءات استبدال/استرجاع مسجلة لهذا العميل.
        </div>
      )}

      {rows.length > 0 && (
        <ol className="space-y-sm">
          {rows.map((c) => {
            const debt = money(c.device_debt_amount)
            const disb = money(c.disbursement_amount)
            const collect = money(c.debt_collection_amount)
            const prelimHours =
              c.execution_stage === 'preliminary' && c.created_at
                ? Math.floor((Date.now() - new Date(c.created_at).getTime()) / 36e5)
                : null
            return (
              <li
                key={c.id}
                className="rounded-lg border border-outline-variant/70 bg-surface-container-low/20 p-sm text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {contractCaseTypeLabels[c.case_type] ?? c.case_type}
                    </span>
                    {c.execution_stage === 'preliminary' ? (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                        مبدئي{prelimHours != null ? ` (${prelimHours} س)` : ''}
                      </span>
                    ) : c.execution_stage === 'cancelled' ? (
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
                    <StatusBadge
                      status={c.status}
                      label={contractCaseStatusLabels[c.status] ?? c.status}
                    />
                    {c.sub_reason ? (
                      <span className="rounded bg-surface-container px-2 py-0.5 text-xs">
                        {c.sub_reason}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                    <span>{c.created_at ? formatInvoiceDate(c.created_at) : '—'}</span>
                    {c.sales_invoice?.id ? (
                      <Link
                        to={`/contracts/${c.sales_invoice.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {c.sales_invoice.invoice_number}
                      </Link>
                    ) : null}
                  </div>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-x-md gap-y-1 text-xs text-on-surface-variant">
                  <span>حوّلها: <strong className="text-on-surface">{c.opened_by_user?.name || 'غير مسجل'}</strong></span>
                  {c.reason ? <span>السبب: {c.reason}</span> : null}
                  {c.device_exchange?.old_serial || c.device_exchange?.new_serial ? (
                    <span dir="ltr">
                      {c.device_exchange.old_serial || '—'} ← {c.device_exchange.new_serial || '—'}
                    </span>
                  ) : null}
                  {debt ? <span>مديونية الجهاز: {debt}</span> : null}
                  {disb ? <span>أمر صرف: {disb}</span> : null}
                  {collect ? <span>تحصيل فرق: {collect}</span> : null}
                </div>

                {c.notes ? (
                  <p className="mt-1 whitespace-pre-line text-xs text-on-surface-variant">
                    {c.notes}
                  </p>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
