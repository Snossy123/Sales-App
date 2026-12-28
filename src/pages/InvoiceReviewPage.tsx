import { useBranchFilterOptions } from '../hooks/useBranchFilterOptions'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { SalesInvoice } from '../api/types'
import { ActiveFilterChips, type FilterChipItem } from '../components/ActiveFilterChips'
import { AsyncState } from '../components/AsyncState'
import { ContractProblemWizard } from '../components/contracts/ContractProblemWizard'
import { ConvertCashToInstallmentModal } from '../components/contracts/ConvertCashToInstallmentModal'
import {
  buildContractListColumns,
  contractDateFilterParams,
  contractReviewRowClass,
  filterContractListRows,
  reviewOnlyContractListActions,
  sortContractsByDateTime,
} from '../components/contracts/contractListTable'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { SalesPageShell } from '../components/SalesPageShell'
import type { ContractProblemCaseType } from '../lib/contractCases'
import { getUserDataScope, mergeInvoiceReviewListParams } from '../lib/dataScope'
import { CONTRACT_KINDS, REVIEW_CONTRACT_KIND_OPTIONS } from '../lib/contractKinds'
import { formatNumber } from '../lib/format'
import {
  parseMultiIntParam,
  parseMultiParam,
  serializeMultiParam,
  setMultiParam,
} from '../lib/multiSelectQuery'
import { useAuthStore } from '../stores/authStore'
import { confirmCsvExport, downloadCsv, fetchAllPages, logClientAuditEvent } from '../lib/listExport'
import { invoiceContractSummary } from '../lib/contractFields'

export function InvoiceReviewPage() {
  const branchOptions = useBranchFilterOptions()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const [problemInvoice, setProblemInvoice] = useState<SalesInvoice | null>(null)
  const [problemCaseType, setProblemCaseType] = useState<ContractProblemCaseType | null>(null)
  const [convertInvoice, setConvertInvoice] = useState<SalesInvoice | null>(null)
  const listScopeKey = getUserDataScope(user)
  const [searchParams, setSearchParams] = useSearchParams()
  const [invoiceSearch, setInvoiceSearch] = useState('')
  const [dateFrom, setDateFrom] = useState(searchParams.get('from') ?? '')
  const [dateTo, setDateTo] = useState(searchParams.get('to') ?? '')

  const selectedBranches = useMemo(
    () => parseMultiParam(searchParams, 'branch', ['action_branch_id']),
    [searchParams],
  )
  const selectedDeptIds = useMemo(
    () => parseMultiIntParam(searchParams, 'department', ['administration_id']),
    [searchParams],
  )
  const selectedKinds = useMemo(
    () => parseMultiParam(searchParams, 'kind', ['contract_kind']),
    [searchParams],
  )
  const includeBranchOrAction = searchParams.get('include_branch_or_action') === '1'

  const branchFilter = serializeMultiParam(selectedBranches)
  const deptFilter = serializeMultiParam(selectedDeptIds)
  const contractKindFilter = serializeMultiParam(selectedKinds)

  const query = useQuery({
    queryKey: ['sales-invoices', 'review', listScopeKey, dateFrom, dateTo, contractKindFilter, branchFilter, deptFilter, includeBranchOrAction, invoiceSearch],
    queryFn: async () => {
      const params = mergeInvoiceReviewListParams(user, {
        per_page: 100,
        include: 'customer,distributor,branch,lines',
        'filter[review_status]': 'pending',
        'filter[status]': 'confirmed',
        ...contractDateFilterParams(dateFrom, dateTo),
      })
      if (invoiceSearch.trim()) params['filter[search]'] = invoiceSearch.trim()
      if (branchFilter) params['filter[action_branch_id]'] = branchFilter
      if (deptFilter) params['filter[administration_id]'] = deptFilter
      if (includeBranchOrAction) params['filter[include_branch_or_action]'] = '1'
      if (contractKindFilter) {
        params['filter[contract_kind]'] = contractKindFilter
      }
      const { data } = await api.get<{
        data: SalesInvoice[]
        total?: number
        summary?: { filtered_total: number; total_amount: number }
      }>('/sales-invoices', { params })
      return data
    },
    enabled: Boolean(user),
  })

  const filteredRows = useMemo(
    () => sortContractsByDateTime(filterContractListRows(query.data?.data ?? [], invoiceSearch)),
    [query.data?.data, invoiceSearch],
  )
  const serverTotal = query.data?.summary?.filtered_total ?? query.data?.total ?? filteredRows.length

  const hasFilters = Boolean(invoiceSearch || dateFrom || dateTo || selectedKinds.length || selectedBranches.length || selectedDeptIds.length)

  const clearFilters = () => {
    setInvoiceSearch('')
    setDateFrom('')
    setDateTo('')
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const chips = useMemo<FilterChipItem[]>(() => {
    const items: FilterChipItem[] = []
    for (const k of selectedKinds) {
      const opt = REVIEW_CONTRACT_KIND_OPTIONS.find((o) => o.value === k)
      items.push({
        key: `kind-${k}`,
        label: `النوع: ${opt?.label ?? k}`,
        onRemove: () =>
          setSearchParams((p) => setMultiParam(p, 'kind', selectedKinds.filter((v) => v !== k), ['contract_kind']), { replace: true }),
      })
    }
    for (const b of selectedBranches) {
      const opt = branchOptions.find((o) => o.value === b)
      items.push({
        key: `branch-${b}`,
        label: `فرع: ${opt?.label ?? b}`,
        onRemove: () =>
          setSearchParams((p) => setMultiParam(p, 'branch', selectedBranches.filter((v) => v !== b), ['action_branch_id']), { replace: true }),
      })
    }
    return items
  }, [selectedKinds, selectedBranches, branchOptions, setSearchParams])

  const columns = useMemo(
    () =>
      buildContractListColumns({
        showInstallationStatus: true,
        renderActions: (row) =>
          reviewOnlyContractListActions(
            row,
            user,
            (invoice, caseType) => {
              setProblemInvoice(invoice)
              setProblemCaseType(caseType ?? null)
            },
            setConvertInvoice,
          ),
      }),
    [user],
  )

  return (
    <SalesPageShell
      title="مراجعة التعاقدات"
      subtitle={`${CONTRACT_KINDS.map((item) => item.label).join(' · ')} — اختر تعاقداً للمراجعة`}
      actions={
        <button
          type="button"
          className="inline-flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium"
          onClick={async () => {
            const params = mergeInvoiceReviewListParams(user, {
              include: 'customer,distributor,branch,lines',
              'filter[review_status]': 'pending',
              'filter[status]': 'confirmed',
              ...contractDateFilterParams(dateFrom, dateTo),
            })
            if (invoiceSearch.trim()) params['filter[search]'] = invoiceSearch.trim()
            if (branchFilter) params['filter[action_branch_id]'] = branchFilter
            if (deptFilter) params['filter[administration_id]'] = deptFilter
            if (includeBranchOrAction) params['filter[include_branch_or_action]'] = '1'
            if (contractKindFilter) params['filter[contract_kind]'] = contractKindFilter
            if (!confirmCsvExport('قائمة مراجعة العقود')) return
            const rows = await fetchAllPages<SalesInvoice>('/sales-invoices', params)
            downloadCsv(
              `invoice-review-${new Date().toISOString().slice(0, 10)}.csv`,
              ['رقم العقد', 'العميل', 'الهاتف', 'تاريخ العقد', 'إجمالي التعاقد (شامل التركيب)'],
              rows.map((row) => [
                row.invoice_number ?? row.id,
                row.customer?.name ?? '',
                row.customer?.phone ?? '',
                row.invoice_date ?? '',
                invoiceContractSummary(row).contractAmount,
              ]),
            )
            void logClientAuditEvent({ event: 'csv_exported', resource: 'invoice_review', row_count: rows.length })
          }}
        >
          تصدير CSV
        </button>
      }
      filters={
        <FilterBar
          search={invoiceSearch}
          onSearchChange={setInvoiceSearch}
          searchPlaceholder="بحث برقم العقد أو اسم العميل أو رقم الهاتف أو الموزع..."
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={setDateFrom}
          onDateToChange={setDateTo}
          dateFromLabel="من تاريخ التعاقد"
          dateToLabel="إلى تاريخ التعاقد"
          multiSelects={[
            {
              id: 'action-branch',
              label: 'فروع تنفيذ البيع',
              values: selectedBranches,
              options: branchOptions.filter((o) => o.value),
              emptyLabel: 'كل الفروع',
              countNoun: 'فروع',
              onChange: (vals) =>
                setSearchParams((p) => setMultiParam(p, 'branch', vals, ['action_branch_id']), { replace: true }),
            },
            {
              id: 'contract-kind',
              label: 'أنواع الخدمة',
              values: selectedKinds,
              options: REVIEW_CONTRACT_KIND_OPTIONS.filter((o) => o.value),
              emptyLabel: 'كل أنواع الخدمة',
              countNoun: 'أنواع',
              onChange: (vals) =>
                setSearchParams((p) => setMultiParam(p, 'kind', vals, ['contract_kind']), { replace: true }),
            },
          ]}
          showClear={hasFilters}
          onClear={clearFilters}
        />
      }
    >
      {!query.isLoading && (
        <ActiveFilterChips
          totalLabel="إجمالي تعاقدات بانتظار المراجعة"
          totalValue={formatNumber(serverTotal)}
          scopeLabel={selectedBranches.length > 0 ? selectedBranches.map((b) => branchOptions.find((o) => o.value === b)?.label ?? b).join('، ') : 'كل الفروع ضمن نطاقك'}
          definitionLabel="عقود مؤكدة بانتظار المراجعة"
          chips={chips}
          onClearAll={clearFilters}
        />
      )}
      <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
        <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
          <DataTable<SalesInvoice & Record<string, unknown>>
            data={filteredRows as (SalesInvoice & Record<string, unknown>)[]}
            keyExtractor={(row) => row.id}
            pageSize={10}
            striped={false}
            rowClassName={(row) => contractReviewRowClass(row.review_status)}
            emptyMessage={
              hasFilters ? 'لا توجد تعاقدات مطابقة' : 'لا توجد تعاقدات بانتظار المراجعة'
            }
            columns={columns}
          />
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
    </SalesPageShell>
  )
}
