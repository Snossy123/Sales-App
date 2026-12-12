import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ServiceEvaluationRequest, ServiceEvaluationRequestStatus } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { FilterBar } from '../../../components/FilterBar'
import { PageHeader } from '../../../components/PageHeader'
import { Pagination } from '../../../components/Pagination'
import { StatusBadge } from '../../../components/StatusBadge'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { formatDate } from '../../../lib/accounting'
import { EVALUATION_STATUS_LABELS, listEvaluationRequests } from '../api'

const STATUS_OPTIONS = [
  { value: 'pending', label: EVALUATION_STATUS_LABELS.pending },
  { value: 'completed', label: EVALUATION_STATUS_LABELS.completed },
  { value: 'unreachable', label: EVALUATION_STATUS_LABELS.unreachable },
  { value: '', label: 'الكل' },
]

export function EvaluationQueuePage() {
  const [statusFilter, setStatusFilter] = useState<ServiceEvaluationRequestStatus | ''>('pending')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search.trim(), 300)

  const query = useQuery({
    queryKey: ['review', 'evaluation-requests', statusFilter, debouncedSearch, dateFrom, dateTo, page],
    queryFn: () =>
      listEvaluationRequests({
        status: statusFilter,
        search: debouncedSearch || undefined,
        executed_from: dateFrom || undefined,
        executed_to: dateTo || undefined,
        page,
        per_page: 15,
      }),
  })

  const rows = query.data?.data ?? []
  const hasFilters = Boolean(search || dateFrom || dateTo || statusFilter !== 'pending')

  const clearFilters = () => {
    setStatusFilter('pending')
    setSearch('')
    setDateFrom('')
    setDateTo('')
    setPage(1)
  }

  return (
    <div>
      <PageHeader
        title="تقييم العملاء"
        subtitle="العملاء الذين يحتاجون أخذ رأيهم بعد تركيب الجهاز"
      />

      <FilterBar
        search={search}
        onSearchChange={(value) => {
          setSearch(value)
          setPage(1)
        }}
        searchPlaceholder="بحث برقم العقد أو اسم العميل أو الهاتف..."
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDateFromChange={(value) => {
          setDateFrom(value)
          setPage(1)
        }}
        onDateToChange={(value) => {
          setDateTo(value)
          setPage(1)
        }}
        dateFromLabel="من تاريخ التنفيذ"
        dateToLabel="إلى تاريخ التنفيذ"
        selects={[
          {
            id: 'status',
            label: 'الحالة',
            value: statusFilter,
            options: STATUS_OPTIONS,
            onChange: (value) => {
              setStatusFilter(value as ServiceEvaluationRequestStatus | '')
              setPage(1)
            },
          },
        ]}
        showClear={hasFilters}
        onClear={clearFilters}
      />

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<ServiceEvaluationRequest & Record<string, unknown>>
          data={rows as (ServiceEvaluationRequest & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          emptyMessage={hasFilters ? 'لا توجد تقييمات مطابقة للفلاتر المحددة' : 'لا يوجد عملاء بانتظار التقييم'}
          columns={[
            { key: 'customer_name', header: 'العميل', render: (row) => row.customer_name ?? '—' },
            {
              key: 'customer_phone',
              header: 'الهاتف',
              className: 'tabular-nums',
              render: (row) => row.customer_phone ?? '—',
            },
            {
              key: 'invoice_number',
              header: 'العقد',
              render: (row) =>
                row.sales_invoice_id ? (
                  <Link
                    to={`/contracts/${row.sales_invoice_id}`}
                    dir="ltr"
                    className="text-primary hover:underline"
                  >
                    {row.invoice_number ?? `#${row.sales_invoice_id}`}
                  </Link>
                ) : (
                  row.invoice_number ?? '—'
                ),
            },
            {
              key: 'executed_at',
              header: 'تاريخ التنفيذ',
              render: (row) => (row.executed_at ? formatDate(row.executed_at) : '—'),
            },
            { key: 'technician_name', header: 'الفني', render: (row) => row.technician_name ?? '—' },
            {
              key: 'vehicle_info',
              header: 'المركبة',
              render: (row) => row.vehicle_info ?? row.serial_number ?? '—',
            },
            {
              key: 'status',
              header: 'الحالة',
              render: (row) => (
                <StatusBadge status={row.status} label={EVALUATION_STATUS_LABELS[row.status]} />
              ),
            },
            {
              key: 'actions',
              header: '',
              render: (row) =>
                row.status === 'pending' ? (
                  <Link
                    to={`/review/evaluation-queue/${row.id}`}
                    className="rounded-lg bg-primary px-md py-1.5 text-sm font-bold text-on-primary"
                  >
                    تسجيل التقييم
                  </Link>
                ) : (
                  <Link
                    to={`/review/evaluation-queue/${row.id}`}
                    className="text-sm text-primary hover:underline"
                  >
                    عرض
                  </Link>
                ),
            },
          ]}
        />
        {query.data && (
          <Pagination
            currentPage={query.data.current_page}
            lastPage={query.data.last_page}
            total={query.data.total}
            onPageChange={setPage}
          />
        )}
      </AsyncState>
    </div>
  )
}
