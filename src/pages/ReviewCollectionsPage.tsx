import { useBranchFilterOptions } from '../hooks/useBranchFilterOptions'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { Pagination } from '../components/Pagination'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { FilterBar } from '../components/FilterBar'
import { SalesPageShell } from '../components/SalesPageShell'
import { StatusBadge } from '../components/StatusBadge'
import { getErrorMessage } from '../lib/errors'
import { getListScopeQueryKey, mergeScopedListParams } from '../lib/dataScope'
import { userHasPermission } from '../lib/access'
import {
  collectionSourceTagClass,
  extractTransferDetail,
  paymentMethodLabels,
  type PaymentTransferDetail,
} from '../lib/paymentSources'
import { formatMoney } from '../lib/theme'
import { useAuthStore } from '../stores/authStore'
import { collectionStatusLabels } from '../lib/collectionHelpers'

interface InstallmentSummary {
  sequence: number
  total_count: number
  amount: number
  paid_amount: number
  due_date?: string | null
  status: string
}

interface LatestActivity {
  type: 'payment' | 'follow_up' | 'action'
  label: string
  at?: string | null
  by?: string | null
}

interface PasswordChangeCheck {
  required: boolean
  checked: boolean
  action_id: number | null
  cancelled_at: string | null
  cancelled_by: string | null
}

interface CollectionReviewRow {
  id: number
  invoice_number: string
  customer?: { name?: string; phone?: string }
  branch?: { name?: string }
  action_branch?: { name?: string; name_ar?: string } | null
  collection_review_status: string | null
  collection_reviewed_at?: string | null
  password_change_check?: PasswordChangeCheck
  total_collected: number
  latest_activity?: LatestActivity | null
  payment_sources?: string[]
  payment_methods?: string[]
  transfer_details?: PaymentTransferDetail[]
  source_label?: string | null
  source_labels?: string[]
  installment_summary?: InstallmentSummary | null
  payment_term?: string
}

interface CollectionDetailResponse {
  id: number
  invoice_number: string
  collection_review_status?: string | null
  collection_reviewed_at?: string | null
  collection_review_notes?: string | null
  password_change_check?: PasswordChangeCheck
  customer?: { name?: string; phone?: string }
  branch?: { name?: string; name_ar?: string }
  collection_reviewer?: { name?: string } | null
  installment_items?: Array<{
    id: number
    sequence: number
    due_date?: string | null
    amount: number
    paid_amount?: number
    status: string
  }>
  payment_transactions?: Array<{
    id: number
    amount: number
    payment_method?: string | null
    paid_at?: string | null
    sender_transfer_number?: string | null
    account_number?: string | null
    beneficiary_name?: string | null
    bank_name?: string | null
    collection_payment_account?: {
      id?: number
      phone?: string | null
      account_number?: string | null
      beneficiary_name?: string | null
      bank_name?: string | null
    } | null
    user?: { name?: string } | null
  }>
  collection_follow_ups?: Array<{
    id: number
    sales_invoice_id?: number
    installment_item_id?: number | null
    installment_sequence?: number | null
    invoice_number?: string | null
    user_id?: number | null
    user_name?: string | null
    collection_status?: string | null
    collection_status_label?: string | null
    collection_reminder_at?: string | null
    collection_notes?: string | null
    created_at?: string | null
  }>
  collection_actions?: Array<{
    id: number
    action_type?: string | null
    notes?: string | null
    created_at?: string | null
    performer?: { name?: string } | null
  }>
}

const COLLECTION_CATEGORIES = [
  { key: 'postponed', label: 'تأجيلات' },
  { key: 'paid', label: 'تم الدفع اليوم' },
] as const

type CollectionCategory = typeof COLLECTION_CATEGORIES[number]['key']
interface CollectionReviewResponse {
  data: CollectionReviewRow[]
  current_page: number
  last_page: number
  total: number
  collection_stats: Record<CollectionCategory, number>
}

const STATUS_OPTIONS = [
  { value: 'pending', label: 'بانتظار المراجعة' },
  { value: 'reviewed', label: 'تمت المراجعة' },
  { value: 'all', label: 'كل حالات المراجعة' },
]

const ACTIVITY_TYPE_OPTIONS = [
  { value: 'all', label: 'كل الإجراءات' },
  { value: 'payment', label: 'تحصيل / دفع' },
  { value: 'follow_up', label: 'متابعة تحصيل' },
  { value: 'action', label: 'إجراء تحصيل' },
]

function formatActivityTime(iso?: string | null) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function TransferDetailLines({ detail }: { detail: PaymentTransferDetail }) {
  const recipientParts = [detail.beneficiary_name, detail.bank_name].filter(Boolean)
  return (
    <div className="space-y-0.5 text-xs">
      {detail.sender_transfer_number && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-on-surface-variant">من:</span>
          <span dir="ltr" className="font-medium text-on-surface tabular-nums">
            {detail.sender_transfer_number}
          </span>
        </div>
      )}
      {(detail.account_number || recipientParts.length > 0) && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-on-surface-variant">إلى:</span>
          {detail.account_number && (
            <span dir="ltr" className="font-medium text-on-surface tabular-nums">
              {detail.account_number}
            </span>
          )}
          {recipientParts.length > 0 && (
            <span className="text-on-surface-variant">
              ({recipientParts.join(' — ')})
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function todayDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
}

export function ReviewCollectionsPage() {
  const branchOptions = useBranchFilterOptions()
  const [branchFilter, setBranchFilter] = useState('')
  const user = useAuthStore((s) => s.user)
  const canConfirm = userHasPermission(user, 'review.confirm_collections')
  const queryClient = useQueryClient()
  const listScopeKey = getListScopeQueryKey(user)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('pending')
  const [activityTypeFilter, setActivityTypeFilter] = useState('all')
  const [category, setCategory] = useState<CollectionCategory | ''>('')
  const [date, setDate] = useState(todayDate)
  const [page, setPage] = useState(1)
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null)
  const [confirmNotes, setConfirmNotes] = useState('')
  const [passwordChangeChecked, setPasswordChangeChecked] = useState(false)
  const [confirmingId, setConfirmingId] = useState<number | null>(null)
  const debouncedSearch = useDebouncedValue(search, 300)
  const filterKey = JSON.stringify([listScopeKey, statusFilter, activityTypeFilter, branchFilter, category, debouncedSearch, date])
  const [previousFilterKey, setPreviousFilterKey] = useState(filterKey)
  if (previousFilterKey !== filterKey) {
    setPreviousFilterKey(filterKey)
    setPage(1)
  }

  const query = useQuery({
    queryKey: ['review-collections', listScopeKey, statusFilter, activityTypeFilter, branchFilter, category, debouncedSearch, date, page],
    queryFn: async () => {
      const params = mergeScopedListParams(user, {
        date: date || undefined,
        per_page: 10,
        page,
        search: debouncedSearch.trim() || undefined,
        collection_category: category || undefined,
        ...(activityTypeFilter !== 'all' ? { activity_type: activityTypeFilter } : {}),
        ...(branchFilter ? { action_branch_id: branchFilter } : {}),
        ...(statusFilter ? { collection_review_status: statusFilter } : {}),
      })
      const { data } = await api.get<CollectionReviewResponse>('/review/collections', { params })
      return data
    },
    enabled: Boolean(user),
  })

  const detailQuery = useQuery({
    queryKey: ['review-collection-detail', selectedInvoiceId],
    queryFn: async () => {
      const { data } = await api.get<CollectionDetailResponse>(`/review/collections/${selectedInvoiceId}`)
      return data
    },
    enabled: Boolean(selectedInvoiceId),
  })

  const confirmMutation = useMutation({
    mutationFn: async ({ id, notes, passwordChangeChecked }: { id: number; notes?: string; passwordChangeChecked?: boolean }) => {
      setConfirmingId(id)
      const { data } = await api.post(`/review/collections/${id}/confirm`, {
        notes: notes?.trim() || undefined,
        password_change_checked: passwordChangeChecked || undefined,
      })
      return data
    },
    onSuccess: () => {
      setConfirmNotes('')
      setPasswordChangeChecked(false)
      setConfirmingId(null)
      queryClient.invalidateQueries({ queryKey: ['review-collections'] })
      if (selectedInvoiceId) {
        queryClient.invalidateQueries({ queryKey: ['review-collection-detail', selectedInvoiceId] })
      }
    },
    onError: () => {
      setConfirmingId(null)
    },
  })

  const columns = [
      {
        key: 'invoice_number',
        header: 'رقم العقد',
        render: (row: CollectionReviewRow) => (
          <Link to={`/contracts/${row.id}`} className="font-medium text-primary hover:underline">
            {row.invoice_number}
          </Link>
        ),
      },
      {
        key: 'customer',
        header: 'العميل',
        render: (row: CollectionReviewRow) => (
          <div>
            <div className="font-medium">{row.customer?.name ?? '—'}</div>
            <div className="text-xs text-on-surface-variant">{row.customer?.phone ?? ''}</div>
          </div>
        ),
      },
      {
        key: 'latest_activity',
        header: 'نوع الإجراء',
        render: (row: CollectionReviewRow) => {
          const activity = row.latest_activity
          const labels = row.source_labels && row.source_labels.length > 0 ? row.source_labels : []
          if (!activity && labels.length === 0) return '—'

          return (
            <div className="space-y-1">
              {activity ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${collectionSourceTagClass(activity.label)}`}>
                    {activity.label}
                  </span>
                  {activity.by && (
                    <span className="text-xs text-on-surface-variant">بواسطة {activity.by}</span>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {labels.map((label) => (
                    <span key={label} className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${collectionSourceTagClass(label)}`}>
                      {label}
                    </span>
                  ))}
                </div>
              )}
              {row.installment_summary && (
                <div className="text-xs text-on-surface-variant">
                  القسط #{row.installment_summary.sequence} من {row.installment_summary.total_count}
                </div>
              )}
            </div>
          )
        },
      },
      {
        key: 'activity_at',
        header: 'تاريخ النشاط',
        render: (row: CollectionReviewRow) => (
          <span className="text-xs text-on-surface-variant tabular-nums">
            {formatActivityTime(row.latest_activity?.at)}
          </span>
        ),
      },
      {
        key: 'total_collected',
        header: 'المحصّل في اليوم',
        render: (row: CollectionReviewRow) => (
          <div>
            <div className="font-semibold tabular-nums">{formatMoney(row.total_collected)}</div>
            {row.payment_methods && row.payment_methods.length > 0 && (
              <div className="text-xs text-on-surface-variant">
                {row.payment_methods.map((m) => paymentMethodLabels[m] ?? m).join('، ')}
              </div>
            )}
          </div>
        ),
      },
      {
        key: 'transfer_details',
        header: 'بيانات التحويل',
        render: (row: CollectionReviewRow) => {
          const details = row.transfer_details ?? []
          if (details.length === 0) {
            return <span className="text-xs text-on-surface-variant">—</span>
          }
          return (
            <div className="space-y-1.5">
              {details.map((detail, idx) => (
                <div
                  key={`${detail.payment_method ?? ''}-${detail.sender_transfer_number ?? ''}-${detail.account_number ?? ''}-${idx}`}
                  className={idx > 0 ? 'border-t border-outline-variant/50 pt-1.5' : ''}
                >
                  <TransferDetailLines detail={detail} />
                </div>
              ))}
            </div>
          )
        },
      },
      {
        key: 'status',
        header: 'حالة المراجعة',
        render: (row: CollectionReviewRow) => (
          <StatusBadge
            status={row.collection_review_status === 'reviewed' ? 'success' : 'warning'}
            label={row.collection_review_status === 'reviewed' ? 'تمت المراجعة' : 'بانتظار المراجعة'}
          />
        ),
      },
      {
        key: 'actions',
        header: 'إجراءات',
        render: (row: CollectionReviewRow) => (
          <div className="flex items-center gap-2">
            {canConfirm && row.collection_review_status !== 'reviewed' && (
              <button
                type="button"
                disabled={confirmMutation.isPending && confirmingId === row.id}
                onClick={() => {
                  if (row.password_change_check?.required) {
                    setConfirmNotes('')
                    setPasswordChangeChecked(false)
                    setSelectedInvoiceId(row.id)
                  } else {
                    confirmMutation.mutate({ id: row.id })
                  }
                }}
                className="rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
              >
                {confirmMutation.isPending && confirmingId === row.id ? 'جاري التأكيد...' : 'تأكيد'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setConfirmNotes('')
                setPasswordChangeChecked(false)
                setSelectedInvoiceId(row.id)
              }}
              className="rounded-lg border border-outline-variant px-2.5 py-1 text-xs font-medium text-on-surface hover:bg-surface-container"
            >
              التفاصيل
            </button>
          </div>
        ),
      },
    ]

  return (
    <SalesPageShell
      title="مراجعة التحصيلات"
      subtitle="متابعة إجراءات قسم الأقساط ومراجعة صحة التحصيل"
      filters={
        <FilterBar
          dateFrom={date}
          onDateFromChange={setDate}
          dateFromLabel="يوم النشاط"
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="بحث برقم العقد أو اسم العميل..."
          selects={[
            {
              id: 'activity-type',
              label: 'نوع الإجراء',
              value: activityTypeFilter,
              options: ACTIVITY_TYPE_OPTIONS,
              onChange: setActivityTypeFilter,
            },
            {
              id: 'status',
              label: 'حالة المراجعة',
              value: statusFilter,
              options: STATUS_OPTIONS,
              onChange: setStatusFilter,
            },
            { id: 'action-branch', label: 'فرع تنفيذ البيع', value: branchFilter, options: branchOptions, onChange: setBranchFilter },
          ]}
          showClear={Boolean(search || statusFilter !== 'pending' || activityTypeFilter !== 'all' || branchFilter || category || date !== todayDate())}
          onClear={() => {
            setDate(todayDate())
            setSearch('')
            setStatusFilter('pending')
            setActivityTypeFilter('all')
            setCategory('')
            setBranchFilter('')
          }}
        />
      }
    >
      <div className="mb-md grid grid-cols-2 gap-sm">
        {COLLECTION_CATEGORIES.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={category === item.key}
            onClick={() => setCategory(category === item.key ? '' : item.key)}
            className={`rounded-xl border p-4 text-start ${category === item.key
              ? 'border-transparent bg-primary text-on-primary'
              : 'border-outline-variant bg-surface-container-low text-on-surface hover:border-primary/40'}`}
          >
            <p className="text-sm">{date && date !== todayDate() ? item.label.replace('اليوم', 'في اليوم المحدد') : item.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{query.data?.collection_stats[item.key] ?? '—'}</p>
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
        <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
          <DataTable<CollectionReviewRow & Record<string, unknown>>
            data={(query.data?.data ?? []) as (CollectionReviewRow & Record<string, unknown>)[]}
            keyExtractor={(row) => row.id}
            emptyMessage="لا توجد عقود مطابقة للفلاتر المحددة"
            columns={columns}
          />
          {query.data && (
            <Pagination currentPage={query.data.current_page} lastPage={query.data.last_page} total={query.data.total} onPageChange={setPage} />
          )}
        </AsyncState>
      </div>

      {selectedInvoiceId !== null && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="تفاصيل مراجعة التحصيل">
          <div className="flex h-full w-full max-w-2xl flex-col bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-on-surface">
                  تفاصيل التحصيل {detailQuery.data?.invoice_number ? `— ${detailQuery.data.invoice_number}` : ''}
                </h2>
                {detailQuery.data?.customer && (
                  <p className="text-xs text-on-surface-variant">
                    {detailQuery.data.customer.name} · {detailQuery.data.customer.phone ?? '—'}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoiceId(null)}
                className="rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                إغلاق
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <AsyncState
                isLoading={detailQuery.isLoading}
                isError={detailQuery.isError}
                error={detailQuery.error}
              >
                {detailQuery.data && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
                      <div>
                        <p className="text-xs text-on-surface-variant">
                          حالة المراجعة
                        </p>

                        <div className="mt-1">
                          <StatusBadge
                            status={
                              detailQuery.data.collection_review_status === 'reviewed'
                                ? 'success'
                                : 'warning'
                            }
                            label={
                              detailQuery.data.collection_review_status === 'reviewed'
                                ? 'تمت المراجعة'
                                : 'بانتظار المراجعة'
                            }
                          />
                        </div>
                      </div>

                      {detailQuery.data.collection_reviewer?.name && (
                        <div>
                          <p className="text-xs text-on-surface-variant">
                            تمت المراجعة بواسطة
                          </p>

                          <p className="mt-1 text-sm font-medium">
                            {detailQuery.data.collection_reviewer.name}
                          </p>
                        </div>
                      )}

                      <Link
                        to={`/contracts/${detailQuery.data.id}`}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        فتح صفحة العقد
                      </Link>
                    </div>

                    {detailQuery.data.password_change_check?.action_id && (
                      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 text-sm">
                        <p className="font-semibold">إلغاء رسيت متأخر</p>
                        <p className="mt-1 text-on-surface-variant">
                          {detailQuery.data.password_change_check.cancelled_by ?? '—'} · {formatActivityTime(detailQuery.data.password_change_check.cancelled_at)}
                        </p>
                        {detailQuery.data.password_change_check.checked && (
                          <p className="mt-2 text-primary">تم التأكد من تغيير الباسورد في مراجعة هذا العقد</p>
                        )}
                      </div>
                    )}

                    {canConfirm &&
                      detailQuery.data.collection_review_status !== 'reviewed' && (
                        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                          {detailQuery.data.password_change_check?.required && (
                            <label className="mb-3 flex items-center gap-2 text-sm font-medium text-on-surface">
                              <input type="checkbox" checked={passwordChangeChecked} onChange={(e) => setPasswordChangeChecked(e.target.checked)} />
                              تم التأكد من تغيير باسورد العميل بعد إلغاء رسيت متأخر
                            </label>
                          )}
                          <label
                            htmlFor="review-confirm-notes"
                            className="mb-1.5 block text-xs font-medium text-on-surface"
                          >
                            ملاحظات المراجعة (اختياري)
                          </label>

                          <textarea
                            id="review-confirm-notes"
                            rows={2}
                            value={confirmNotes}
                            onChange={(e) => setConfirmNotes(e.target.value)}
                            placeholder="أضف ملاحظة عند تأكيد المراجعة..."
                            className="w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                          />

                          {confirmMutation.isError && (
                            <p className="mt-2 text-xs text-error">
                              {getErrorMessage(confirmMutation.error)}
                            </p>
                          )}

                          <div className="mt-3 flex justify-end">
                            <button
                              type="button"
                              disabled={confirmMutation.isPending || (detailQuery.data.password_change_check?.required && !passwordChangeChecked)}
                              onClick={() =>
                                confirmMutation.mutate({
                                  id: detailQuery.data!.id,
                                  notes: confirmNotes,
                                  passwordChangeChecked,
                                })
                              }
                              className="rounded-lg bg-primary px-4 py-2 text-xs font-medium text-on-primary hover:opacity-90 disabled:opacity-50"
                            >
                              {confirmMutation.isPending
                                ? 'جاري التأكيد...'
                                : 'تأكيد المراجعة'}
                            </button>
                          </div>
                        </div>
                      )}

                    {/* Payments */}
                    <div>
                      <h3 className="mb-2 text-sm font-semibold text-on-surface">
                        المدفوعات ({detailQuery.data.payment_transactions?.length ?? 0})
                      </h3>

                      {detailQuery.data.payment_transactions &&
                        detailQuery.data.payment_transactions.length > 0 ? (
                        <div className="space-y-2">
                          {detailQuery.data.payment_transactions.map((pt) => {
                            const transfer = extractTransferDetail(pt)
                            return (
                              <div
                                key={pt.id}
                                className="rounded-lg border border-outline-variant p-3 text-sm"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <div className="font-semibold tabular-nums">
                                      {formatMoney(pt.amount)}
                                    </div>

                                    <div className="text-xs text-on-surface-variant">
                                      {pt.payment_method
                                        ? paymentMethodLabels[pt.payment_method] ??
                                        pt.payment_method
                                        : '—'}

                                      {pt.user?.name ? ` · ${pt.user.name}` : ''}
                                    </div>
                                  </div>

                                  <div className="text-xs text-on-surface-variant tabular-nums">
                                    {formatActivityTime(pt.paid_at)}
                                  </div>
                                </div>
                                {transfer && (
                                  <div className="mt-2 rounded-md bg-surface-container-low px-2.5 py-1.5">
                                    <TransferDetailLines detail={transfer} />
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-on-surface-variant">
                          لا توجد مدفوعات مسجلة
                        </p>
                      )}
                    </div>

                    {/* Collection Follow-up Logs */}
                    <div>
                      <h3 className="mb-3 text-sm font-semibold text-on-surface">
                        سجل المتابعات ({detailQuery.data.collection_follow_ups?.length ?? 0})
                      </h3>

                      {detailQuery.data.collection_follow_ups?.length ? (
                        <div className="space-y-3">
                          {detailQuery.data.collection_follow_ups.map((log) => {
                            const statusLabel =
                              log.collection_status_label ||
                              collectionStatusLabels[log.collection_status ?? ''] ||
                              log.collection_status ||
                              'متابعة تحصيل'

                            return (
                              <div
                                key={log.id}
                                className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 text-sm"
                              >
                                {/* Action and Date */}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span
                                    className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${collectionSourceTagClass(statusLabel)}`}
                                  >
                                    {statusLabel}
                                  </span>

                                  <span className="text-xs text-on-surface-variant tabular-nums">
                                    {formatActivityTime(log.created_at)}
                                  </span>
                                </div>

                                {/* Action Details */}
                                <div className="mt-3 grid grid-cols-2 gap-3">

                                  {log.user_name && (
                                    <div>
                                      <p className="text-xs text-on-surface-variant">
                                        الموظف المسؤول
                                      </p>
                                      <p className="mt-1 font-medium text-on-surface">
                                        {log.user_name}
                                      </p>
                                    </div>
                                  )}

                                  {log.installment_sequence != null && (
                                    <div>
                                      <p className="text-xs text-on-surface-variant">
                                        القسط المرتبط بالإجراء
                                      </p>
                                      <p className="mt-1 font-medium text-on-surface">
                                        القسط رقم {log.installment_sequence}
                                      </p>
                                    </div>
                                  )}

                                </div>

                                {/* Reminder Date */}
                                {log.collection_reminder_at && (
                                  <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
                                    <p className="text-xs font-medium text-primary">
                                      موعد المتابعة / الدفع المحدد
                                    </p>

                                    <p className="mt-1 font-medium text-on-surface">
                                      {formatActivityTime(log.collection_reminder_at)}
                                    </p>
                                  </div>
                                )}

                                {/* Notes */}
                                {log.collection_notes?.trim() && (
                                  <div className="mt-3 rounded-lg bg-surface-container-low p-3">
                                    <p className="mb-1 text-xs font-medium text-on-surface-variant">
                                      ملاحظات الإجراء
                                    </p>

                                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface">
                                      {log.collection_notes}
                                    </p>
                                  </div>
                                )}

                              </div>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-on-surface-variant">
                          لا توجد متابعات مسجلة
                        </p>
                      )}
                    </div>
                  </>
                )}
              </AsyncState>
            </div>
          </div>
        </div>
      )}
    </SalesPageShell>
  )
}
