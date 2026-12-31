import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { CrmCallLog, SalesInvoice } from '../api/types'
import { mergeUniqueCaseRows, type ContractCasesCursorPage } from '../lib/contractCasesPagination'
import {
  contractCaseStatusLabels,
  contractCaseTypeLabels,
} from '../lib/contractStatus'
import { useAuthStore } from '../stores/authStore'
import { userCanCrud } from '../lib/access'
import { Modal } from '../components/Modal'
import { ToastBanner } from '../components/ToastBanner'
import { RevertContractCaseModal } from '../components/contracts/RevertContractCaseModal'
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
import { FilterSelect } from '../components/FilterSelect'
import { RowActionsMenu, type RowActionItem } from '../components/RowActionsMenu'
import { CallLogFormModal } from '../modules/crm/components/CallLogFormModal'
import { formatDatetime12hDisplay } from '../lib/datetime12h'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import {
  formatRelativeAgeAr,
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
  sales_invoice?: Pick<SalesInvoice, 'id' | 'invoice_number' | 'warehouse_id' | 'contract_status'> & {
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

  const [expandedNoteId, setExpandedNoteId] = useState<number | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [callsCase, setCallsCase] = useState<ContractCaseRow | null>(null)
  const [savedNote, setSavedNote] = useState<string | null>(null)
  const [revertTarget, setRevertTarget] = useState<ContractCaseRow | null>(null)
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
      queryClient.invalidateQueries({ queryKey: ['inventory'] }),
      queryClient.invalidateQueries({ queryKey: ['product-units'] }),
      queryClient.invalidateQueries({ queryKey: ['gps-stock'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['customers'] }),
    ])
  }

  const revertMutation = useMutation({
    mutationFn: async ({ id, note }: { id: number; note: string }) => {
      await api.post(`/contract-cases/${id}/revert`, { note })
    },
    onSuccess: async (_data, vars) => {
      setRevertError(null)
      setRevertTarget(null)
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

  const query = useInfiniteQuery({
    queryKey: [
      'contract-cases',
      'infinite',
      debouncedSearch,
      typeFilter,
      statusFilter,
      stageFilter,
      subReasonFilter,
      dateFrom,
      dateTo,
      quickFilter,
      sortOrder,
    ],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await api.get<ContractCasesCursorPage<ContractCaseRow>>('/contract-cases', {
        signal,
        params: {
          pagination: 'cursor',
          per_page: 20,
          sort: sortOrder,
          ...(quickFilter !== 'all' ? { quick_filter: quickFilter } : {}),
          ...(pageParam ? { cursor: pageParam } : {}),
          ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
          ...(typeFilter ? { case_type: typeFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(stageFilter ? { execution_stage: stageFilter } : {}),
          ...(subReasonFilter ? { sub_reason: subReasonFilter } : {}),
          ...(dateFrom ? { date_from: dateFrom } : {}),
          ...(dateTo ? { date_to: dateTo } : {}),
        },
      })
      return data
    },
    getNextPageParam: (lastPage) => (lastPage.has_more && lastPage.next_cursor ? lastPage.next_cursor : undefined),
  })

  const filteredAndSortedRows = useMemo(
    () => mergeUniqueCaseRows(query.data?.pages),
    [query.data?.pages],
  )
  const totalCount = query.data?.pages?.[0]?.total ?? 0
  const counts = query.data?.pages?.[0]?.counts ?? { open: 0, preliminary: 0, sla: 0, today: 0 }

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query

  // Reset table scroll to top whenever filters/search/sort change
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0
    }
  }, [debouncedSearch, typeFilter, statusFilter, stageFilter, subReasonFilter, dateFrom, dateTo, quickFilter, sortOrder])

  // Load next cursor batch automatically before reaching the end of the table scroll container
  useEffect(() => {
    const sentinel = sentinelRef.current
    const root = scrollContainerRef.current
    if (!sentinel || !root || !hasNextPage || isFetchingNextPage || isFetchNextPageError) {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPage()
        }
      },
      { root, rootMargin: '200px', threshold: 0 },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError, filteredAndSortedRows.length])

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
    <div className="flex h-full min-h-0 flex-col gap-sm overflow-hidden">
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-xs">
        <div className="flex flex-wrap items-center gap-sm">
          <h1 className="text-xl font-bold text-on-surface sm:text-2xl">قسم المشاكل</h1>
          <span className="inline-flex items-center rounded-full bg-surface-container-high px-2.5 py-0.5 text-sm font-semibold tabular-nums text-on-surface">
            {totalCount} نتيجة
          </span>
        </div>
        <p className="w-full text-[13px] text-on-surface-variant">
          حالات الدعم والاسترجاع والاستبدال وإلغاء التعاقد — مرتبة افتراضيًا بالمفتوحة ثم الأقدم
        </p>
      </header>

      {/* Quick KPI / sort strip */}
      <div data-tour="problems-quick-filters" className="shrink-0 grid grid-cols-2 gap-xs sm:grid-cols-4">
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

      {/* Compact single-row filters on wide screens; clean 2-row wrap on medium/narrow screens with zero overflow */}
      <div data-tour="problems-filters" className="shrink-0 rounded-xl border border-outline-variant bg-surface-container-lowest p-2">
        <div className="flex flex-wrap items-center gap-1.5 xl:flex-nowrap">
          <div className="relative min-w-[140px] flex-1 basis-[180px] xl:basis-auto">
            <Icon name="search" size={15} className="pointer-events-none absolute start-2 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="عقد / عميل / تلفون / سيريال…"
              aria-label="بحث في المشاكل"
              className="h-9 w-full min-w-0 rounded-lg border border-outline-variant bg-surface pe-2 ps-7 text-[13px] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <FilterSelect
            value={typeFilter}
            onChange={setTypeFilter}
            ariaLabel="النوع"
            placeholder="كل الأنواع"
            options={Object.entries(contractCaseTypeLabels).map(([value, label]) => ({ value, label }))}
          />

          <FilterSelect
            value={statusFilter}
            onChange={setStatusFilter}
            ariaLabel="الحالة"
            placeholder="كل الحالات"
            options={Object.entries(contractCaseStatusLabels).map(([value, label]) => ({ value, label }))}
          />

          <FilterSelect
            value={stageFilter}
            onChange={setStageFilter}
            ariaLabel="المرحلة"
            placeholder="كل المراحل"
            options={[
              { value: 'preliminary', label: 'مبدئي' },
              { value: 'finalized', label: 'نهائي' },
              { value: 'cancelled', label: 'ملغي' },
            ]}
          />

          <FilterSelect
            value={subReasonFilter}
            onChange={setSubReasonFilter}
            ariaLabel="السبب الفرعي"
            placeholder="كل الأسباب الفرعية"
            className="max-w-[150px]"
            options={SUB_REASON_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
          />

          <label className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-outline-variant bg-surface px-1.5 text-xs text-on-surface-variant">
            <span>من</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="من تاريخ"
              className="w-[106px] bg-transparent text-xs tabular-nums text-on-surface focus:outline-none"
            />
          </label>

          <label className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-outline-variant bg-surface px-1.5 text-xs text-on-surface-variant">
            <span>إلى</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="إلى تاريخ"
              className="w-[106px] bg-transparent text-xs tabular-nums text-on-surface focus:outline-none"
            />
          </label>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearAllFilters}
              title="مسح الفلاتر"
              className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-outline-variant bg-surface px-2 text-xs font-semibold text-on-surface hover:bg-surface-container-low"
            >
              <Icon name="close" size={14} />
              <span>مسح</span>
            </button>
          ) : null}
        </div>
      </div>

      {actionSuccess ? (
        <ToastBanner
          message={actionSuccess}
          onDismiss={() => setActionSuccess(null)}
        />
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
        <div data-tour="problems-table" className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
          <div ref={scrollContainerRef} className="min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[1000px] table-fixed border-separate border-spacing-0 text-sm">
              <colgroup>
                <col className="w-[22%]" />
                <col className="w-[14%]" />
                <col className="w-[11%]" />
                <col className="w-[25%]" />
                <col className="w-[13%]" />
                <col className="w-[15%]" />
              </colgroup>
              <thead className="sticky top-0 z-20 bg-surface-container-low text-xs font-bold text-on-surface shadow-[0_1px_0_0_var(--color-outline-variant)]">
                <tr>
                  <th className="whitespace-nowrap border-b border-outline-variant bg-surface-container-low px-sm py-3 text-start">العميل / العقد</th>
                  <th className="whitespace-nowrap border-b border-outline-variant bg-surface-container-low px-sm py-3 text-start">النوع / المرحلة</th>
                  <th className="whitespace-nowrap border-b border-outline-variant bg-surface-container-low px-sm py-3 text-start">الحالة</th>
                  <th className="border-b border-outline-variant bg-surface-container-low px-sm py-3 text-start">السبب والملاحظة</th>
                  <th className="whitespace-nowrap border-b border-outline-variant bg-surface-container-low px-sm py-3 text-start">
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
                  <th className="sticky end-0 top-0 z-30 whitespace-nowrap border-b border-s border-outline-variant bg-surface-container-low px-sm py-3 text-start">
                    إجراءات
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
              {filteredAndSortedRows.map((row) => {
                const isPreliminaryOpen =
                  row.execution_stage === 'preliminary' &&
                  row.status !== 'cancelled' &&
                  row.status !== 'completed' &&
                  row.sales_invoice?.contract_status !== 'returned'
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
                      <div className="flex items-center gap-1.5">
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

                        <RowActionsMenu
                          ariaLabel={`المزيد من إجراءات الحالة #${row.id}`}
                          items={[
                            {
                              id: 'calls',
                              label: 'المكالمات',
                              icon: 'call',
                              onSelect: () => setCallsCase(row),
                            },
                            ...(isPreliminaryOpen
                              ? [
                                  {
                                    id: 'cancel-preliminary',
                                    label:
                                      row.case_type === 'return'
                                        ? 'إلغاء الاسترجاع'
                                        : 'إلغاء الاستبدال / إرجاع الحالة',
                                    icon: 'cancel',
                                    danger: true,
                                    dividerBefore: true,
                                    onSelect: () => setCancelPrelimTarget(row),
                                  } satisfies RowActionItem,
                                ]
                              : []),
                            ...(!isPreliminaryOpen && REVERTIBLE.has(row.status)
                              ? [
                                  {
                                    id: 'revert',
                                    label: 'إرجاع الحالة',
                                    icon: 'undo',
                                    danger: true,
                                    dividerBefore: true,
                                    disabled: revertMutation.isPending,
                                    onSelect: () => {
                                      setRevertError(null)
                                      setRevertTarget(row)
                                    },
                                  } satisfies RowActionItem,
                                ]
                              : []),
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                )
              })}
              </tbody>
            </table>
            {/* IntersectionObserver sentinel for infinite scroll */}
            <div ref={sentinelRef} className="h-4 w-full" aria-hidden="true" />
          </div>

          {/* Sticky table footer with progress, loading, end state, and retry */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-sm border-t border-outline-variant bg-surface-container-low/60 px-md py-2 text-xs text-on-surface-variant">
            <span className="tabular-nums">
              عرض <strong className="text-on-surface">{filteredAndSortedRows.length}</strong> من أصل{' '}
              <strong className="text-on-surface">{totalCount}</strong>
            </span>

            {isFetchingNextPage ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-primary">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
                جاري تحميل دفعة إضافية…
              </span>
            ) : isFetchNextPageError ? (
              <div className="flex items-center gap-sm text-error">
                <span>تعذر تحميل الدفعة التالية (الصفوف المحملة محفوظة).</span>
                <button
                  type="button"
                  onClick={() => void fetchNextPage()}
                  className="rounded-md border border-error/40 bg-surface-container-lowest px-2.5 py-1 text-xs font-semibold text-error hover:bg-error/5"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : hasNextPage ? (
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                className="rounded-md border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                تحميل المزيد
              </button>
            ) : (
              <span className="font-medium text-on-surface-variant">
                تم عرض جميع النتائج
              </span>
            )}
          </div>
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

      <RevertContractCaseModal
        target={revertTarget}
        pending={revertMutation.isPending}
        apiError={revertError}
        onClose={() => {
          setRevertTarget(null)
          setRevertError(null)
        }}
        onSubmit={(id, note) => revertMutation.mutate({ id, note })}
      />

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
