import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { CrmCallLog, PaginatedResponse, SalesInvoice } from '../api/types'
import {
  contractCaseStatusLabels,
  contractCaseTypeLabels,
} from '../lib/contractStatus'
import { useAuthStore } from '../stores/authStore'
import { userCanCrud } from '../lib/access'
import { Modal } from '../components/Modal'
import {
  CancelPreliminaryModal,
  FinalizeExchangePreliminaryModal,
  FinalizeReturnPreliminaryModal,
  type PreliminaryCaseTarget,
} from '../components/contracts/PreliminaryCaseModals'
import {
  CaseStageChip,
  CaseStatusBadge,
  CaseTypeBadge,
} from '../components/contracts/ContractCaseBadges'
import { Icon } from '../components/Icon'
import { CopyableText } from '../components/CopyableText'
import { CallLogFormModal } from '../modules/crm/components/CallLogFormModal'
import { formatDatetime12hDisplay } from '../lib/datetime12h'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import {
  formatRelativeAgeAr,
  hoursSince,
  isSameLocalDay,
  localizeAuditNoteLine,
} from '../lib/relativeTimeAr'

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
    customer?: { id: number; name: string; phone?: string | null } | null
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
  if (!notes) return ''
  const lines = notes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const raw = lines[lines.length - 1] ?? ''
  return localizeAuditNoteLine(raw)
}

function fmtEgp(val?: string | number | null): string {
  return `${Number(val ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`
}

const SUB_REASON_OPTIONS = [
  'عطل جهاز',
  'تركيب',
  'شريحة/شبكة',
  'سوفت/تطبيق',
  'بيانات عميل/عربية',
  'تحصيل/قسط',
  'شكوى خدمة',
  'فقدان/سرقة',
  'ضمان',
  'تغيير جهاز',
  'إنهاء تعاقد',
  'أخرى',
]

const REVERTIBLE = new Set(['open', 'in_progress', 'completed'])

function isOpenStatus(status: string): boolean {
  return status === 'open' || status === 'in_progress'
}

function CasesTableSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="جاري تحميل جدول المشاكل"
      className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest"
    >
      <table className="w-full min-w-[960px] text-sm">
        <thead className="border-b border-outline-variant bg-surface-container-low text-xs font-bold text-on-surface-variant">
          <tr>
            <th className="px-sm py-3 text-start">العميل / العقد</th>
            <th className="px-sm py-3 text-start">النوع / المرحلة</th>
            <th className="px-sm py-3 text-start">الحالة</th>
            <th className="px-sm py-3 text-start">السبب والملاحظة</th>
            <th className="px-sm py-3 text-start">المنشئ / العمر</th>
            <th className="px-sm py-3 text-start">إجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/40">
          {Array.from({ length: 6 }).map((_, idx) => (
            <tr key={idx} className="h-[68px]">
              <td className="px-sm py-3">
                <div className="h-4 w-32 rounded bg-surface-container-high motion-safe:animate-pulse" />
                <div className="mt-1.5 h-3 w-24 rounded bg-surface-container motion-safe:animate-pulse" />
              </td>
              <td className="px-sm py-3">
                <div className="h-5 w-20 rounded-md bg-surface-container-high motion-safe:animate-pulse" />
                <div className="mt-1.5 h-4 w-16 rounded-md bg-surface-container motion-safe:animate-pulse" />
              </td>
              <td className="px-sm py-3">
                <div className="h-6 w-20 rounded-full bg-surface-container-high motion-safe:animate-pulse" />
              </td>
              <td className="px-sm py-3">
                <div className="h-4 w-24 rounded bg-surface-container-high motion-safe:animate-pulse" />
                <div className="mt-1.5 h-3 w-48 rounded bg-surface-container motion-safe:animate-pulse" />
              </td>
              <td className="px-sm py-3">
                <div className="h-3.5 w-20 rounded bg-surface-container-high motion-safe:animate-pulse" />
                <div className="mt-1.5 h-3 w-14 rounded bg-surface-container motion-safe:animate-pulse" />
              </td>
              <td className="px-sm py-3">
                <div className="h-8 w-28 rounded-lg bg-surface-container-high motion-safe:animate-pulse" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ContractCasesPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canViewCustomer = userCanCrud(user, 'customers', 'view')
  const canViewContract = userCanCrud(user, 'sales', 'view')

  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebouncedValue(searchInput, 300)
  const [typeFilter, setTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [stageFilter, setStageFilter] = useState('')
  const [subReasonFilter, setSubReasonFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [quickFilter, setQuickFilter] = useState<'all' | 'open' | 'preliminary' | 'sla' | 'today'>('all')
  const [sortOrder, setSortOrder] = useState<'default' | 'oldest' | 'newest'>('default')

  const [openMenuId, setOpenMenuId] = useState<number | null>(null)
  const [expandedNoteId, setExpandedNoteId] = useState<number | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [callsCase, setCallsCase] = useState<ContractCaseRow | null>(null)
  const [savedNote, setSavedNote] = useState<string | null>(null)
  const [revertTarget, setRevertTarget] = useState<ContractCaseRow | null>(null)
  const [revertNote, setRevertNote] = useState('')
  const [revertError, setRevertError] = useState<string | null>(null)
  const [cancelPrelimTarget, setCancelPrelimTarget] = useState<ContractCaseRow | null>(null)
  const [finalizeReturnTarget, setFinalizeReturnTarget] = useState<ContractCaseRow | null>(null)
  const [finalizeExchangeTarget, setFinalizeExchangeTarget] = useState<ContractCaseRow | null>(null)

  const refreshCases = async (message?: string) => {
    if (message) {
      setActionError(null)
      setActionSuccess(message)
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['contract-cases'] }),
      queryClient.invalidateQueries({ queryKey: ['sales-invoice'] }),
      queryClient.invalidateQueries({ queryKey: ['installments'] }),
      queryClient.invalidateQueries({ queryKey: ['support-tasks'] }),
    ])
  }

  const revertMutation = useMutation({
    mutationFn: async ({ id, note }: { id: number; note: string }) => {
      await api.post(`/contract-cases/${id}/revert`, { note })
    },
    onSuccess: async (_data, vars) => {
      setRevertError(null)
      setRevertTarget(null)
      setRevertNote('')
      await refreshCases(`تم إرجاع الحالة #${vars.id} وتحديث السجل بنجاح.`)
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
    queryKey: [
      'contract-cases',
      'list',
      debouncedSearch,
      typeFilter,
      statusFilter,
      stageFilter,
      subReasonFilter,
      dateFrom,
      dateTo,
    ],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ContractCaseRow>>('/contract-cases', {
        params: {
          per_page: 100,
          ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
          ...(typeFilter ? { case_type: typeFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(stageFilter ? { execution_stage: stageFilter } : {}),
          ...(subReasonFilter ? { sub_reason: subReasonFilter } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
        },
      })
      return data.data ?? []
    },
  })

  const allRows = query.data ?? []

  const counts = useMemo(() => {
    let open = 0
    let preliminary = 0
    let sla = 0
    let today = 0
    for (const r of allRows) {
      if (isOpenStatus(r.status)) open++
      if (r.execution_stage === 'preliminary' && isOpenStatus(r.status)) {
        preliminary++
        if (hoursSince(r.created_at) >= 48) sla++
      } else if (isOpenStatus(r.status) && hoursSince(r.created_at) >= 48) {
        sla++
      }
      if (isSameLocalDay(r.created_at)) today++
    }
    return { open, preliminary, sla, today }
  }, [allRows])

  const filteredAndSortedRows = useMemo(() => {
    let list = allRows
    if (quickFilter === 'open') list = list.filter((r) => isOpenStatus(r.status))
    if (quickFilter === 'preliminary') list = list.filter((r) => r.execution_stage === 'preliminary' && isOpenStatus(r.status))
    if (quickFilter === 'sla') list = list.filter((r) => isOpenStatus(r.status) && hoursSince(r.created_at) >= 48)
    if (quickFilter === 'today') list = list.filter((r) => isSameLocalDay(r.created_at))

    return [...list].sort((a, b) => {
      const aTime = a.created_at ? new Date(a.created_at).getTime() : 0
      const bTime = b.created_at ? new Date(b.created_at).getTime() : 0
      if (sortOrder === 'oldest') return aTime - bTime
      if (sortOrder === 'newest') return bTime - aTime
      // Default: open/in_progress first, then oldest first (SLA priority)
      const aOpen = isOpenStatus(a.status) ? 0 : 1
      const bOpen = isOpenStatus(b.status) ? 0 : 1
      if (aOpen !== bOpen) return aOpen - bOpen
      return aOpen === 0 ? aTime - bTime : bTime - aTime
    })
  }, [allRows, quickFilter, sortOrder])

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      typeFilter ||
      statusFilter ||
      stageFilter ||
      subReasonFilter ||
      dateFrom ||
      dateTo ||
      quickFilter !== 'all',
  )

  const clearAllFilters = () => {
    setSearchInput('')
    setTypeFilter('')
    setStatusFilter('')
    setStageFilter('')
    setSubReasonFilter('')
    setDateFrom('')
    setDateTo('')
    setQuickFilter('all')
  }

  return (
    <div className="space-y-md" onClick={() => openMenuId != null && setOpenMenuId(null)}>
      <header className="flex flex-wrap items-center justify-between gap-sm">
        <div className="flex flex-wrap items-center gap-sm">
          <h1 className="text-xl font-bold text-on-surface sm:text-2xl">قسم المشاكل</h1>
          <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-sm font-semibold tabular-nums text-on-surface">
            {filteredAndSortedRows.length} نتيجة
          </span>
        </div>
        <p className="w-full text-sm text-on-surface-variant">
          حالات الدعم والاسترجاع والاستبدال وإلغاء التعاقد — مرتبة افتراضيًا بالمفتوحة ثم الأقدم
        </p>
      </header>

      {/* Quick KPI / sort strip */}
      <div className="grid grid-cols-2 gap-sm sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setQuickFilter((p) => (p === 'open' ? 'all' : 'open'))}
          className={`flex items-center justify-between rounded-xl border px-md py-sm text-start transition-colors ${
            quickFilter === 'open'
              ? 'border-red-400 bg-red-50 text-red-900'
              : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
          }`}
        >
          <span className="text-sm font-medium">مفتوحة</span>
          <span className="text-lg font-extrabold tabular-nums">{counts.open}</span>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter((p) => (p === 'preliminary' ? 'all' : 'preliminary'))}
          className={`flex items-center justify-between rounded-xl border px-md py-sm text-start transition-colors ${
            quickFilter === 'preliminary'
              ? 'border-amber-400 bg-amber-50 text-amber-950'
              : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
          }`}
        >
          <span className="text-sm font-medium">مبدئي نشط</span>
          <span className="text-lg font-extrabold tabular-nums">{counts.preliminary}</span>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter((p) => (p === 'sla' ? 'all' : 'sla'))}
          className={`flex items-center justify-between rounded-xl border px-md py-sm text-start transition-colors ${
            quickFilter === 'sla'
              ? 'border-red-600 bg-red-100 text-red-950'
              : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
          }`}
        >
          <span className="text-sm font-medium">تجاوزت 48 س</span>
          <span className="text-lg font-extrabold tabular-nums text-red-700">{counts.sla}</span>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter((p) => (p === 'today' ? 'all' : 'today'))}
          className={`flex items-center justify-between rounded-xl border px-md py-sm text-start transition-colors ${
            quickFilter === 'today'
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
          }`}
        >
          <span className="text-sm font-medium">اليوم</span>
          <span className="text-lg font-extrabold tabular-nums">{counts.today}</span>
        </button>
      </div>

      {/* Compact filters */}
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
        <div className="grid grid-cols-1 gap-xs sm:grid-cols-2 lg:grid-cols-[minmax(220px,1.8fr)_repeat(4,minmax(120px,1fr))]">
          <div className="relative">
            <Icon name="search" size={16} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="ابحث برقم العقد أو العميل أو التلفون أو السيريال…"
              aria-label="بحث في المشاكل"
              className="w-full rounded-lg border border-outline-variant bg-surface py-2 pe-3 ps-8 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="النوع"
            className="rounded-lg border border-outline-variant bg-surface px-2.5 py-2 text-sm text-on-surface"
          >
            <option value="">كل الأنواع</option>
            {Object.entries(contractCaseTypeLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="الحالة"
            className="rounded-lg border border-outline-variant bg-surface px-2.5 py-2 text-sm text-on-surface"
          >
            <option value="">كل الحالات</option>
            {Object.entries(contractCaseStatusLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="المرحلة"
            className="rounded-lg border border-outline-variant bg-surface px-2.5 py-2 text-sm text-on-surface"
          >
            <option value="">كل المراحل</option>
            <option value="preliminary">مبدئي</option>
            <option value="finalized">نهائي</option>
            <option value="cancelled">ملغي</option>
          </select>

          <select
            value={subReasonFilter}
            onChange={(e) => setSubReasonFilter(e.target.value)}
            aria-label="السبب الفرعي"
            className="rounded-lg border border-outline-variant bg-surface px-2.5 py-2 text-sm text-on-surface"
          >
            <option value="">كل الأسباب الفرعية</option>
            {SUB_REASON_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>

        <div className="mt-xs flex flex-wrap items-center justify-between gap-xs pt-xs text-xs text-on-surface-variant">
          <div className="flex flex-wrap items-center gap-xs">
            <label className="inline-flex items-center gap-1">
              <span>من:</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded border border-outline-variant bg-surface px-2 py-1 text-xs text-on-surface"
              />
            </label>
            <label className="inline-flex items-center gap-1">
              <span>إلى:</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded border border-outline-variant bg-surface px-2 py-1 text-xs text-on-surface"
              />
            </label>
          </div>

          <div className="flex items-center gap-sm">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 rounded-md border border-outline-variant px-2.5 py-1 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
              >
                <Icon name="close" size={14} />
                مسح الفلاتر
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {actionSuccess ? (
        <div role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-md py-sm text-sm font-medium text-emerald-900">
          {actionSuccess}
        </div>
      ) : null}
      {actionError ? (
        <p role="alert" className="rounded-lg border border-error/30 bg-error/10 px-md py-sm text-sm text-error">
          {actionError}
        </p>
      ) : null}

      {query.isLoading ? (
        <CasesTableSkeleton />
      ) : query.isError ? (
        <div role="alert" className="rounded-xl border border-error/30 bg-error-container/30 p-md text-sm text-error">
          {getErrorMessage(query.error)}
        </div>
      ) : filteredAndSortedRows.length === 0 ? (
        <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-lg text-center">
          <p className="text-sm font-medium text-on-surface">
            {hasActiveFilters
              ? 'لا نتائج مطابقة للفلاتر الحالية'
              : 'لا توجد مشاكل مسجلة بعد'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-sm inline-flex items-center gap-1 rounded-lg bg-primary px-md py-2 text-sm font-medium text-on-primary"
            >
              مسح الفلاتر وعرض الكل
            </button>
          ) : null}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="border-b border-outline-variant bg-surface-container-low text-xs font-bold text-on-surface">
              <tr>
                <th className="whitespace-nowrap px-sm py-3 text-start">العميل / العقد</th>
                <th className="whitespace-nowrap px-sm py-3 text-start">النوع / المرحلة</th>
                <th className="whitespace-nowrap px-sm py-3 text-start">الحالة</th>
                <th className="px-sm py-3 text-start">السبب والملاحظة</th>
                <th className="whitespace-nowrap px-sm py-3 text-start">
                  <button
                    type="button"
                    onClick={() =>
                      setSortOrder((p) => (p === 'default' ? 'oldest' : p === 'oldest' ? 'newest' : 'default'))
                    }
                    className="inline-flex items-center gap-1 font-bold hover:text-primary"
                    title="تبديل ترتيب العمر"
                  >
                    <span>المنشئ / العمر</span>
                    <Icon name={sortOrder === 'newest' ? 'arrow_downward' : 'arrow_upward'} size={13} />
                  </button>
                </th>
                <th className="sticky end-0 z-10 whitespace-nowrap border-s border-outline-variant/60 bg-surface-container-low px-sm py-3 text-start">
                  إجراءات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {filteredAndSortedRows.map((row) => {
                const isPreliminaryOpen =
                  row.execution_stage === 'preliminary' &&
                  row.status !== 'cancelled' &&
                  row.status !== 'completed'
                const customer = row.sales_invoice?.customer
                const invoice = row.sales_invoice
                const serial = row.sales_invoice_line?.serial_number || row.sales_invoice_line?.product_unit?.serial_number
                const lastNote = latestNoteLine(row.notes)
                const isExpanded = expandedNoteId === row.id
                const exactDate = row.created_at ? formatDatetime12hDisplay(row.created_at) : ''
                const hasMoney =
                  Number(row.device_debt_amount ?? 0) > 0 ||
                  Number(row.disbursement_amount ?? 0) > 0 ||
                  Number(row.debt_collection_amount ?? 0) > 0

                const menuOpen = openMenuId === row.id

                return (
                  <tr
                    key={row.id}
                    className="group min-h-[68px] align-top transition-colors hover:bg-surface-container-low/60"
                  >
                    {/* Customer / Contract */}
                    <td className="px-sm py-2.5">
                      <div className="min-w-[160px] space-y-0.5">
                        {customer?.name ? (
                          canViewCustomer ? (
                            <Link
                              to={`/customers/${customer.id}`}
                              className="block max-w-[200px] truncate font-semibold text-on-surface hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                              title={customer.name}
                            >
                              {customer.name}
                            </Link>
                          ) : (
                            <span className="block max-w-[200px] truncate font-semibold text-on-surface">
                              {customer.name}
                            </span>
                          )
                        ) : (
                          <span className="text-on-surface-variant">—</span>
                        )}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-on-surface-variant">
                          {invoice?.invoice_number ? (
                            canViewContract ? (
                              <Link
                                to={`/contracts/${invoice.id}`}
                                dir="ltr"
                                className="whitespace-nowrap font-medium tabular-nums text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                              >
                                {invoice.invoice_number}
                              </Link>
                            ) : (
                              <span dir="ltr" className="whitespace-nowrap tabular-nums">
                                {invoice.invoice_number}
                              </span>
                            )
                          ) : null}
                          {customer?.phone ? (
                            <CopyableText value={customer.phone} label="رقم الهاتف" className="text-[12px]" />
                          ) : null}
                          {serial ? (
                            <span dir="ltr" className="whitespace-nowrap text-[12px] tabular-nums text-on-surface-variant">
                              {serial}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </td>

                    {/* Type / Stage */}
                    <td className="whitespace-nowrap px-sm py-2.5">
                      <div className="flex flex-col items-start gap-1">
                        <CaseTypeBadge caseType={row.case_type} />
                        <CaseStageChip stage={row.execution_stage} createdAt={row.created_at} status={row.status} />
                      </div>
                    </td>

                    {/* Status */}
                    <td className="whitespace-nowrap px-sm py-2.5">
                      <CaseStatusBadge status={row.status} />
                    </td>

                    {/* Reason / Note / Money */}
                    <td className="max-w-[300px] px-sm py-2.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center rounded bg-surface-container-high px-2 py-0.5 text-xs font-semibold text-on-surface">
                            {row.sub_reason || 'غير مسجل'}
                          </span>
                          {row.reason ? (
                            <span className="line-clamp-1 text-[13px] font-medium text-on-surface" title={row.reason}>
                              {row.reason}
                            </span>
                          ) : null}
                        </div>
                        {lastNote ? (
                          <button
                            type="button"
                            onClick={() => setExpandedNoteId(isExpanded ? null : row.id)}
                            title={row.notes || undefined}
                            className={`block w-full text-start text-[13px] text-on-surface-variant hover:text-on-surface ${
                              isExpanded ? 'whitespace-pre-line' : 'line-clamp-2'
                            }`}
                          >
                            {isExpanded ? localizeAuditNoteLine(row.notes || '') : lastNote}
                          </button>
                        ) : null}
                        {hasMoney ? (
                          <div className="flex flex-wrap items-center gap-x-2 text-[13px] font-medium tabular-nums text-on-surface">
                            {Number(row.device_debt_amount ?? 0) > 0 ? (
                              <span>مديونية: {fmtEgp(row.device_debt_amount)}</span>
                            ) : null}
                            {Number(row.disbursement_amount ?? 0) > 0 ? (
                              <span className="text-emerald-800">صرف: {fmtEgp(row.disbursement_amount)}</span>
                            ) : null}
                            {Number(row.debt_collection_amount ?? 0) > 0 ? (
                              <span className="text-red-800">تحصيل: {fmtEgp(row.debt_collection_amount)}</span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </td>

                    {/* Creator / Relative Age */}
                    <td className="whitespace-nowrap px-sm py-2.5">
                      <div className="text-[13px] font-medium text-on-surface">{openerName(row)}</div>
                      <div
                        className="mt-0.5 text-[13px] tabular-nums text-on-surface-variant"
                        title={exactDate || undefined}
                      >
                        {formatRelativeAgeAr(row.created_at)}
                      </div>
                    </td>

                    {/* Sticky Actions column */}
                    <td
                      className="sticky end-0 z-10 whitespace-nowrap border-s border-outline-variant/60 bg-surface-container-lowest px-sm py-2.5 transition-colors group-hover:bg-surface-container-low/60"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="relative flex items-center gap-1.5">
                        {isPreliminaryOpen && row.case_type === 'return' ? (
                          <button
                            type="button"
                            className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary/90"
                            onClick={() => setFinalizeReturnTarget(row)}
                          >
                            استرجاع نهائي
                          </button>
                        ) : isPreliminaryOpen && row.case_type === 'exchange' ? (
                          <button
                            type="button"
                            className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary/90"
                            onClick={() => setFinalizeExchangeTarget(row)}
                          >
                            استبدال نهائي
                          </button>
                        ) : invoice?.id ? (
                          <Link
                            to={`/contracts/${invoice.id}`}
                            className="rounded-lg border border-primary/40 bg-primary/5 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                          >
                            فتح العقد
                          </Link>
                        ) : null}

                        {isPreliminaryOpen && invoice?.id ? (
                          <Link
                            to={`/contracts/${invoice.id}`}
                            className="rounded-lg border border-outline-variant px-2 py-1.5 text-xs font-medium text-on-surface hover:bg-surface-container"
                          >
                            العقد
                          </Link>
                        ) : null}

                        <button
                          type="button"
                          aria-label="المزيد من الإجراءات"
                          aria-expanded={menuOpen}
                          onClick={() => setOpenMenuId(menuOpen ? null : row.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          <Icon name="more_horiz" size={16} />
                        </button>

                        {menuOpen ? (
                          <div
                            role="menu"
                            className="absolute end-0 top-9 z-30 min-w-[185px] overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest py-1 shadow-lg"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null)
                                setCallsCase(row)
                              }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-on-surface hover:bg-surface-container-low"
                            >
                              <Icon name="call" size={15} className="text-on-surface-variant" />
                              المكالمات
                            </button>

                            {isPreliminaryOpen ? (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null)
                                  setCancelPrelimTarget(row)
                                }}
                                className="flex w-full items-center gap-2 border-t border-outline-variant/50 px-3 py-2 text-start text-[13px] font-medium text-error hover:bg-error/5"
                              >
                                <Icon name="cancel" size={15} />
                                {row.case_type === 'return' ? 'إلغاء الاسترجاع' : 'إلغاء الاستبدال / إرجاع الحالة'}
                              </button>
                            ) : null}

                            {!isPreliminaryOpen && REVERTIBLE.has(row.status) ? (
                              <button
                                type="button"
                                role="menuitem"
                                disabled={revertMutation.isPending}
                                onClick={() => {
                                  setOpenMenuId(null)
                                  setRevertError(null)
                                  setRevertNote('')
                                  setRevertTarget(row)
                                }}
                                className="flex w-full items-center gap-2 border-t border-outline-variant/50 px-3 py-2 text-start text-[13px] font-medium text-error hover:bg-error/5 disabled:opacity-50"
                              >
                                <Icon name="undo" size={15} />
                                إرجاع الحالة
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <CancelPreliminaryModal
        target={cancelPrelimTarget}
        onClose={() => setCancelPrelimTarget(null)}
        onSuccess={() => refreshCases('تم إلغاء الإجراء المبدئي وتوثيق الملاحظة بنجاح.')}
      />

      <FinalizeReturnPreliminaryModal
        target={finalizeReturnTarget}
        onClose={() => setFinalizeReturnTarget(null)}
        onSuccess={() => refreshCases('تم تنفيذ الاسترجاع النهائي بنجاح.')}
      />

      <FinalizeExchangePreliminaryModal
        target={finalizeExchangeTarget}
        onClose={() => setFinalizeExchangeTarget(null)}
        onSuccess={() => refreshCases('تم تنفيذ الاستبدال النهائي بنجاح.')}
      />

      {/* Danger Revert Modal */}
      <Modal
        open={Boolean(revertTarget)}
        onClose={() => {
          if (revertMutation.isPending) return
          setRevertTarget(null)
          setRevertNote('')
          setRevertError(null)
        }}
        title={
          revertTarget ? (
            <span>
              إرجاع الحالة <span dir="ltr" className="tabular-nums">#{revertTarget.id}</span>
            </span>
          ) as unknown as string : 'إرجاع الحالة'
        }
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
            {revertTarget?.case_type === 'support' && revertTarget?.status === 'completed'
              ? 'سيتم إعادة فتح مشكلة الدعم وإعادة فتح مهمتها المرتبطة لتعديلها وإعادة إكمالها مع الاحتفاظ بالسجل.'
              : revertTarget?.case_type === 'support'
                ? 'سيتم إلغاء مشكلة الدعم المفتوحة وإلغاء مهمتها المرتبطة، وإرجاع العقد نشطًا والجهاز للعميل واستئناف الأقساط.'
                : 'سيتم إلغاء الحالة الحالية وإرجاع العقد نشطًا والجهاز للعميل واستئناف الأقساط.'}
          </p>
          <div>
            <label className="mb-1 block text-sm font-medium text-on-surface">سبب الإرجاع *</label>
            <textarea
              value={revertNote}
              onChange={(e) => setRevertNote(e.target.value)}
              rows={3}
              required
              placeholder="اكتب سبب الإرجاع وما تم فعليًا..."
              className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm text-on-surface"
            />
            <p className="mt-1 text-xs text-on-surface-variant">مطلوب — سيظهر في سجل التدقيق وTimeline العميل.</p>
          </div>
          {revertError ? <p role="alert" className="text-xs text-error">{revertError}</p> : null}
          <div className="flex items-center justify-end gap-sm pt-xs">
            <button
              type="button"
              disabled={revertMutation.isPending}
              onClick={() => {
                setRevertTarget(null)
                setRevertNote('')
                setRevertError(null)
              }}
              className="rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={revertMutation.isPending || revertNote.trim().length < 2}
              className="rounded-lg bg-error px-md py-sm text-sm font-semibold text-on-error hover:bg-error/90 disabled:opacity-50"
            >
              {revertMutation.isPending ? 'جاري التنفيذ…' : 'تأكيد إرجاع الحالة'}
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
            <p className="text-sm text-on-surface-variant" dir="ltr">
              {callsCase.sales_invoice?.invoice_number ?? ''}
            </p>
            {callsQuery.isLoading ? <p className="text-sm text-on-surface-variant">جاري تحميل السجل…</p> : null}
            {callsQuery.isError ? <p className="text-sm text-error">{getErrorMessage(callsQuery.error)}</p> : null}
            <ul className="space-y-2">
              {(callsQuery.data ?? []).map((call) => (
                <li key={call.id} className="rounded-lg border border-outline-variant/70 px-sm py-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span>{formatDatetime12hDisplay(call.start_time)}</span>
                    {call.linked_to_case ? (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">مرتبطة بالحالة</span>
                    ) : null}
                  </div>
                  <p className="mt-1">
                    {call.user?.name ?? call.mobile_name ?? '—'}
                    {call.mobile_number ? (
                      <>
                        {' · '}
                        <CopyableText value={call.mobile_number} label="رقم الهاتف" />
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
            {savedNote ? <p className="text-sm text-secondary">{savedNote}</p> : null}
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
