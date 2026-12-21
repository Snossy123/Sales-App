import { useBranchFilterOptions } from '../hooks/useBranchFilterOptions'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { SalesInvoice } from '../api/types'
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
import { useAuthStore } from '../stores/authStore'
import { confirmCsvExport, downloadCsv, fetchAllPages, logClientAuditEvent } from '../lib/listExport'
import { invoiceContractSummary } from '../lib/contractFields'
import { maskPhone } from '../lib/pii'
import { userHasPermission } from '../lib/access'

export function InvoiceReviewPage() {
  const branchOptions = useBranchFilterOptions()
  const [branchFilter, setBranchFilter] = useState('')
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const [problemInvoice, setProblemInvoice] = useState<SalesInvoice | null>(null)
  const [problemCaseType, setProblemCaseType] = useState<ContractProblemCaseType | null>(null)
  const [convertInvoice, setConvertInvoice] = useState<SalesInvoice | null>(null)
  const listScopeKey = getUserDataScope(user)
  const [searchParams] = useSearchParams()
  const canViewFullPii = userHasPermission(user, 'customers.view_sensitive') || userHasPermission(user, 'customers.manage') || userHasPermission(user, 'customers.edit')
  const [invoiceSearch, setInvoiceSearch] = useState('')
  const [dateFrom, setDateFrom] = useState(searchParams.get('from') ?? '')
  const [dateTo, setDateTo] = useState(searchParams.get('to') ?? '')

  const [contractKindFilter, setContractKindFilter] = useState('')

  const query = useQuery({
    queryKey: ['sales-invoices', 'review', listScopeKey, dateFrom, dateTo, contractKindFilter, branchFilter, invoiceSearch],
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
      if (contractKindFilter) {
        params['filter[contract_kind]'] = contractKindFilter
      }
      const { data } = await api.get<{ data: SalesInvoice[] }>('/sales-invoices', { params })
      return data.data
    },
    enabled: Boolean(user),
  })

  const filteredRows = useMemo(
    () => sortContractsByDateTime(filterContractListRows(query.data ?? [], invoiceSearch)),
    [query.data, invoiceSearch],
  )

  const hasFilters = Boolean(invoiceSearch || dateFrom || dateTo || contractKindFilter || branchFilter)

  const clearFilters = () => {
    setInvoiceSearch('')
    setDateFrom('')
    setDateTo('')
    setContractKindFilter('')
    setBranchFilter('')
  }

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
            if (contractKindFilter) params['filter[contract_kind]'] = contractKindFilter
            if (!confirmCsvExport('قائمة مراجعة العقود')) return
            const rows = await fetchAllPages<SalesInvoice>('/sales-invoices', params)
            downloadCsv(
              `invoice-review-${new Date().toISOString().slice(0, 10)}.csv`,
              ['رقم العقد', 'العميل', 'الهاتف', 'تاريخ العقد', 'إجمالي التعاقد (شامل التركيب)'],
              rows.map((row) => [
                row.invoice_number ?? row.id,
                row.customer?.name ?? '',
                canViewFullPii ? (row.customer?.phone ?? '') : maskPhone(row.customer?.phone),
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
          selects={[
            { id: 'action-branch', label: 'فرع تنفيذ البيع', value: branchFilter, options: branchOptions, onChange: setBranchFilter },
            {
              id: 'contract-kind',
              label: 'نوع الخدمة',
              value: contractKindFilter,
              options: REVIEW_CONTRACT_KIND_OPTIONS,
              onChange: setContractKindFilter,
            },
          ]}
          showClear={hasFilters}
          onClear={clearFilters}
        />
      }
    >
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
