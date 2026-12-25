import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { CrmCallLog, PaginatedResponse, SalesInvoice } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { PageHeader } from '../components/PageHeader'
import { StatusBadge } from '../components/StatusBadge'
import {
  contractCaseStatusLabels,
  contractCaseTypeLabels,
} from '../lib/contractStatus'
import { useAuthStore } from '../stores/authStore'
import { userCanCrud } from '../lib/access'
import { Modal } from '../components/Modal'
import {
  CancelPreliminaryModal,
  ConvertToSupportPreliminaryModal,
  FinalizeExchangePreliminaryModal,
  FinalizeReturnPreliminaryModal,
  type PreliminaryCaseTarget,
} from '../components/contracts/PreliminaryCaseModals'
import { CallLogFormModal } from '../modules/crm/components/CallLogFormModal'
import { formatDatetime12hDisplay } from '../lib/datetime12h'
import { formatInvoiceDate } from '../lib/sales'

interface CaseCallLog extends CrmCallLog {
  linked_to_case?: boolean
}

interface ContractCaseRow extends PreliminaryCaseTarget {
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
  opened_by?: number | { id: number; name: string } | null
  opened_by_user?: { id: number; name: string } | null
  sales_invoice?: Pick<SalesInvoice, 'id' | 'invoice_number' | 'warehouse_id'> & {
    customer?: { id: number; name: string } | null
  }
}

function openerName(row: ContractCaseRow): string {
  if (row.opened_by_user?.name) return row.opened_by_user.name
  if (row.opened_by && typeof row.opened_by === 'object' && row.opened_by.name) {
    return row.opened_by.name
  }
  return 'غير مسجل'
}

function latestNoteLine(notes?: string | null): string {
  if (!notes) return '—'
  const lines = notes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines[lines.length - 1] ?? '—'
}

const TYPE_OPTIONS = [
  { value: '', label: 'الكل' },
  ...Object.entries(contractCaseTypeLabels).map(([value, label]) => ({ value, label })),
]

const STATUS_OPTIONS = [
  { value: '', label: 'الكل' },
  ...Object.entries(contractCaseStatusLabels).map(([value, label]) => ({ value, label })),
]

const REVERTIBLE = new Set(['open', 'in_progress', 'completed'])

export function ContractCasesPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canViewCustomer = userCanCrud(user, 'customers', 'view')
  const canViewContract = userCanCrud(user, 'sales', 'view')
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [subReasonFilter, setSubReasonFilter] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)
  const [callsCase, setCallsCase] = useState<ContractCaseRow | null>(null)
  const [savedNote, setSavedNote] = useState<string | null>(null)
  const [revertTarget, setRevertTarget] = useState<ContractCaseRow | null>(null)
  const [revertNote, setRevertNote] = useState('')
  const [revertError, setRevertError] = useState<string | null>(null)
  const [cancelPrelimTarget, setCancelPrelimTarget] = useState<ContractCaseRow | null>(null)
  const [finalizeReturnTarget, setFinalizeReturnTarget] = useState<ContractCaseRow | null>(null)
  const [finalizeExchangeTarget, setFinalizeExchangeTarget] = useState<ContractCaseRow | null>(null)
  const [convertSupportTarget, setConvertSupportTarget] = useState<ContractCaseRow | null>(null)

  const refreshCases = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['contract-cases'] }),
      queryClient.invalidateQueries({ queryKey: ['sales-invoice'] }),
      queryClient.invalidateQueries({ queryKey: ['installments'] }),
    ])
  }

  const revertMutation = useMutation({
    mutationFn: async ({ id, note }: { id: number; note: string }) => {
      await api.post(`/contract-cases/${id}/revert`, { note })
    },
    onSuccess: async () => {
      setActionError(null)
      setRevertError(null)
      setRevertTarget(null)
      setRevertNote('')
      await queryClient.invalidateQueries({ queryKey: ['contract-cases'] })
    },
    onError: (error) => setRevertError(getErrorMessage(error)),
  })

  const callsQuery = useQuery({
    queryKey: ['contract-cases', callsCase?.id, 'call-logs'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CaseCallLog[] }>(`/contract-cases/${callsCase?.id}/call-logs`)
      return data.data ?? []
    },
    enabled: Boolean(callsCase),
  })

  const query = useQuery({
    queryKey: ['contract-cases', 'list', typeFilter, statusFilter, stageFilter, subReasonFilter],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ContractCaseRow>>('/contract-cases', {
        params: {
          per_page: 50,
          ...(typeFilter ? { case_type: typeFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(stageFilter ? { execution_stage: stageFilter } : {}),
          ...(subReasonFilter ? { sub_reason: subReasonFilter } : {}),
        },
      })
      return data.data ?? []
    },
  })

  const rows = query.data ?? []

  return (
    <div>
      <PageHeader
        title="قسم المشاكل"
        subtitle="حالات الدعم والاسترجاع والاستبدال وإلغاء التعاقد"
      />

      <FilterBar
        selects={[
          {
            id: 'case-type',
            label: 'النوع',
            value: typeFilter,
            options: TYPE_OPTIONS,
            onChange: setTypeFilter,
          },
          {
            id: 'case-status',
            label: 'الحالة',
            value: statusFilter,
            options: STATUS_OPTIONS,
            onChange: setStatusFilter,
          },
          {
            id: 'case-stage',
            label: 'المرحلة',
            value: stageFilter,
            options: [
              { value: '', label: 'الكل' },
              { value: 'preliminary', label: 'مبدئي' },
              { value: 'finalized', label: 'نهائي' },
              { value: 'cancelled', label: 'ملغي' },
            ],
            onChange: setStageFilter,
          },
          {
            id: 'case-sub-reason',
            label: 'السبب الفرعي',
            value: subReasonFilter,
            options: [
              { value: '', label: 'الكل' },
              { value: 'عطل جهاز', label: 'عطل جهاز' },
              { value: 'تركيب', label: 'تركيب' },
              { value: 'شريحة/شبكة', label: 'شريحة/شبكة' },
              { value: 'سوفت/تطبيق', label: 'سوفت/تطبيق' },
              { value: 'بيانات عميل/عربية', label: 'بيانات عميل/عربية' },
              { value: 'تحصيل/قسط', label: 'تحصيل/قسط' },
              { value: 'شكوى خدمة', label: 'شكوى خدمة' },
              { value: 'فقدان/سرقة', label: 'فقدان/سرقة' },
              { value: 'ضمان', label: 'ضمان' },
              { value: 'تغيير جهاز', label: 'تغيير جهاز' },
              { value: 'إنهاء تعاقد', label: 'إنهاء تعاقد' },
              { value: 'أخرى', label: 'أخرى' },
            ],
            onChange: setSubReasonFilter,
          },
        ]}
      />

      {actionError ? <p className="mb-sm text-sm text-error">{actionError}</p> : null}

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<ContractCaseRow>
          data={rows}
          keyExtractor={(row) => row.id}
          pageSize={15}
          pageKey={`${typeFilter}-${statusFilter}`}
          emptyMessage="لا توجد مشاكل مسجّلة"
          columns={[
            {
              key: 'customer',
              header: 'العميل',
              render: (row) => {
                const customer = row.sales_invoice?.customer
                if (!customer?.name) return '—'
                return canViewCustomer ? (
                  <Link
                    to={`/customers/${customer.id}`}
                    className="text-primary hover:underline"
                  >
                    {customer.name}
                  </Link>
                ) : (
                  customer.name
                )
              },
            },
            {
              key: 'invoice',
              header: 'العقد',
              render: (row) => {
                const invoice = row.sales_invoice
                if (!invoice?.invoice_number) return '—'
                return canViewContract ? (
                  <Link
                    to={`/contracts/${invoice.id}`}
                    className="text-primary hover:underline"
                  >
                    {invoice.invoice_number}
                  </Link>
                ) : (
                  invoice.invoice_number
                )
              },
            },
            {
              key: 'opened_by',
              header: 'حوّلها/أنشأها',
              render: (row) => openerName(row),
            },
            {
              key: 'case_type',
              header: 'النوع',
              render: (row) => contractCaseTypeLabels[row.case_type] ?? row.case_type,
            },
            {
              key: 'execution_stage',
              header: 'المرحلة',
              render: (row) => {
                if (row.execution_stage === 'preliminary') {
                  const hours = row.created_at
                    ? Math.floor((Date.now() - new Date(row.created_at).getTime()) / 36e5)
                    : 0
                  return (
                    <div className="flex flex-col gap-0.5 text-xs">
                      <span className="font-medium text-amber-800">مبدئي ({hours} س)</span>
                      {hours >= 48 ? (
                        <span className="rounded bg-error-container/40 px-1.5 py-0.5 text-[10px] text-error">
                          تجاوز 48 ساعة
                        </span>
                      ) : null}
                    </div>
                  )
                }
                if (row.execution_stage === 'cancelled') return 'ملغي'
                return 'نهائي'
              },
            },
            {
              key: 'status',
              header: 'الحالة',
              render: (row) => (
                <StatusBadge
                  status={row.status}
                  label={contractCaseStatusLabels[row.status] ?? row.status}
                />
              ),
            },
            {
              key: 'reason',
              header: 'السبب',
              render: (row) => (
                <div className="text-xs leading-5">
                  <div className="font-medium text-on-surface">{row.sub_reason || 'غير مسجل'}</div>
                  <div className="text-on-surface-variant">{row.reason || '—'}</div>
                  {(Number(row.device_debt_amount ?? 0) > 0 || Number(row.disbursement_amount ?? 0) > 0 || Number(row.debt_collection_amount ?? 0) > 0) ? (
                    <div className="mt-0.5 text-[11px] text-on-surface-variant">
                      {Number(row.device_debt_amount ?? 0) > 0 ? `مديونية: ${Number(row.device_debt_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م ` : ''}
                      {Number(row.disbursement_amount ?? 0) > 0 ? `· صرف: ${Number(row.disbursement_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م ` : ''}
                      {Number(row.debt_collection_amount ?? 0) > 0 ? `· تحصيل: ${Number(row.debt_collection_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م` : ''}
                    </div>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'notes',
              header: 'ملاحظات',
              render: (row) => (
                <span
                  className="block max-w-[220px] truncate text-xs text-on-surface-variant"
                  title={row.notes || undefined}
                >
                  {latestNoteLine(row.notes)}
                </span>
              ),
            },
            {
              key: 'created_at',
              header: 'التاريخ',
              render: (row) => (row.created_at ? formatInvoiceDate(row.created_at) : '—'),
            },
            {
              key: 'actions',
              header: '',
              render: (row) => {
                const isPreliminaryOpen =
                  row.execution_stage === 'preliminary' &&
                  row.status !== 'cancelled' &&
                  row.status !== 'completed'
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    {isPreliminaryOpen && row.case_type === 'return' ? (
                      <>
                        <button
                          type="button"
                          className="rounded bg-error px-2 py-1 text-xs font-medium text-on-error hover:bg-error/90"
                          onClick={() => setFinalizeReturnTarget(row)}
                        >
                          استرجاع نهائي
                        </button>
                        <button
                          type="button"
                          className="rounded border border-outline-variant px-2 py-1 text-xs font-medium text-on-surface hover:bg-surface-container-low"
                          onClick={() => setCancelPrelimTarget(row)}
                        >
                          إلغاء الاسترجاع
                        </button>
                      </>
                    ) : null}
                    {isPreliminaryOpen && row.case_type === 'exchange' ? (
                      <>
                        <button
                          type="button"
                          className="rounded bg-primary px-2 py-1 text-xs font-medium text-on-primary hover:bg-primary/90"
                          onClick={() => setFinalizeExchangeTarget(row)}
                        >
                          استبدال نهائي
                        </button>
                        <button
                          type="button"
                          className="rounded border border-primary px-2 py-1 text-xs font-medium text-primary hover:bg-primary/5"
                          onClick={() => setConvertSupportTarget(row)}
                        >
                          تحويل لدعم الشريحة
                        </button>
                        <button
                          type="button"
                          className="rounded border border-outline-variant px-2 py-1 text-xs font-medium text-on-surface hover:bg-surface-container-low"
                          onClick={() => setCancelPrelimTarget(row)}
                        >
                          إلغاء الاستبدال
                        </button>
                      </>
                    ) : null}
                    {!isPreliminaryOpen && REVERTIBLE.has(row.status) ? (
                      <button
                        type="button"
                        className="text-sm text-error hover:underline disabled:opacity-50"
                        disabled={revertMutation.isPending}
                        onClick={() => {
                          setRevertError(null)
                          setRevertNote('')
                          setRevertTarget(row)
                        }}
                      >
                        إرجاع الحالة
                      </button>
                    ) : null}
                    {row.sales_invoice?.id ? (
                      <Link
                        to={`/contracts/${row.sales_invoice.id}`}
                        className="text-sm text-primary hover:underline"
                      >
                        عرض العقد
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      className="text-sm text-primary hover:underline"
                      onClick={() => setCallsCase(row)}
                    >
                      المكالمات
                    </button>
                  </div>
                )
              },
            },
          ]}
        />
      </AsyncState>

      <CancelPreliminaryModal
        target={cancelPrelimTarget}
        onClose={() => setCancelPrelimTarget(null)}
        onSuccess={refreshCases}
      />

      <FinalizeReturnPreliminaryModal
        target={finalizeReturnTarget}
        onClose={() => setFinalizeReturnTarget(null)}
        onSuccess={refreshCases}
      />

      <FinalizeExchangePreliminaryModal
        target={finalizeExchangeTarget}
        onClose={() => setFinalizeExchangeTarget(null)}
        onSuccess={refreshCases}
      />

      <ConvertToSupportPreliminaryModal
        target={convertSupportTarget}
        onClose={() => setConvertSupportTarget(null)}
        onSuccess={refreshCases}
      />

      <Modal
        open={Boolean(revertTarget)}
        onClose={() => {
          setRevertTarget(null)
          setRevertNote('')
          setRevertError(null)
        }}
        title="إرجاع الحالة"
      >
        <form
          className="space-y-sm"
          onSubmit={(e) => {
            e.preventDefault()
            if (!revertTarget) return
            const trimmed = revertNote.trim()
            if (trimmed.length < 2) {
              setRevertError('يرجى كتابة سبب/ملاحظة إرجاع الحالة.')
              return
            }
            revertMutation.mutate({ id: revertTarget.id, note: trimmed })
          }}
        >
          <p className="text-sm text-on-surface-variant">
            هيترجع العقد نشط والجهاز للعميل، والحالة هتتلغى. أدخل سبب/ملاحظة الإرجاع للمتابعة.
          </p>
          <textarea
            value={revertNote}
            onChange={(e) => setRevertNote(e.target.value)}
            rows={3}
            required
            placeholder="اكتب سبب/ملاحظة إرجاع الحالة..."
            className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
          />
          {revertError ? <p className="text-xs text-error">{revertError}</p> : null}
          <div className="flex items-center gap-sm">
            <button
              type="submit"
              disabled={revertMutation.isPending}
              className="rounded-lg bg-error px-md py-sm text-sm text-on-error disabled:opacity-50"
            >
              تأكيد الإرجاع
            </button>
            <button
              type="button"
              onClick={() => {
                setRevertTarget(null)
                setRevertNote('')
                setRevertError(null)
              }}
              className="rounded-lg border px-md py-sm text-sm"
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(callsCase)}
        onClose={() => {
          setCallsCase(null)
          setSavedNote(null)
        }}
        title="مكالمات العميل"
        size="lg"
      >
        {callsCase ? (
          <div className="space-y-sm">
            <p className="text-sm text-on-surface-variant">
              {callsCase.sales_invoice?.invoice_number ?? ''}
            </p>
            {callsQuery.isLoading ? <p className="text-sm">جاري تحميل السجل…</p> : null}
            {callsQuery.isError ? <p className="text-sm text-error">{getErrorMessage(callsQuery.error)}</p> : null}
            <ul className="space-y-2">
              {(callsQuery.data ?? []).map((call) => (
                <li key={call.id} className="rounded-lg border border-outline-variant/70 px-sm py-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span>{formatDatetime12hDisplay(call.start_time)}</span>
                    {call.linked_to_case ? (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">مرتبطة بالحالة</span>
                    ) : null}
                  </div>
                  <p className="mt-1">
                    {call.user?.name ?? call.mobile_name ?? '—'}
                    {call.mobile_number ? (
                      <>
                        {' '}
                        · <span dir="ltr">{call.mobile_number}</span>
                      </>
                    ) : null}
                  </p>
                  <p className="mt-1 text-on-surface-variant">{call.statement || '—'}</p>
                </li>
              ))}
              {!callsQuery.isLoading && (callsQuery.data?.length ?? 0) === 0 ? (
                <li className="text-sm text-on-surface-variant">لا توجد مكالمات لهذا العميل.</li>
              ) : null}
            </ul>
            {savedNote ? <p className="text-sm text-primary">{savedNote}</p> : null}
            <CallLogFormModal
              open
              embedded
              onClose={() => undefined}
              lockedCustomerId={callsCase.sales_invoice?.customer?.id}
              lockedCaseId={callsCase.id}
              onSaved={async (message) => {
                setSavedNote(message)
                await queryClient.invalidateQueries({ queryKey: ['contract-cases', callsCase.id, 'call-logs'] })
              }}
            />
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
