import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { InstallmentDiscount, PaginatedResponse } from '../../api/types'
import { formatContractMoney } from '../../lib/customerContracts'
import { CaseStageChip, CaseStatusBadge, CaseTypeBadge } from '../contracts/ContractCaseBadges'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { formatRelativeAgeAr, localizeAuditNoteLine } from '../../lib/relativeTimeAr'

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

  const discountsQuery = useQuery({
    queryKey: ['installment-discounts', 'customer-timeline', customerId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<InstallmentDiscount>>('/installment-discounts', {
        params: { customer_id: customerId, per_page: 100 },
      })
      return data.data ?? []
    },
    enabled: Boolean(customerId),
  })

  const rows = query.data ?? []
  const discounts = discountsQuery.data ?? []

  return (
    <section className="mb-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
      <h2 className="mb-sm text-lg font-semibold">سجل المشاكل والإجراءات والخصومات عبر كل العقود</h2>

      {(query.isLoading || discountsQuery.isLoading) && (
        <p className="text-sm text-on-surface-variant">جاري تحميل سجل العميل...</p>
      )}
      {query.isError && <p className="text-sm text-error">{getErrorMessage(query.error)}</p>}

      {!query.isLoading && !query.isError && rows.length === 0 && discounts.length === 0 && (
        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm text-sm text-on-surface-variant">
          لا توجد مشاكل أو إجراءات استبدال/استرجاع أو خصومات مسجلة لهذا العميل.
        </div>
      )}

      {(rows.length > 0 || discounts.length > 0) && (
        <ol className="space-y-sm">
          {discounts.map((d) => {
            const isReversed = Boolean(d.reversed_at)
            const exactDate = d.created_at ? formatDatetime12hDisplay(d.created_at) : ''
            return (
              <li
                key={`discount-${d.id}`}
                className={`rounded-xl border p-sm text-sm ${
                  isReversed
                    ? 'border-outline-variant/70 bg-surface-container-low/20 opacity-80'
                    : 'border-amber-200 bg-amber-50/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                      خصم قسط (غير نقدي)
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        isReversed ? 'bg-slate-200 text-slate-800' : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {isReversed ? 'معكوس' : 'مطبق'}
                    </span>
                    <span className="font-semibold tabular-nums text-amber-900">
                      {formatContractMoney(Number(d.amount))}
                      {d.discount_type === 'percent' && d.discount_percent
                        ? ` (${Number(d.discount_percent)}%)`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
                    <span title={exactDate || undefined}>{formatRelativeAgeAr(d.created_at)}</span>
                    {d.sales_invoice?.id ? (
                      <Link
                        to={`/contracts/${d.sales_invoice.id}?tab=installments`}
                        dir="ltr"
                        className="font-semibold tabular-nums text-primary hover:underline"
                      >
                        {d.sales_invoice.invoice_number}
                      </Link>
                    ) : null}
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-md gap-y-1 text-[13px] text-on-surface-variant">
                  <span>
                    القسط: <strong className="tabular-nums text-on-surface">#{d.installment_item?.sequence ?? d.installment_item_id}</strong>
                  </span>
                  <span>
                    المتبقي: <span className="tabular-nums">{formatContractMoney(Number(d.remaining_before))}</span>
                    {' ← '}
                    <strong className="tabular-nums text-on-surface">{formatContractMoney(Number(d.remaining_after))}</strong>
                  </span>
                  <span>
                    المدير: <strong className="text-on-surface">{d.created_by_user?.name ?? 'غير مسجل'}</strong>
                  </span>
                  <span>
                    السبب: <strong className="text-on-surface">{d.reason}</strong>
                  </span>
                </div>
                {isReversed ? (
                  <p className="mt-1 text-xs text-error">
                    أُلغي بواسطة {d.reversed_by_user?.name ?? 'غير مسجل'}
                    {d.reversed_at ? ` · ${formatDatetime12hDisplay(d.reversed_at)}` : ''}
                    {d.reversal_reason ? ` — ${d.reversal_reason}` : ''}
                  </p>
                ) : null}
              </li>
            )
          })}
          {rows.map((c) => {
            const debt = money(c.device_debt_amount)
            const disb = money(c.disbursement_amount)
            const collect = money(c.debt_collection_amount)
            const isOpen = c.status === 'open' || c.status === 'in_progress'
            const exactDate = c.created_at ? formatDatetime12hDisplay(c.created_at) : ''
            return (
              <li
                key={c.id}
                className={`rounded-xl border p-sm text-sm ${
                  isOpen
                    ? 'border-amber-300 bg-amber-50/30'
                    : 'border-outline-variant/70 bg-surface-container-low/20'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CaseTypeBadge caseType={c.case_type} />
                    <CaseStageChip stage={c.execution_stage} createdAt={c.created_at} status={c.status} />
                    <CaseStatusBadge status={c.status} />
                    {c.sub_reason ? (
                      <span className="rounded bg-surface-container-high px-2 py-0.5 text-xs font-semibold text-on-surface">
                        {c.sub_reason}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 text-[13px] text-on-surface-variant">
                    <span title={exactDate || undefined}>{formatRelativeAgeAr(c.created_at)}</span>
                    {c.sales_invoice?.id ? (
                      <Link
                        to={`/contracts/${c.sales_invoice.id}`}
                        dir="ltr"
                        className="font-semibold tabular-nums text-primary hover:underline"
                      >
                        {c.sales_invoice.invoice_number}
                      </Link>
                    ) : null}
                  </div>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-md gap-y-1 text-[13px] text-on-surface-variant">
                  <span>المنشئ: <strong className="text-on-surface">{c.opened_by_user?.name || 'غير مسجل'}</strong></span>
                  {c.reason ? <span>السبب: <strong className="text-on-surface">{localizeAuditNoteLine(c.reason)}</strong></span> : null}
                  {c.device_exchange?.old_serial || c.device_exchange?.new_serial ? (
                    <span>
                      من سيريال: <span dir="ltr" className="tabular-nums text-on-surface">{c.device_exchange.old_serial || '—'}</span>
                      {' إلى سيريال: '}
                      <span dir="ltr" className="tabular-nums text-on-surface">{c.device_exchange.new_serial || '—'}</span>
                    </span>
                  ) : null}
                  {debt ? <span className="tabular-nums">مديونية: {debt}</span> : null}
                  {disb ? <span className="tabular-nums text-emerald-800">صرف: {disb}</span> : null}
                  {collect ? <span className="tabular-nums text-red-800">تحصيل: {collect}</span> : null}
                </div>

                {c.notes ? (
                  <p className="mt-1.5 whitespace-pre-line text-[13px] text-on-surface-variant">
                    {localizeAuditNoteLine(c.notes)}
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
