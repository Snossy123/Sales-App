import { useBranchFilterOptions } from '../hooks/useBranchFilterOptions'
import { Link, useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import { Modal } from '../components/Modal'
import type { SalesInvoice } from '../api/types'
import { ActiveFilterChips, type FilterChipItem } from '../components/ActiveFilterChips'
import { AsyncState } from '../components/AsyncState'
import { ContractProblemWizard } from '../components/contracts/ContractProblemWizard'
import { ContractDeletionError } from '../components/contracts/ContractDeletionError'
import { ConvertCashToInstallmentModal } from '../components/contracts/ConvertCashToInstallmentModal'
import {
  buildContractListColumns,
  contractDateFilterParams,
  contractReviewRowClass,
  defaultContractListActions,
} from '../components/contracts/contractListTable'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { Icon } from '../components/Icon'
import { Pagination } from '../components/Pagination'
import { SalesPageShell } from '../components/SalesPageShell'
import { StartTourButton } from '../components/tour/StartTourButton'
import { usePageTour } from '../hooks/usePageTour'
import {
  type ApiPaginated,
  paginatedMeta,
  paymentStatusOptions,
  reviewStatusOptions,
} from '../lib/sales'
import { getListScopeQueryKey, mergeScopedListParams } from '../lib/dataScope'
import type { ContractProblemCaseType } from '../lib/contractCases'
import { useAuthStore } from '../stores/authStore'
import { userCanPerform } from '../lib/access'
import { REVIEW_CONTRACT_KIND_OPTIONS } from '../lib/contractKinds'
import { confirmCsvExport, downloadCsv, fetchAllPages, logClientAuditEvent } from '../lib/listExport'
import { invoiceContractSummary } from '../lib/contractFields'
import { formatAccountingMoney, formatNumber } from '../lib/format'
import {
  parseMultiIntParam,
  parseMultiParam,
  serializeMultiParam,
  setMultiParam,
} from '../lib/multiSelectQuery'

export function InvoicesPage({ mine = false }: { mine?: boolean } = {}) {
  usePageTour('invoices')
  const branchOptions = useBranchFilterOptions()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const [problemInvoice, setProblemInvoice] = useState<SalesInvoice | null>(null)
  const [problemCaseType, setProblemCaseType] = useState<ContractProblemCaseType | null>(null)
  const [convertInvoice, setConvertInvoice] = useState<SalesInvoice | null>(null)
  const [deleteInvoice, setDeleteInvoice] = useState<SalesInvoice | null>(null)
  const [deleteReason, setDeleteReason] = useState('')
  const [selection, setSelection] = useState<{ scope: string; ids: number[] }>({ scope: '', ids: [] })
  const [bulkDeleteIds, setBulkDeleteIds] = useState<number[] | null>(null)
  const canDelete = userCanPerform(user, 'sales.invoices.delete')
  const deleteMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => api.delete(`/sales-invoices/${id}`, { data: { reason } }),
    onSuccess: async () => {
      setDeleteInvoice(null)
      setDeleteReason('')
      await queryClient.invalidateQueries()
    },
  })
  const resetDeleteMutation = deleteMutation.reset
  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids, reason }: { ids: number[]; reason: string }) => api.post('/sales-invoices/bulk-delete', { ids, reason }),
    onSuccess: async () => {
      setBulkDeleteIds(null)
      setSelection({ scope: '', ids: [] })
      setPage(1)
      await queryClient.invalidateQueries()
    },
  })
  const listScopeKey = getListScopeQueryKey(user)
  const [searchParams, setSearchParams] = useSearchParams()
  const [contractSearch, setContractSearch] = useState(() => searchParams.get('search') ?? '')
  const [page, setPage] = useState(1)

  const selectedReviewStatuses = useMemo(
    () => parseMultiParam(searchParams, 'review_status'),
    [searchParams],
  )
  const selectedPaymentStatuses = useMemo(
    () => parseMultiParam(searchParams, 'payment_status'),
    [searchParams],
  )
  const selectedKinds = useMemo(
    () => parseMultiParam(searchParams, 'kind', ['contract_kind']),
    [searchParams],
  )
  const selectedInstallations = useMemo(
    () => parseMultiParam(searchParams, 'installation_executed'),
    [searchParams],
  )
  const selectedBranches = useMemo(
    () => parseMultiParam(searchParams, 'branch', ['action_branch_id']),
    [searchParams],
  )
  const selectedDeptIds = useMemo(
    () => parseMultiIntParam(searchParams, 'department', ['administration_id']),
    [searchParams],
  )
  const dateFrom = searchParams.get('from') ?? ''
  const dateTo = searchParams.get('to') ?? ''
  const includeNullKind = searchParams.get('include_null_kind') === '1'
  const recognizedForSales = searchParams.get('recognized_for_sales') === '1'
  const excludeCancelled = searchParams.get('exclude_cancelled') === '1'
  const excludeRejected = searchParams.get('exclude_rejected') === '1'

  const statusFilter = serializeMultiParam(selectedReviewStatuses)
  const paymentStatusFilter = serializeMultiParam(selectedPaymentStatuses)
  const contractKindFilter = serializeMultiParam(selectedKinds)
  const installationFilter = serializeMultiParam(selectedInstallations)
  const branchFilter = serializeMultiParam(selectedBranches)
  const deptFilter = serializeMultiParam(selectedDeptIds)

  const query = useQuery({
    queryKey: [
      'sales-invoices',
      mine ? 'mine' : 'all',
      listScopeKey,
      statusFilter,
      paymentStatusFilter,
      contractKindFilter,
      installationFilter,
      branchFilter,
      deptFilter,
      includeNullKind,
      recognizedForSales,
      excludeCancelled,
      excludeRejected,
      dateFrom,
      dateTo,
      contractSearch.trim(),
      page,
    ],
    queryFn: async () => {
      const params = mergeScopedListParams(user, {
        per_page: 25,
        page,
        include: 'customer,distributor,branch,actionBranch,lines',
        ...contractDateFilterParams(dateFrom, dateTo),
      })
      if (branchFilter) params['filter[action_branch_id]'] = branchFilter
      if (deptFilter) params['filter[administration_id]'] = deptFilter
      if (mine) params['filter[mine]'] = '1'
      if (statusFilter) params['filter[review_status]'] = statusFilter
      if (paymentStatusFilter) params['filter[payment_status]'] = paymentStatusFilter
      if (contractKindFilter) params['filter[contract_kind]'] = contractKindFilter
      if (includeNullKind) params['filter[include_null_kind]'] = '1'
      if (recognizedForSales) params['filter[recognized_for_sales]'] = '1'
      if (excludeCancelled) params['filter[exclude_cancelled]'] = '1'
      if (excludeRejected) params['filter[exclude_rejected]'] = '1'
      if (installationFilter) params['filter[installation_executed]'] = installationFilter
      if (contractSearch.trim()) params['filter[search]'] = contractSearch.trim()

      const { data } = await api.get<
        ApiPaginated<SalesInvoice> & { summary?: { filtered_total: number; total_amount: number } }
      >('/sales-invoices', { params })
      return data
    },
    enabled: Boolean(user),
  })

  const meta = query.data ? paginatedMeta(query.data) : null
  const serverSummary = query.data?.summary
  const filteredTotalCount = serverSummary?.filtered_total ?? meta?.total ?? 0
  const displayRows = query.data?.data ?? []
  const hasFilters = Boolean(
    statusFilter ||
      paymentStatusFilter ||
      contractKindFilter ||
      installationFilter ||
      contractSearch ||
      dateFrom ||
      dateTo ||
      branchFilter ||
      deptFilter ||
      recognizedForSales ||
      excludeCancelled ||
      excludeRejected,
  )
  const selectionScope = JSON.stringify([user?.id, mine, listScopeKey, statusFilter, paymentStatusFilter, contractKindFilter, installationFilter, branchFilter, dateFrom, dateTo, page, contractSearch])
  const selectedIds = selection.scope === selectionScope
    ? displayRows.filter((row) => selection.ids.includes(row.id)).map((row) => row.id)
    : []
  const allSelected = displayRows.length > 0 && selectedIds.length === displayRows.length
  const selectionColumns = canDelete ? [{
    key: 'selection',
    header: <input type="checkbox" aria-label="تحديد كل تعاقدات الصفحة" checked={allSelected}
      ref={(input) => { if (input) input.indeterminate = selectedIds.length > 0 && !allSelected }}
      disabled={!displayRows.length || bulkDeleteMutation.isPending}
      onChange={(event) => setSelection({ scope: selectionScope, ids: event.target.checked ? displayRows.map((row) => row.id) : [] })} />,
    render: (row: SalesInvoice) => <input type="checkbox" aria-label={`تحديد التعاقد ${row.invoice_number || row.id}`}
      checked={selectedIds.includes(row.id)} disabled={bulkDeleteMutation.isPending}
      onChange={(event) => setSelection({ scope: selectionScope, ids: event.target.checked ? [...selectedIds, row.id] : selectedIds.filter((id) => id !== row.id) })} />,
  }] : []

  const clearFilters = () => {
    setContractSearch('')
    setSearchParams(new URLSearchParams(), { replace: true })
    setPage(1)
  }

  const updateUrl = (fn: (p: URLSearchParams) => URLSearchParams) => {
    setSearchParams((prev) => fn(prev), { replace: true })
    setPage(1)
  }

  const multiSelects = useMemo(
    () => [
      {
        id: 'installation_executed',
        label: 'حالة التركيب',
        values: selectedInstallations,
        emptyLabel: 'كل حالات التركيب',
        countNoun: 'حالات',
        options: [
          { value: 'true', label: 'تم تنفيذ التركيب' },
          { value: 'false', label: 'لم يتم تنفيذ التركيب' },
        ],
        onChange: (vals: string[]) => updateUrl((p) => setMultiParam(p, 'installation_executed', vals)),
      },
      {
        id: 'contract_kind',
        label: 'نوع الخدمة',
        values: selectedKinds,
        emptyLabel: 'كل الأنواع',
        countNoun: 'أنواع',
        options: REVIEW_CONTRACT_KIND_OPTIONS.filter((o) => o.value),
        onChange: (vals: string[]) => updateUrl((p) => setMultiParam(p, 'kind', vals, ['contract_kind'])),
      },
      {
        id: 'action-branch',
        label: 'فرع تنفيذ البيع',
        values: selectedBranches,
        emptyLabel: 'كل الفروع',
        countNoun: 'فروع',
        options: branchOptions.filter((o) => o.value),
        onChange: (vals: string[]) => updateUrl((p) => setMultiParam(p, 'branch', vals, ['action_branch_id'])),
      },
      {
        id: 'status',
        label: 'حالة المراجعة',
        values: selectedReviewStatuses,
        emptyLabel: 'كل حالات المراجعة',
        countNoun: 'حالات',
        options: reviewStatusOptions.filter((o) => o.value).map((o) => ({ value: o.value, label: o.label })),
        onChange: (vals: string[]) => updateUrl((p) => setMultiParam(p, 'review_status', vals)),
      },
      {
        id: 'payment_status',
        label: 'حالة السداد',
        values: selectedPaymentStatuses,
        emptyLabel: 'كل حالات السداد',
        countNoun: 'حالات',
        options: paymentStatusOptions.filter((o) => o.value).map((o) => ({ value: o.value, label: o.label })),
        onChange: (vals: string[]) => updateUrl((p) => setMultiParam(p, 'payment_status', vals)),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedInstallations, selectedKinds, selectedBranches, selectedReviewStatuses, selectedPaymentStatuses, branchOptions],
  )

  const chips = useMemo<FilterChipItem[]>(() => {
    const list: FilterChipItem[] = []
    if (recognizedForSales) {
      list.push({
        key: 'recognized_for_sales',
        label: 'مبيعات مؤكدة (غير مرفوضة/ملغاة/مرتجعة)',
        onRemove: () =>
          updateUrl((p) => {
            const next = new URLSearchParams(p)
            next.delete('recognized_for_sales')
            return next
          }),
      })
    }
    if (excludeCancelled) {
      list.push({
        key: 'exclude_cancelled',
        label: 'بدون الملغى',
        onRemove: () =>
          updateUrl((p) => {
            const next = new URLSearchParams(p)
            next.delete('exclude_cancelled')
            return next
          }),
      })
    }
    if (excludeRejected) {
      list.push({
        key: 'exclude_rejected',
        label: 'بدون المرفوض',
        onRemove: () =>
          updateUrl((p) => {
            const next = new URLSearchParams(p)
            next.delete('exclude_rejected')
            return next
          }),
      })
    }
    for (const k of selectedKinds) {
      list.push({
        key: `kind-${k}`,
        label: `نوع: ${REVIEW_CONTRACT_KIND_OPTIONS.find((o) => o.value === k)?.label ?? k}`,
        onRemove: () => updateUrl((p) => setMultiParam(p, 'kind', selectedKinds.filter((v) => v !== k), ['contract_kind'])),
      })
    }
    for (const rs of selectedReviewStatuses) {
      list.push({
        key: `rev-${rs}`,
        label: `مراجعة: ${reviewStatusOptions.find((o) => o.value === rs)?.label ?? rs}`,
        onRemove: () => updateUrl((p) => setMultiParam(p, 'review_status', selectedReviewStatuses.filter((v) => v !== rs))),
      })
    }
    for (const ps of selectedPaymentStatuses) {
      list.push({
        key: `pay-${ps}`,
        label: `سداد: ${paymentStatusOptions.find((o) => o.value === ps)?.label ?? ps}`,
        onRemove: () => updateUrl((p) => setMultiParam(p, 'payment_status', selectedPaymentStatuses.filter((v) => v !== ps))),
      })
    }
    for (const b of selectedBranches) {
      list.push({
        key: `branch-${b}`,
        label: `فرع: ${branchOptions.find((o) => o.value === b)?.label ?? b}`,
        onRemove: () => updateUrl((p) => setMultiParam(p, 'branch', selectedBranches.filter((v) => v !== b), ['action_branch_id'])),
      })
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recognizedForSales, excludeCancelled, excludeRejected, selectedKinds, selectedReviewStatuses, selectedPaymentStatuses, selectedBranches, branchOptions])

  const columns = useMemo(
    () =>
      buildContractListColumns({
        showInstallationStatus: true,
        renderActions: (row) =>
          defaultContractListActions(
            row,
            user,
            (invoice, caseType) => {
              setProblemInvoice(invoice)
              setProblemCaseType(caseType ?? null)
            },
            setConvertInvoice,
            canDelete ? (invoice) => { resetDeleteMutation(); setDeleteInvoice(invoice) } : undefined,
          ),
      }),
    [user, canDelete, resetDeleteMutation],
  )

  return (
    <SalesPageShell
      title={mine ? 'تعاقداتي' : 'كل التعاقدات'}
      subtitle={
        mine
          ? 'التعاقدات التي أنشأتها — يمكن التعديل قبل اعتماد المراجعة'
          : 'عرض وتصفية جميع تعاقدات المبيعات'
      }
      actions={
        <>
          <StartTourButton tourId="invoices" />
          <button
            type="button"
            className="inline-flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium"
            onClick={async () => {
              const params = mergeScopedListParams(user, {
                include: 'customer,distributor,branch,actionBranch,lines',
                ...contractDateFilterParams(dateFrom, dateTo),
              })
              if (branchFilter) params['filter[action_branch_id]'] = branchFilter
              if (deptFilter) params['filter[administration_id]'] = deptFilter
              if (mine) params['filter[mine]'] = '1'
              if (statusFilter) params['filter[review_status]'] = statusFilter
              if (paymentStatusFilter) params['filter[payment_status]'] = paymentStatusFilter
              if (contractKindFilter) params['filter[contract_kind]'] = contractKindFilter
              if (includeNullKind) params['filter[include_null_kind]'] = '1'
              if (recognizedForSales) params['filter[recognized_for_sales]'] = '1'
              if (excludeCancelled) params['filter[exclude_cancelled]'] = '1'
              if (excludeRejected) params['filter[exclude_rejected]'] = '1'
              if (installationFilter) params['filter[installation_executed]'] = installationFilter
              if (contractSearch.trim()) params['filter[search]'] = contractSearch.trim()
              if (!confirmCsvExport('قائمة العقود')) return
              const rows = await fetchAllPages<SalesInvoice>('/sales-invoices', params)
              downloadCsv(
                `contracts-${new Date().toISOString().slice(0, 10)}.csv`,
                ['رقم العقد', 'العميل', 'الهاتف', 'التاريخ', 'النوع', 'إجمالي التعاقد (شامل التركيب)', 'التنقلات', 'المتبقي', 'المراجعة'],
                rows.map((row) => {
                  const summary = invoiceContractSummary(row)
                  return [
                    row.invoice_number ?? row.id,
                    row.customer?.name ?? '',
                    row.customer?.phone ?? '',
                    row.invoice_date ?? '',
                    row.contract_kind ?? '',
                    summary.contractAmount,
                    Number(row.transportation_fee ?? 0),
                    row.balance_due ?? '',
                    row.review_status ?? '',
                  ]
                }),
              )
              void logClientAuditEvent({ event: 'csv_exported', resource: 'contracts', row_count: rows.length })
            }}
          >
            تصدير CSV
          </button>
          <Link
            to="/pos"
            data-tour="invoices-create"
            className="inline-flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
          >
            <Icon name="add" size={18} />
            تعاقد جديد
          </Link>
        </>
      }
      filters={
        <FilterBar
          dataTour="invoices-filters"
          search={contractSearch}
          onSearchChange={(value) => {
            setContractSearch(value)
            setPage(1)
          }}
          searchPlaceholder="بحث برقم التعاقد أو العميل أو الهاتف أو الموزع أو فرع التنفيذ..."
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={(value) =>
            updateUrl((p) => {
              const next = new URLSearchParams(p)
              if (value) next.set('from', value)
              else next.delete('from')
              return next
            })
          }
          onDateToChange={(value) =>
            updateUrl((p) => {
              const next = new URLSearchParams(p)
              if (value) next.set('to', value)
              else next.delete('to')
              return next
            })
          }
          dateFromLabel="من تاريخ التعاقد"
          dateToLabel="إلى تاريخ التعاقد"
          multiSelects={multiSelects}
          showClear={hasFilters}
          onClear={clearFilters}
        />
      }
    >
      {!query.isLoading && (
        <ActiveFilterChips
          totalLabel={recognizedForSales ? 'إجمالي المبيعات المؤكدة' : 'إجمالي التعاقدات'}
          totalValue={formatNumber(filteredTotalCount)}
          secondaryTotal={serverSummary ? `إجمالي القيمة: ${formatAccountingMoney(serverSummary.total_amount)}` : undefined}
          scopeLabel={selectedBranches.length > 0 ? selectedBranches.map((b) => branchOptions.find((o) => o.value === b)?.label ?? b).join('، ') : 'كل الفروع ضمن نطاقك'}
          definitionLabel={dateFrom || dateTo ? `الفترة: ${dateFrom || '—'} إلى ${dateTo || '—'}` : undefined}
          chips={chips}
          onClearAll={clearFilters}
        />
      )}
      <div data-tour="invoices-results">
        {canDelete && <div className="mb-md flex flex-wrap items-center gap-sm">
          <button type="button" className="rounded-lg border border-outline-variant px-md py-sm text-sm" disabled={!displayRows.length || bulkDeleteMutation.isPending}
            onClick={() => setSelection({ scope: selectionScope, ids: allSelected ? [] : displayRows.map((row) => row.id) })}>{allSelected ? 'إلغاء تحديد الكل' : 'تحديد كل تعاقدات الصفحة'}</button>
          <span className="text-sm">المحدد: {selectedIds.length}</span>
          <button type="button" disabled={!selectedIds.length || bulkDeleteMutation.isPending}
            className="rounded-lg bg-error px-md py-sm text-sm font-bold text-on-error disabled:opacity-50"
            onClick={() => { bulkDeleteMutation.reset(); setBulkDeleteIds([...selectedIds]) }}>مسح التعاقدات المحددة</button>
        </div>}
        <AsyncState
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
        >
          <div className="overflow-x-auto">
            <DataTable<SalesInvoice & Record<string, unknown>>
              dataTour="invoices-table"
              data={displayRows as (SalesInvoice & Record<string, unknown>)[]}
              keyExtractor={(row) => row.id}
              striped={false}
              rowClassName={(row) => contractReviewRowClass(row.review_status)}
              emptyMessage={
                hasFilters
                  ? 'لا توجد تعاقدات مطابقة'
                  : mine
                    ? 'لا توجد تعاقدات أنشأتها بعد'
                    : 'لا توجد تعاقدات'
              }
              columns={[...selectionColumns, ...columns]}
            />
          </div>
          {meta && (
            <Pagination
              currentPage={meta.current_page}
              lastPage={meta.last_page}
              total={meta.total}
              onPageChange={setPage}
            />
          )}
        </AsyncState>
      </div>
      {problemInvoice && (
        <ContractProblemWizard
          invoice={problemInvoice}
          open
          initialCaseType={problemCaseType}
          onClose={() => {
            setProblemInvoice(null)
            setProblemCaseType(null)
          }}
          onComplete={() => {
            setProblemInvoice(null)
            setProblemCaseType(null)
            queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
            queryClient.invalidateQueries({ queryKey: ['contract-cases'] })
          }}
        />
      )}
      <ConvertCashToInstallmentModal
        invoice={convertInvoice}
        open={Boolean(convertInvoice)}
        onClose={() => setConvertInvoice(null)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })}
      />
      <Modal open={Boolean(bulkDeleteIds)} onClose={() => { if (!bulkDeleteMutation.isPending) setBulkDeleteIds(null) }} title="مسح التعاقدات المحددة" size="sm">
        <p className="mb-md text-sm">سيتم حذف {bulkDeleteIds?.length ?? 0} تعاقد وإلغاء معاملاتها. أجهزة البيع الجديد ترجع للمخزون، وأجهزة الخدمات والتجديد تظل لدى العميل، ونقل الملكية يرجع للمالك السابق. لا يمكن استعادة المعاملات من سلة المهملات. إذا تعذّر إلغاء أي تعاقد، لن يتم حذف أي تعاقد من المجموعة.</p>
        <label className="mb-md block text-sm">
          سبب الحذف
          <textarea className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-xs" rows={3} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
        </label>
        {bulkDeleteMutation.isError && <ContractDeletionError error={bulkDeleteMutation.error} onOpenContract={() => setBulkDeleteIds(null)} />}
        <div className="flex justify-end gap-sm">
          <button type="button" disabled={bulkDeleteMutation.isPending} onClick={() => setBulkDeleteIds(null)}>إلغاء</button>
          <button type="button" className="rounded-lg bg-error px-md py-sm text-sm font-bold text-on-error" disabled={bulkDeleteMutation.isPending || deleteReason.trim().length < 3} onClick={() => { if (bulkDeleteIds?.length) bulkDeleteMutation.mutate({ ids: bulkDeleteIds, reason: deleteReason.trim() }) }}>{bulkDeleteMutation.isPending ? 'جارٍ المسح...' : 'مسح وإلغاء المعاملات'}</button>
        </div>
      </Modal>
      <Modal open={Boolean(deleteInvoice)} onClose={() => { if (!deleteMutation.isPending) { setDeleteInvoice(null); setDeleteReason('') } }} title="حذف العقد وإلغاء معاملاته" size="sm">
        <p className="mb-md text-sm">سيتم حذف التعاقد {deleteInvoice?.invoice_number || `#${deleteInvoice?.id}`} وإلغاء مدفوعاته وأقساطه وقيوده وعمولاته ومهام الدعم. {deleteInvoice?.contract_kind === 'ownership_transfer' ? 'تعود الملكية للمالك السابق، ويظل الجهاز مباعًا وتظل أقساط التعاقد الأصلي.' : ['mixed', 'subscription_renewal', 'external_device'].includes(deleteInvoice?.contract_kind ?? '') ? 'يظل جهاز العميل وبياناته كما هي.' : 'ترجع أجهزة التعاقد إلى المخزون.'} لا يمكن استعادة المعاملات من سلة المهملات.</p>
        <label className="mb-md block text-sm">
          سبب الحذف
          <textarea className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-xs" rows={3} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
        </label>
        {deleteMutation.isError && <ContractDeletionError error={deleteMutation.error} onOpenContract={() => setDeleteInvoice(null)} />}
        <div className="flex justify-end gap-sm">
          <button type="button" className="btn" disabled={deleteMutation.isPending} onClick={() => { setDeleteInvoice(null); setDeleteReason('') }}>إلغاء</button>
          <button type="button" className="rounded-lg bg-error px-md py-sm text-sm font-bold text-on-error" disabled={deleteMutation.isPending || deleteReason.trim().length < 3} onClick={() => { if (deleteInvoice) deleteMutation.mutate({ id: deleteInvoice.id, reason: deleteReason.trim() }) }}>{deleteMutation.isPending ? 'جارٍ الحذف...' : 'حذف وإلغاء المعاملات'}</button>
        </div>
      </Modal>
    </SalesPageShell>
  )
}
