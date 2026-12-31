import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Branch, PaginatedResponse } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { KpiCard } from '../components/KpiCard'
import { Pagination } from '../components/Pagination'
import { SalesPageShell } from '../components/SalesPageShell'
import { PaymentOriginLink } from '../components/payments/PaymentOriginLink'
import { RefundPaymentModal, type RefundPaymentTarget } from '../components/payments/RefundPaymentModal'
import { openPaymentReceiptPrint } from '../lib/paymentReceipt'
import { isAnyAdmin, userCanPerform } from '../lib/access'
import { canPickBranch } from '../lib/dataScope'
import { paymentMethodLabels, paymentSourceFilterOptions, paymentSourceLabels } from '../lib/paymentSources'
import { useAuthStore } from '../stores/authStore'
import { confirmCsvExport, downloadCsv, fetchAllPages, logClientAuditEvent } from '../lib/listExport'

export interface PaymentTransactionRow {
  id: number
  transaction_number: string
  amount: string | number
  refund_of_id?: number | null
  refunded_amount?: string | number
  status: string
  payment_source?: string
  source_label?: string
  payment_method?: string
  paid_at?: string
  customer?: { name?: string }
  sales_invoice?: { id?: number; invoice_number?: string }
}

interface PaymentsListResponse extends PaginatedResponse<PaymentTransactionRow> {
  total_amount?: string | number
  total_expenses?: string | number
  net_amount?: string | number
}

type PaymentPeriod = 'day' | 'week' | 'month' | 'year' | 'custom'
type ChannelFilter = '' | 'cash' | 'transfer'

const periodOptions: { id: PaymentPeriod; label: string }[] = [
  { id: 'day', label: 'يوم' },
  { id: 'week', label: 'أسبوع' },
  { id: 'month', label: 'شهر' },
  { id: 'year', label: 'سنة' },
  { id: 'custom', label: 'مخصص' },
]

function formatMoney(value: string | number | undefined) {
  return Number(value ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })
}

function formatPaidAt(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const day = date.toLocaleDateString('en-GB', { numberingSystem: 'latn' })
  const time = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    numberingSystem: 'latn',
  })
  return `${day} ${time}`
}

export function PaymentsPage() {
  const user = useAuthStore((s) => s.user)
  const canRefund = userCanPerform(user, 'payments.refund')
  const canSeeOnePercent = isAnyAdmin(user)
  const isSales =
    user?.roles?.some((role) => role.name === 'Sales') || user?.demo_role === 'sales'
  const showBranchFilter = canPickBranch(user) && !isSales
  const [statusFilter, setStatusFilter] = useState('active')
  const [sourceFilters, setSourceFilters] = useState<string[]>([])
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('')
  const [methodFilter, setMethodFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [period, setPeriod] = useState<PaymentPeriod>('day')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [refundTarget, setRefundTarget] = useState<RefundPaymentTarget | null>(null)

  const customReady = period !== 'custom' || Boolean(dateFrom || dateTo)

  const transferMethodsQuery = useQuery({
    queryKey: ['collection-accounts', 'active', 'payment-methods'],
    enabled: !isSales,
    queryFn: async () => {
      const { data } = await api.get<{ data: { payment_method: string; is_active?: boolean }[] }>(
        '/collection-accounts/active',
      )
      return [...new Set(data.data.map((account) => account.payment_method).filter(Boolean))]
    },
  })

  const branchesQuery = useQuery({
    queryKey: ['branches', 'payments-filter'],
    enabled: showBranchFilter,
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 100, 'filter[is_active]': 1 },
      })
      return data.data
    },
  })

  const paymentsQuery = useQuery({
    queryKey: [
      'payment-transactions',
      statusFilter,
      sourceFilters,
      channelFilter,
      methodFilter,
      branchFilter,
      period,
      dateFrom,
      dateTo,
      search,
      page,
      isSales,
    ],
    enabled: customReady,
    queryFn: async () => {
      const params: Record<string, string | number | string[]> = { per_page: 15, page }
      if (statusFilter) params.status = statusFilter
      if (sourceFilters.length > 0) {
        params.payment_source = sourceFilters
      }
      if (!isSales && channelFilter) params.channel = channelFilter
      if (!isSales && channelFilter === 'transfer' && methodFilter) params.payment_method = methodFilter
      if (showBranchFilter && branchFilter) params.branch_id = Number(branchFilter)
      if (search.trim()) params.search = search.trim()
      if (period === 'custom') {
        if (dateFrom) params.paid_from = dateFrom
        if (dateTo) params.paid_to = dateTo
      } else {
        params.period = period
      }
      const { data } = await api.get<PaymentsListResponse>('/payment-transactions', { params })
      return data
    },
  })

  const rows = paymentsQuery.data?.data ?? []
  const totalAmount = Number(paymentsQuery.data?.total_amount ?? 0)
  const totalExpenses = Number(paymentsQuery.data?.total_expenses ?? 0)
  const netAmount = Number(paymentsQuery.data?.net_amount ?? totalAmount - totalExpenses)
  const onePercentAmount = Math.round(totalAmount * 0.01 * 100) / 100
  const hasFilters =
    Boolean(search.trim()) ||
    statusFilter !== 'active' ||
    sourceFilters.length > 0 ||
    channelFilter !== '' ||
    methodFilter !== '' ||
    branchFilter !== '' ||
    period !== 'day' ||
    Boolean(dateFrom || dateTo)

  return (
    <SalesPageShell
      title="سجل المدفوعات"
      subtitle="عرض عمليات التحصيل وأوامر الدفع"
      actions={
        <button
          type="button"
          className="rounded-lg border border-outline-variant px-md py-sm text-sm font-medium"
          onClick={async () => {
            const params: Record<string, string | number | string[]> = {}
            if (statusFilter) params.status = statusFilter
            if (sourceFilters.length > 0) params.payment_source = sourceFilters
            if (!isSales && channelFilter) params.channel = channelFilter
            if (!isSales && channelFilter === 'transfer' && methodFilter) params.payment_method = methodFilter
            if (showBranchFilter && branchFilter) params.branch_id = Number(branchFilter)
            if (search.trim()) params.search = search.trim()
            if (period === 'custom') {
              if (dateFrom) params.paid_from = dateFrom
              if (dateTo) params.paid_to = dateTo
            } else {
              params.period = period
            }
            if (!confirmCsvExport('سجل المدفوعات')) return
            const rows = await fetchAllPages<PaymentTransactionRow>('/payment-transactions', params)
            downloadCsv(
              `payments-${new Date().toISOString().slice(0, 10)}.csv`,
              ['الرقم', 'العميل', 'العقد', 'المبلغ', 'المصدر', 'الحالة', 'التاريخ'],
              rows.map((row) => [
                row.transaction_number,
                row.customer?.name ?? '',
                row.sales_invoice?.invoice_number ?? '',
                row.amount,
                row.source_label ?? row.payment_source ?? '',
                row.status,
                row.paid_at ?? '',
              ]),
            )
            void logClientAuditEvent({ event: 'csv_exported', resource: 'payments', row_count: rows.length })
          }}
        >
          تصدير CSV
        </button>
      }
    >
      <div className="mb-md flex flex-wrap items-center gap-sm">
        <span className="text-xs font-medium text-on-surface-variant">الفترة:</span>
        <div className="flex flex-wrap gap-1 rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
          {periodOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setPeriod(opt.id)
                setPage(1)
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                period === opt.id
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <FilterBar
        search={search}
        onSearchChange={(value) => {
          setSearch(value)
          setPage(1)
        }}
        searchPlaceholder="بحث بالعميل"
        dateFrom={period === 'custom' ? dateFrom : undefined}
        dateTo={period === 'custom' ? dateTo : undefined}
        onDateFromChange={
          period === 'custom'
            ? (value) => {
                setDateFrom(value)
                setPage(1)
              }
            : undefined
        }
        onDateToChange={
          period === 'custom'
            ? (value) => {
                setDateTo(value)
                setPage(1)
              }
            : undefined
        }
        selects={[
          ...(!isSales
            ? [
                {
                  id: 'channel',
                  label: 'كاش أو تحويل',
                  value: channelFilter,
                  onChange: (value: string) => {
                    setChannelFilter(value as ChannelFilter)
                    setMethodFilter('')
                    setPage(1)
                  },
                  options: [
                    { value: '', label: 'الكل' },
                    { value: 'cash', label: 'كاش' },
                    { value: 'transfer', label: 'تحويل' },
                  ],
                },
              ]
            : []),
          ...(!isSales && channelFilter === 'transfer'
            ? [
                {
                  id: 'payment_method',
                  label: 'طريقة الدفع',
                  value: methodFilter,
                  onChange: (value: string) => {
                    setMethodFilter(value)
                    setPage(1)
                  },
                  options: [
                    { value: '', label: 'كل طرق التحويل' },
                    ...(transferMethodsQuery.data ?? []).map((method) => ({
                      value: method,
                      label: paymentMethodLabels[method] ?? method,
                    })),
                  ],
                },
              ]
            : []),
          ...(showBranchFilter
            ? [
                {
                  id: 'branch',
                  label: 'الفرع',
                  value: branchFilter,
                  onChange: (value: string) => {
                    setBranchFilter(value)
                    setPage(1)
                  },
                  options: [
                    { value: '', label: 'كل الفروع' },
                    ...(branchesQuery.data ?? []).map((branch) => ({
                      value: String(branch.id),
                      label: branch.name_ar || branch.name,
                    })),
                  ],
                },
              ]
            : []),
          {
            id: 'status',
            label: 'الحالة',
            value: statusFilter,
            onChange: (value) => {
              setStatusFilter(value)
              setPage(1)
            },
            options: [
              { value: '', label: 'الكل' },
              { value: 'active', label: 'نشط' },
              { value: 'refunded', label: 'مُسترد' },
            ],
          },
        ]}
        multiSelects={[
          {
            id: 'payment_source',
            label: 'المصدر',
            values: sourceFilters,
            emptyLabel: 'كل المصادر',
            countNoun: 'مصادر',
            options: paymentSourceFilterOptions,
            onChange: (values) => {
              setSourceFilters(values)
              setPage(1)
            },
          },
        ]}
        showClear={hasFilters}
        onClear={() => {
          setStatusFilter('active')
          setSourceFilters([])
          setChannelFilter('')
          setMethodFilter('')
          setBranchFilter('')
          setPeriod('day')
          setDateFrom('')
          setDateTo('')
          setSearch('')
          setPage(1)
        }}
      />

      {customReady && paymentsQuery.data ? (
        <div className={`mb-md grid gap-sm sm:grid-cols-2 ${canSeeOnePercent ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
          <KpiCard
            label="إجمالي المدفوعات"
            value={`${formatMoney(totalAmount)} ج.م`}
            icon="payments"
          />
          <KpiCard
            label="إجمالي المصروفات"
            value={`${formatMoney(totalExpenses)} ج.م`}
            icon="account_balance_wallet"
          />
          <KpiCard
            label="الصافي"
            value={`${formatMoney(netAmount)} ج.م`}
            icon="account_balance"
            alert={netAmount < 0}
          />
          {canSeeOnePercent && (
            <KpiCard
              label="1% من الإجمالي"
              value={`${formatMoney(onePercentAmount)} ج.م`}
              icon="percent"
            />
          )}
        </div>
      ) : null}

      {customReady ? (
        <AsyncState isLoading={paymentsQuery.isLoading} isError={paymentsQuery.isError} error={paymentsQuery.error}>
          <DataTable<PaymentTransactionRow>
            data={rows}
            keyExtractor={(r) => r.id}
            emptyMessage="لا توجد مدفوعات"
            columns={[
              { key: 'transaction_number', header: 'رقم العملية' },
              { key: 'customer', header: 'العميل', render: (r) => r.customer?.name ?? '—' },
              {
                key: 'invoice',
                header: 'فاتورة',
                render: (r) => (
                  <PaymentOriginLink invoiceId={r.sales_invoice?.id}>
                    {r.sales_invoice?.invoice_number ?? '—'}
                  </PaymentOriginLink>
                ),
              },
              {
                key: 'source',
                header: 'المصدر',
                render: (r) => (
                  <PaymentOriginLink invoiceId={r.sales_invoice?.id}>
                    {r.source_label || paymentSourceLabels[r.payment_source ?? ''] || r.payment_source || '—'}
                  </PaymentOriginLink>
                ),
              },
              { key: 'paid_at', header: 'تاريخ العملية', render: (r) => formatPaidAt(r.paid_at) },
              {
                key: 'amount',
                header: 'المبلغ',
                render: (r) => formatMoney(r.amount),
              },
              { key: 'status', header: 'الحالة' },
              {
                key: 'actions',
                header: '',
                render: (r) => (
                  <div className="flex flex-wrap gap-2">
                    {Number(r.amount) !== 0 ? (
                      <button
                        type="button"
                        onClick={() => openPaymentReceiptPrint(r.id, { reprint: true })}
                        className="text-sm text-primary hover:underline"
                      >
                        {r.status === 'void' || r.status === 'voided' || r.refund_of_id || r.status === 'refunded'
                          ? 'مستند عكسي'
                          : 'إعادة طباعة'}
                      </button>
                    ) : null}
                    {canRefund && r.status === 'active' && Number(r.amount) > 0 ? (
                      <button
                        type="button"
                        onClick={() => setRefundTarget(r)}
                        title="عكس التحصيل أو استرداد الدفعة بسبب موثق"
                        className="text-sm text-error hover:underline"
                      >
                        عكس التحصيل
                      </button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
          {paymentsQuery.data ? (
            <Pagination
              currentPage={paymentsQuery.data.current_page}
              lastPage={paymentsQuery.data.last_page}
              total={paymentsQuery.data.total}
              onPageChange={setPage}
            />
          ) : null}
        </AsyncState>
      ) : (
        <p className="text-sm text-on-surface-variant">حدد تاريخ البداية أو النهاية لعرض المدفوعات.</p>
      )}

      <RefundPaymentModal
        payment={refundTarget}
        open={refundTarget !== null}
        onClose={() => setRefundTarget(null)}
      />
    </SalesPageShell>
  )
}
