import { Link, useNavigate } from 'react-router-dom'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { api } from '../api/client'
import type { DashboardInstallmentSummary, DashboardStats, GpsProduct, PaginatedResponse, Branch } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { DataTable, type Column } from '../components/DataTable'
import {
  DashboardPeriodFilter,
  invoicesLabelForPeriod,
  recentInvoicesEmptyForPeriod,
  recentInvoicesTitleForPeriod,
  salesLabelForPeriod,
  type DashboardPeriod,
} from '../components/DashboardPeriodFilter'
import { Icon } from '../components/Icon'
import { InsightBanner } from '../components/InsightBanner'
import { KpiCard } from '../components/KpiCard'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { StartTourButton } from '../components/tour/StartTourButton'
import { StatusBadge } from '../components/StatusBadge'
import { usePageTour } from '../hooks/usePageTour'
import { saveInstallmentCollectionFocus } from '../lib/installmentCollectionFocus'
import { computeDashboardInsights } from '../lib/pageStats'
import { canAccessRoute, getUserRole } from '../lib/permissions'
import { canPickAdministration, canPickBranch, getScopedBranchIds } from '../lib/dataScope'
import { formatCalendarYmd } from '../lib/format'
import { formatMoney } from '../lib/theme'
import { contractStatusLabel } from '../lib/contractStatus'
import { confirmCsvExport, dashboardPeriodRange, downloadCsv, logClientAuditEvent } from '../lib/listExport'
import { buildQueryUrl } from '../lib/multiSelectQuery'
import { useContextStore } from '../stores/contextStore'
import { useOrgSettingsStore } from '../stores/orgSettingsStore'
import { useAuthStore } from '../stores/authStore'

function dashboardContractAmount(row: {
  total?: unknown
  transportation_fee?: unknown
  ownership_transfer?: { remaining_balance_at_transfer?: unknown } | null
}): number {
  const total = Number(row.total ?? 0)
  const fee = Number(row.transportation_fee ?? 0)
  const transferred = Number(row.ownership_transfer?.remaining_balance_at_transfer ?? 0)
  return Math.max(0, Math.round((total - fee + transferred) * 100) / 100)
}

function dashboardContractStatus(row: Record<string, unknown>): { status: string; label?: string } {
  if (String(row.review_status ?? '') === 'pending') {
    return { status: 'pending_review', label: 'بانتظار المراجعة' }
  }
  const contractStatus = String(row.contract_status ?? '')
  if (contractStatus && contractStatus !== 'active') {
    return { status: contractStatus, label: contractStatusLabel(contractStatus) }
  }
  if (contractStatus === 'active') {
    return { status: 'active', label: 'نشط' }
  }
  return { status: String(row.status ?? '') }
}

function daysOverdueFromRow(row: DashboardInstallmentSummary): number {
  if (row.days_overdue != null) return row.days_overdue
  const due = new Date(row.due_date)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  due.setHours(0, 0, 0, 0)
  return Math.max(0, Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24)))
}

const quickActions = [
  { to: '/pos', icon: 'point_of_sale', label: 'بيع جديد', roles: ['super_admin', 'admin', 'sales'] },
  { to: '/customers/add', icon: 'group_add', label: 'عميل جديد', roles: ['super_admin', 'admin', 'sales'] },
  { to: '/invoices/review', icon: 'fact_check', label: 'مراجعة التعاقدات', roles: ['super_admin', 'admin', 'reviewer'] },
  { to: '/installments', icon: 'payments', label: 'تحصيل الأقساط', roles: ['super_admin', 'collector'] },
  { to: '/inventory', icon: 'inventory_2', label: 'المخزون', roles: ['super_admin', 'admin', 'sales'] },
]

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-sm text-sm font-bold tracking-wide text-on-surface-variant">{children}</h2>
  )
}

export function DashboardPage() {
  usePageTour('dashboard')
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const general = useOrgSettingsStore((s) => s.general)
  const currency = general?.currency ?? 'EGP'
  const locale = general?.default_locale === 'en' ? 'en-US' : 'ar-EG'
  const role = getUserRole(user)
  const showReviews = role === 'super_admin' || role === 'admin' || role === 'reviewer'
  const canAccessInstallments = canAccessRoute('/installments', user)
  const userCanPickBranch = canPickBranch(user)
  const userCanPickAdministration = canPickAdministration(user)
  const departments = useContextStore((s) => s.departments)
  const fmtMoney = useCallback((value: number) => formatMoney(value, currency, locale), [currency, locale])
  const fmtDate = useCallback((value: string) => formatCalendarYmd(value), [])
  const visibleActions = quickActions.filter((a) => a.roles.includes(role))

  const [period, setPeriod] = useState<DashboardPeriod>('month')
  const [administrationFilter, setAdministrationFilter] = useState<number | ''>('')
  const [branchFilter, setBranchFilter] = useState<number | ''>('')
  const [overduePage, setOverduePage] = useState(1)
  const [overdueOpen, setOverdueOpen] = useState(false)

  const handleAdministrationChange = (nextAdmin: number | '') => {
    setAdministrationFilter(nextAdmin)
    setBranchFilter('')
    setOverduePage(1)
  }

  const handleBranchChange = (nextBranch: number | '') => {
    setBranchFilter(nextBranch)
    setOverduePage(1)
  }

  const branchesQuery = useQuery({
    queryKey: ['branches', 'dashboard-filter', user?.id],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 100, 'filter[is_active]': 1 },
      })
      return data.data
    },
    enabled: Boolean(user),
  })

  const branchOptions = useMemo(() => {
    const branches = branchesQuery.data ?? []
    const scopedIds = getScopedBranchIds(user, branches)
    const scopedBranches = scopedIds
      ? branches.filter((branch) => scopedIds.includes(branch.id))
      : branches
    if (administrationFilter !== '') {
      return scopedBranches.filter(
        (branch) => (branch.administration_id) === administrationFilter,
      )
    }
    return scopedBranches
  }, [branchesQuery.data, user, administrationFilter])

  const showBranchFilter = branchOptions.length > 1 || userCanPickBranch

  const query = useQuery({
    queryKey: ['dashboard', period, administrationFilter, branchFilter, overduePage],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        period,
        overdue_page: overduePage,
        overdue_per_page: 10,
      }
      if (administrationFilter !== '') params.administration_id = administrationFilter
      if (branchFilter !== '') params.branch_id = branchFilter
      const { data } = await api.get<DashboardStats>('/dashboard', { params })
      return data
    },
    placeholderData: keepPreviousData,
  })

  const gpsProductQuery = useQuery({
    queryKey: ['gps-product'],
    queryFn: async () => {
      const { data } = await api.get<GpsProduct>('/gps-product')
      return data
    },
    retry: (failureCount, error) => {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return false
      }
      return failureCount < 2
    },
  })

  const last3Months = query.data?.last_3_months ?? []
  const prev = query.data?.previous_period
  const periodRange = dashboardPeriodRange(period)
  const scopeParams = {
    department: administrationFilter !== '' ? administrationFilter : undefined,
    branch: branchFilter !== '' ? branchFilter : undefined,
  }
  const availableUnitsTo = canAccessRoute('/inventory', user)
    ? buildQueryUrl('/inventory/units', {
        ...scopeParams,
        state: ['central_available', 'sellable'],
      })
    : undefined
  const invoicesPeriodTo = buildQueryUrl('/invoices', {
    ...scopeParams,
    kind: ['new_contract'],
    include_null_kind: true,
    exclude_cancelled: true,
    exclude_rejected: true,
    from: periodRange?.from,
    to: periodRange?.to,
  })
  const salesPeriodTo = buildQueryUrl('/invoices', {
    ...scopeParams,
    kind: ['new_contract'],
    include_null_kind: true,
    recognized_for_sales: true,
    from: periodRange?.from,
    to: periodRange?.to,
  })
  const customersTo = buildQueryUrl('/customers', scopeParams)
  const reviewPeriodTo = buildQueryUrl('/invoices/review', {
    ...scopeParams,
    include_branch_or_action: true,
  })
  const overdueTo = canAccessInstallments
    ? buildQueryUrl('/installments', {
        ...scopeParams,
        tier: ['overdue'],
        active_only: true,
        scope: branchFilter !== '' ? 'branch' : administrationFilter !== '' ? 'department' : 'all',
      })
    : undefined
  const dueSoonTo = canAccessInstallments
    ? buildQueryUrl('/installments', {
        ...scopeParams,
        tier: ['due_soon'],
        active_only: true,
        scope: branchFilter !== '' ? 'branch' : administrationFilter !== '' ? 'department' : 'all',
      })
    : undefined
  const outstandingTo = canAccessInstallments
    ? buildQueryUrl('/installments', {
        ...scopeParams,
        balance_mode: 'confirmed',
        scope: branchFilter !== '' ? 'branch' : administrationFilter !== '' ? 'department' : 'all',
      })
    : undefined

  const formatChangeTrend = (change: number | null | undefined) => {
    if (change == null) return undefined
    const sign = change > 0 ? '+' : ''
    return `${sign}${change}% عن الفترة السابقة`
  }

  const insights = useMemo(
    () =>
      query.data
        ? computeDashboardInsights(query.data, showReviews, gpsProductQuery.data?.min_stock_level)
        : [],
    [query.data, showReviews, gpsProductQuery.data?.min_stock_level],
  )

  const overdueList = query.data?.overdue_installments_list ?? []
  const overdueMeta = query.data?.overdue_installments_meta ?? null
  const overdueTotal = overdueMeta?.total ?? query.data?.overdue_installments ?? 0
  const hasOverdue = (query.data?.overdue_installments ?? 0) > 0 || overdueTotal > 0

  const overdueColumns = useMemo(
    () =>
      [
        {
          key: 'customer_name',
          header: 'العميل',
          className: 'text-start font-medium',
          render: (row: Record<string, unknown>) => {
            const inv = row.sales_invoice as { customer?: { name?: string } | null } | null | undefined
            return String(row.customer_name ?? inv?.customer?.name ?? '—')
          },
        },
        {
          key: 'invoice_number',
          header: 'رقم العقد',
          className: 'text-start whitespace-nowrap',
          render: (row: Record<string, unknown>) => {
            const inv = row.sales_invoice as { id?: number; invoice_number?: string } | null | undefined
            const invoiceId = Number(row.sales_invoice_id ?? inv?.id ?? 0)
            const num = String(row.invoice_number ?? inv?.invoice_number ?? (invoiceId ? `#${invoiceId}` : '—'))
            if (invoiceId) {
              return (
                <Link
                  to={`/contracts/${invoiceId}`}
                  dir="ltr"
                  className="inline-block font-mono text-xs font-semibold text-primary hover:underline"
                >
                  {num}
                </Link>
              )
            }
            return num
          },
        },
        {
          key: 'remaining',
          header: 'المتبقي',
          className: 'text-start whitespace-nowrap tabular-nums font-medium',
          render: (row: Record<string, unknown>) => {
            const remaining =
              row.remaining ?? Number(row.amount) - Number(row.paid_amount ?? 0)
            return fmtMoney(Number(remaining))
          },
        },
        {
          key: 'status',
          header: 'الحالة',
          className: 'text-center whitespace-nowrap',
          render: () => <StatusBadge status="overdue" />,
        },
        {
          key: 'due_date',
          header: 'تاريخ الاستحقاق',
          className: 'text-start whitespace-nowrap tabular-nums',
          render: (row: Record<string, unknown>) => (
            <span dir="ltr" className="inline-block">
              {fmtDate(String(row.due_date))}
            </span>
          ),
        },
        {
          key: 'days_overdue',
          header: 'أيام من الاستحقاق',
          className: 'text-start whitespace-nowrap tabular-nums',
          render: (row: Record<string, unknown>) => {
            const days = daysOverdueFromRow(row as unknown as DashboardInstallmentSummary)
            return (
              <span className="font-semibold text-error">{days} يوم</span>
            )
          },
        },
        {
          key: 'action',
          header: 'إجراء',
          className: 'text-center whitespace-nowrap',
          render: (row: Record<string, unknown>) => {
            const inv = row.sales_invoice as
              | { id?: number; invoice_number?: string; customer?: { id?: number; name?: string } | null }
              | null
              | undefined
            const invoiceId = Number(row.sales_invoice_id ?? inv?.id ?? 0)
            const customerName = String(row.customer_name ?? inv?.customer?.name ?? '').trim()
            const invoiceNumber = String(row.invoice_number ?? inv?.invoice_number ?? '').trim()
            const customerId = Number(row.customer_id ?? inv?.customer?.id ?? 0)
            const rowBranchId = row.branch_id != null ? Number(row.branch_id) : null

            if (!canAccessInstallments && !invoiceId) {
              return <span className="text-on-surface-variant">—</span>
            }

            const handleCollect = () => {
              if (canAccessInstallments) {
                saveInstallmentCollectionFocus({
                  customerId,
                  selectedBranchId: branchFilter === '' ? (rowBranchId ?? null) : branchFilter,
                  customerSearch: customerName || invoiceNumber,
                  statusFilter: '',
                  contractTierFilter: 'overdue',
                  collectionStatusFilter: '',
                  collectorFilter: [],
                  sortByReminder: false,
                })
                navigate('/installments')
              } else if (invoiceId) {
                navigate(`/contracts/${invoiceId}`)
              }
            }

            return (
              <button
                type="button"
                onClick={handleCollect}
                className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
              >
                <Icon name="payments" size={14} />
                <span>تحصيل</span>
              </button>
            )
          },
        },
      ] satisfies Column<Record<string, unknown>>[],
    [fmtMoney, fmtDate, canAccessInstallments, branchFilter, navigate],
  )

  const todayLabel = new Intl.DateTimeFormat('ar-EG', {
    numberingSystem: 'latn',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

  return (
    <div>
      <PageHeader
        title="لوحة التحكم"
        subtitle={`${todayLabel} — نظرة عامة على المبيعات والمخزون والعقود`}
        actions={
          <>
            <StartTourButton tourId="dashboard" />
            <button
              type="button"
              className="rounded-lg border border-outline-variant px-md py-sm text-sm font-medium"
              onClick={() => {
                if (!query.data) return
                if (!confirmCsvExport('ملخص لوحة التحكم', 8)) return
                void logClientAuditEvent({ event: 'csv_exported', resource: 'dashboard', row_count: 8 })
                downloadCsv(
                  `dashboard-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['المؤشر', 'القيمة', 'التعريف'],
                  [
                    ['مخزون GPS المتاح', query.data.available_units ?? '', 'وحدات قابلة للبيع في المخازن الظاهرة لنطاقك'],
                    ['مبيعات الفترة', query.data.sales_today ?? '', 'عدد تعاقدات الأجهزة الجديدة المؤكدة غير المرفوضة في الفترة'],
                    ['عقود الفترة', query.data.invoices_today ?? '', 'عدد تعاقدات الأجهزة الجديدة في الفترة'],
                    ['إجمالي العملاء', query.data.customers_count ?? '', 'نفس نطاق قائمة العملاء'],
                    ['تعاقدات بانتظار المراجعة', query.data.pending_reviews ?? '', 'عقود مؤكدة بانتظار المراجعة بلا فلتر فترة، بنفس قائمة المراجعة'],
                    ['عقود متأخرة', query.data.overdue_installments ?? '', 'نفس تصنيف التحصيل بعد فترة السماح مع استبعاد المعلّق والمنقول'],
                    ['مستحقة هذا الأسبوع', query.data.due_this_week ?? '', 'نفس شريحة مستحق قريباً في التحصيل'],
                    ['رصيد مستحق', query.data.outstanding_balance ?? '', 'المتبقي مرة واحدة بعد استبعاد أصل المصدر المنقول'],
                  ],
                )
              }}
            >
              تصدير CSV
            </button>
          </>
        }
      />

      {visibleActions.length > 0 && (
        <div
          data-tour="dashboard-quick-actions"
          className="mb-md grid grid-cols-2 gap-sm sm:grid-cols-3 lg:grid-cols-5"
        >
          {visibleActions.map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className="flex items-center gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest px-sm py-sm text-sm font-medium text-on-surface transition-colors hover:border-primary/30 hover:bg-primary/5"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon name={action.icon} size={20} className="no-flip" />
              </div>
              {action.label}
            </Link>
          ))}
        </div>
      )}

      <DashboardPeriodFilter
        value={period}
        onChange={setPeriod}
        administrationValue={administrationFilter}
        onAdministrationChange={handleAdministrationChange}
        administrations={departments}
        showAdministrationFilter={userCanPickAdministration && departments.length > 0}
        branchValue={branchFilter}
        onBranchChange={handleBranchChange}
        branches={branchOptions}
        showBranchFilter={showBranchFilter && branchOptions.length > 0}
      />

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        {query.data && (
          <>
            {insights.length > 0 && (
              <div className="mb-md space-y-sm">
                {insights.map((insight) => (
                  <InsightBanner
                    key={insight.message}
                    message={insight.message}
                    variant={insight.variant}
                    to={insight.to}
                  />
                ))}
              </div>
            )}

            <SectionTitle>المخزون والمبيعات</SectionTitle>
            <div
              data-tour="dashboard-kpis"
              className="mb-md grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-4"
            >
              <KpiCard
                to={availableUnitsTo}
                label="مخزون GPS المتاح"
                value={query.data.available_units}
                icon="gps_fixed"
                hint="وحدات قابلة للبيع: مركزي متاح + فروع متاحة ضمن النطاق المختار"
                hintAsTooltip
              />
              <KpiCard
                to={salesPeriodTo}
                label={salesLabelForPeriod(period)}
                value={query.data.sales_today}
                icon="payments"
                hint="تعاقدات أجهزة جديدة مؤكدة غير مرفوضة/ملغاة/مرتجعة في الفترة"
                hintAsTooltip
                trend={formatChangeTrend(prev?.sales_change_percent)}
                trendUp={(prev?.sales_change_percent ?? 0) >= 0}
              />
              <KpiCard
                to={invoicesPeriodTo}
                label={invoicesLabelForPeriod(period)}
                value={query.data.invoices_today}
                icon="receipt_long"
                hint="تعاقدات أجهزة جديدة غير مرفوضة/ملغاة في فترة الفاتورة"
                hintAsTooltip
                trend={formatChangeTrend(prev?.invoices_change_percent)}
                trendUp={(prev?.invoices_change_percent ?? 0) >= 0}
              />
              <KpiCard
                to={customersTo}
                label="إجمالي العملاء"
                value={query.data.customers_count}
                icon="group"
                hint="نفس نطاق قائمة العملاء: الشركة أو إدارة/فرع المستخدم"
                hintAsTooltip
              />
            </div>

            <SectionTitle>العقود والتحصيل</SectionTitle>
            <div className="mb-md grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-4">
              {showReviews && (
                <KpiCard
                  to={reviewPeriodTo}
                  label="تعاقدات بانتظار المراجعة"
                  value={query.data.pending_reviews ?? 0}
                  icon="fact_check"
                  hint="عقود مؤكدة بانتظار المراجعة (كل الأنواع) بلا فلتر فترة"
                  hintAsTooltip
                  trend={(query.data.pending_reviews ?? 0) > 0 ? 'تحتاج مراجعة' : undefined}
                  trendUp={false}
                  alert={(query.data.pending_reviews ?? 0) > 0}
                />
              )}
              <KpiCard
                to={overdueTo}
                label="عقود متأخرة"
                value={query.data.overdue_installments}
                icon="warning"
                hint="نفس تعريف التحصيل: القسط الحالي بعد فترة السماح، مستبعداً المعلّق والمنقول والملغى"
                hintAsTooltip
                trend={query.data.overdue_installments > 0 ? 'يتطلب متابعة' : undefined}
                trendUp={false}
              />
              <KpiCard
                to={dueSoonTo}
                label="مستحقة هذا الأسبوع"
                value={query.data.due_this_week}
                icon="event"
                hint="نفس شريحة مستحق قريباً في التحصيل: القسط الحالي داخل فترة السماح حتى اليوم"
                hintAsTooltip
              />
              <KpiCard
                to={outstandingTo}
                label="رصيد مستحق"
                value={fmtMoney(query.data.outstanding_balance)}
                icon="account_balance"
                hint="متبقي الأقساط المؤكدة غير المرفوضة؛ عقود النقل لا تُحسب مرتين"
                hintAsTooltip
              />
            </div>

            {hasOverdue && (
              <section
                data-tour="dashboard-overdue"
                className="mb-md overflow-hidden rounded-xl border border-error/30 bg-error/5"
              >
                <div className={`flex flex-wrap items-center justify-between gap-sm p-md ${overdueOpen ? 'pb-0' : ''}`}>
                  <button
                    type="button"
                    onClick={() => setOverdueOpen((v) => !v)}
                    aria-expanded={overdueOpen}
                    className="flex flex-1 items-center gap-sm text-start"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-error/15 text-error">
                      <Icon name="warning" size={22} />
                    </div>
                    <div className="flex-1">
                      <h2 className="text-base font-bold text-on-surface">العقود المتأخرة في السداد</h2>
                      <p className="text-xs text-on-surface-variant">
                        {overdueTotal} عقد تجاوز تاريخ الاستحقاق — مرتبة من الأقدم استحقاقاً
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-error/30 bg-surface-container-lowest px-sm py-1.5 text-xs font-semibold text-error">
                      {overdueOpen ? 'إخفاء القائمة' : 'عرض القائمة'}
                      <Icon
                        name="expand_more"
                        size={18}
                        className={`transition-transform ${overdueOpen ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </button>
                  <Link
                    to="/installments"
                    className="shrink-0 rounded-lg bg-error px-md py-sm text-sm font-bold text-on-error hover:opacity-90"
                  >
                    متابعة التحصيل
                  </Link>
                </div>

                {overdueOpen && (
                  <div className="p-md pt-sm">
                    <DataTable
                      data={overdueList as unknown as Record<string, unknown>[]}
                      keyExtractor={(row) => Number(row.id)}
                      columns={overdueColumns}
                      emptyMessage="لا توجد عقود متأخرة"
                    />
                    <Pagination
                      currentPage={overdueMeta?.current_page ?? overduePage}
                      lastPage={overdueMeta?.last_page ?? Math.max(1, Math.ceil(overdueTotal / 10))}
                      total={overdueTotal}
                      onPageChange={setOverduePage}
                    />
                  </div>
                )}
              </section>
            )}

            <div className="mb-md grid grid-cols-1 gap-md xl:grid-cols-2">
              {last3Months.length > 0 && (
                <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
                  <h3 className="mb-xs text-sm font-bold text-on-surface">آخر 3 أشهر</h3>
                  <p className="mb-sm text-xs text-on-surface-variant">مبيعات مؤكدة · عدد المبيعات المؤكدة · تحصيل · نسبة التحصيل</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-outline-variant text-xs text-on-surface-variant">
                          <th className="px-xs py-sm text-start font-medium whitespace-nowrap">الشهر</th>
                          <th className="px-xs py-sm text-start font-medium whitespace-nowrap">المبيعات</th>
                          <th className="px-xs py-sm text-start font-medium whitespace-nowrap">مبيعات مؤكدة</th>
                          <th className="px-xs py-sm text-start font-medium whitespace-nowrap">تحصيل</th>
                          <th className="px-xs py-sm text-center font-medium whitespace-nowrap">نسبة التحصيل</th>
                        </tr>
                      </thead>
                      <tbody>
                        {last3Months.map((row) => {
                          const rate =
                            row.collection_rate ??
                            (row.sales > 0 ? Math.round((row.collections / row.sales) * 1000) / 10 : null)
                          const rateBadgeClass =
                            rate == null
                              ? 'text-on-surface-variant'
                              : rate >= 80
                                ? 'bg-emerald-100 text-emerald-800'
                                : rate >= 50
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-red-100 text-red-800'

                          return (
                            <tr key={row.month} className="border-b border-outline-variant/60 last:border-0">
                              <td className="px-xs py-sm text-start font-medium whitespace-nowrap text-on-surface">
                                {row.label}
                              </td>
                              <td className="px-xs py-sm text-start whitespace-nowrap tabular-nums text-on-surface">
                                {fmtMoney(row.sales)}
                              </td>
                              <td className="px-xs py-sm text-start whitespace-nowrap tabular-nums text-on-surface">
                                {row.invoices_count}
                              </td>
                              <td className="px-xs py-sm text-start whitespace-nowrap tabular-nums text-on-surface">
                                {fmtMoney(row.collections)}
                              </td>
                              <td className="px-xs py-sm text-center whitespace-nowrap tabular-nums">
                                {rate == null ? (
                                  <span className="text-on-surface-variant">—</span>
                                ) : (
                                  <span
                                    dir="ltr"
                                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${rateBadgeClass}`}
                                  >
                                    {`${rate}%`}
                                  </span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
                <div className="mb-sm flex items-center justify-between">
                  <h3 className="text-sm font-bold text-on-surface">تعاقدات بانتظار المراجعة</h3>
                  {showReviews && (query.data.pending_reviews ?? 0) > 0 && (
                    <Link to="/invoices/review" className="text-xs font-medium text-error hover:underline">
                      عرض الكل
                    </Link>
                  )}
                </div>
                {(query.data.pending_review_invoices ?? []).length > 0 ? (
                  <div className="flex flex-col gap-xs">
                    {query.data.pending_review_invoices!.map((inv) => (
                      <Link
                        key={inv.id}
                        to={`/invoices/review/${inv.id}`}
                        className="flex items-center justify-between rounded-lg border-s-2 border-error bg-surface-container-low px-sm py-xs text-sm transition-colors hover:bg-surface-container"
                      >
                        <div>
                          <p className="font-medium text-on-surface">{inv.customer?.name ?? '—'}</p>
                          <p className="text-xs text-on-surface-variant">
                            {(inv as { lines_count?: number }).lines_count ?? inv.lines?.length ?? 0} جهاز
                          </p>
                        </div>
                        <span className="tabular-nums font-medium text-on-surface">
                          {fmtMoney(dashboardContractAmount(inv))}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="py-md text-center text-sm text-on-surface-variant">لا توجد تعاقدات معلقة</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
              <div className="mb-sm flex flex-wrap items-center justify-between gap-xs">
                <div>
                  <h3 className="text-sm font-bold text-on-surface">{recentInvoicesTitleForPeriod(period)}</h3>
                  <p className="text-[11px] text-on-surface-variant">
                    كل الأنواع (تشمل التجديد والنقل وغير المؤكدة — بدون المرفوضة والملغاة)
                  </p>
                </div>
                <Link to="/invoices" className="text-xs font-medium text-primary hover:underline">
                  عرض الكل
                </Link>
              </div>
              <DataTable<Record<string, unknown>>
                data={(query.data.recent_invoices ?? []) as unknown as Record<string, unknown>[]}
                keyExtractor={(row) => Number(row.id)}
                columns={[
                  {
                    key: 'invoice_number',
                    header: 'العقد',
                    className: 'text-start whitespace-nowrap',
                    render: (row) => {
                      const id = Number((row as { id?: number }).id)
                      const num = String((row as { invoice_number?: string }).invoice_number ?? (id ? `#${id}` : '—'))
                      if (id) {
                        return (
                          <Link
                            to={`/contracts/${id}`}
                            dir="ltr"
                            className="inline-block font-mono text-xs font-semibold text-primary hover:underline"
                          >
                            {num}
                          </Link>
                        )
                      }
                      return num
                    },
                  },
                  {
                    key: 'customer',
                    header: 'العميل',
                    className: 'text-start font-medium',
                    render: (row) =>
                      (row.customer as { name?: string } | undefined)?.name ?? '—',
                  },
                  {
                    key: 'total',
                    header: 'إجمالي التعاقد',
                    className: 'text-start whitespace-nowrap tabular-nums',
                    render: (row) => fmtMoney(dashboardContractAmount(row)),
                  },
                  {
                    key: 'status',
                    header: 'الحالة',
                    className: 'text-center whitespace-nowrap',
                    render: (row) => {
                      const badge = dashboardContractStatus(row)
                      return <StatusBadge status={badge.status} label={badge.label} />
                    },
                  },
                ]}
                emptyMessage={recentInvoicesEmptyForPeriod(period)}
              />
            </div>
          </>
        )}
      </AsyncState>
    </div>
  )
}
