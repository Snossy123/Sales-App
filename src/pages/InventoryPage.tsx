import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { api } from '../api/client'
import type { Department, GpsProduct, InventoryOverviewRow, PaginatedResponse } from '../api/types'
import { ActiveFilterChips, type FilterChipItem } from '../components/ActiveFilterChips'
import { AsyncState } from '../components/AsyncState'
import { ChartCard } from '../components/ChartCard'
import { CollapsibleSection } from '../components/CollapsibleSection'
import { DataTable } from '../components/DataTable'
import { DistributeStockModal } from '../components/DistributeStockModal'
import { ReturnStockModal } from '../components/ReturnStockModal'
import { FilterBar } from '../components/FilterBar'
import { GpsProductCard } from '../components/GpsProductCard'
import { Icon } from '../components/Icon'
import { InsightBanner } from '../components/InsightBanner'
import { KpiCard } from '../components/KpiCard'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { ToastBanner } from '../components/ToastBanner'
import { DonutChartPanel } from '../components/charts/DonutChartPanel'
import { StackedBarChartPanel } from '../components/charts/StackedBarChartPanel'
import { userCanPerform } from '../lib/access'
import { getUserRole } from '../lib/permissions'
import { confirmCsvExport, downloadCsv, logClientAuditEvent } from '../lib/listExport'
import { formatNumber } from '../lib/format'
import {
  buildQueryUrl,
  parseMultiIntParam,
  parseMultiParam,
  serializeMultiParam,
  setMultiParam,
} from '../lib/multiSelectQuery'
import {
  computeInventoryBranchStackData,
  computeInventoryDeptDonutData,
  computeInventoryInsights,
  computeInventoryKpis,
  filterInventoryRows,
} from '../lib/pageStats'
import { useAuthStore } from '../stores/authStore'

const PER_PAGE = 10

export function InventoryPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const role = getUserRole(user)
  const isSuperAdmin = role === 'super_admin'
  const canEditProduct = userCanPerform(user, 'inventory.product.edit')
  const canOpenProduct = canEditProduct || userCanPerform(user, 'inventory.product.view')
  const canOpenDistribute = userCanPerform(user, 'stock.distribute') || userCanPerform(user, 'stock.distribute.view')
  const canDistribute = userCanPerform(user, 'stock.distribute')
  const canOpenReturn = userCanPerform(user, 'stock.return') || userCanPerform(user, 'stock.return.view')
  const canReturn = userCanPerform(user, 'stock.return')
  const canOpenAddStock = userCanPerform(user, 'inventory.stock.add') || userCanPerform(user, 'inventory.stock.receipts.view')
  const selectedDeptIds = useMemo(
    () => parseMultiIntParam(searchParams, 'department', ['administration_id']),
    [searchParams],
  )
  const selectedRowTypes = useMemo(
    () => parseMultiParam(searchParams, 'row_type'),
    [searchParams],
  )
  const [branchSearch, setBranchSearch] = useState('')
  const [page, setPage] = useState(1)
  const deptFilter = serializeMultiParam(selectedDeptIds)
  const rowTypeFilter = serializeMultiParam(selectedRowTypes)
  const [distributeOpen, setDistributeOpen] = useState(false)
  const [distributeDeptId, setDistributeDeptId] = useState<number | undefined>()
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnDeptId, setReturnDeptId] = useState<number | undefined>()
  const [returnBranchId, setReturnBranchId] = useState<number | undefined>()
  const [successToast, setSuccessToast] = useState('')

  useEffect(() => {
    const state = location.state as { stockAdded?: boolean } | null
    if (state?.stockAdded) {
      setSuccessToast('تم تسجيل المخزون بنجاح — يمكنك الآن توزيعه على الفروع')
      navigate(location.pathname, { replace: true, state: {} })
    }
  }, [location.pathname, location.state, navigate])

  const productQuery = useQuery({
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

  const productMissing =
    axios.isAxiosError(productQuery.error) && productQuery.error.response?.status === 404

  const departmentsQuery = useQuery({
    queryKey: ['administrations', 'inventory'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Department>>('/administrations', {
        params: { per_page: 100 },
      })
      return data.data
    },
  })

  const overviewQuery = useQuery({
    queryKey: ['inventory', 'overview', deptFilter, rowTypeFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = { per_page: 500 }
      if (deptFilter) params['filter[administration_id]'] = deptFilter
      if (rowTypeFilter) params['filter[row_type]'] = rowTypeFilter
      const { data } = await api.get<{
        data: InventoryOverviewRow[]
        meta?: {
          summary?: {
            central_available: number
            sellable: number
            sold: number
            in_custody: number
            transfer: number
            maintenance: number
            reserved: number
            other: number
            distributed_total: number
            total_quantity: number
          }
        }
      }>('/inventory/overview', { params })
      return data
    },
  })

  const serverSummary = overviewQuery.data?.meta?.summary
  const filtered = useMemo(
    () => filterInventoryRows(overviewQuery.data?.data ?? [], branchSearch, ''),
    [overviewQuery.data?.data, branchSearch],
  )
  const quantityTotal = useMemo(() => {
    if (!branchSearch.trim() && serverSummary) {
      return serverSummary.total_quantity
    }
    return filtered.reduce((sum, r) => sum + Number(r.quantity ?? 0), 0)
  }, [branchSearch, serverSummary, filtered])

  const chips = useMemo<FilterChipItem[]>(() => {
    const list: FilterChipItem[] = []
    for (const deptId of selectedDeptIds) {
      const dept = departmentsQuery.data?.find((d) => d.id === deptId)
      list.push({
        key: `dept-${deptId}`,
        label: `إدارة: ${dept?.name_ar || dept?.name || `#${deptId}`}`,
        onRemove: () => {
          setSearchParams((p) => setMultiParam(p, 'department', selectedDeptIds.filter((id) => id !== deptId), ['administration_id']), { replace: true })
          setPage(1)
        },
      })
    }
    for (const rt of selectedRowTypes) {
      list.push({
        key: `rt-${rt}`,
        label: rt === 'pending' ? 'مركزي معلّق (متاح)' : 'موزّع على الفروع (كل الحالات)',
        onRemove: () => {
          setSearchParams((p) => setMultiParam(p, 'row_type', selectedRowTypes.filter((v) => v !== rt)), { replace: true })
          setPage(1)
        },
      })
    }
    return list
  }, [selectedDeptIds, selectedRowTypes, departmentsQuery.data, setSearchParams])

  const paginated = useMemo(() => {
    const start = (page - 1) * PER_PAGE
    return filtered.slice(start, start + PER_PAGE)
  }, [filtered, page])

  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const kpis = useMemo(() => computeInventoryKpis(filtered), [filtered])
  const stackData = useMemo(() => computeInventoryBranchStackData(filtered), [filtered])
  const donutData = useMemo(() => computeInventoryDeptDonutData(filtered), [filtered])
  const insights = useMemo(() => computeInventoryInsights(filtered), [filtered])
  const hasFilters = Boolean(selectedDeptIds.length || branchSearch || selectedRowTypes.length)

  const analyticsSummary = hasFilters
    ? `${filtered.length} نتيجة`
    : '2 مؤشرات'

  const openDistribute = (departmentId: number) => {
    setDistributeDeptId(departmentId)
    setDistributeOpen(true)
  }

  const closeDistribute = () => {
    setDistributeOpen(false)
    setDistributeDeptId(undefined)
  }

  const openReturn = (departmentId: number, branchId: number) => {
    setReturnDeptId(departmentId)
    setReturnBranchId(branchId)
    setReturnOpen(true)
  }

  const closeReturn = () => {
    setReturnOpen(false)
    setReturnDeptId(undefined)
    setReturnBranchId(undefined)
  }

  return (
    <div>
      <PageHeader
        title="مخزون GPS"
        subtitle="عرض شامل لكل إدارة وفرع — الكمية المعلقة تظهر قبل التوزيع على الفروع"
        actions={
            <div className="flex flex-wrap gap-sm">
              <button
                type="button"
                className="flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
                onClick={() => {
                  if (!confirmCsvExport('مخزون GPS', filtered.length)) return
                  downloadCsv(
                    `inventory-${new Date().toISOString().slice(0, 10)}.csv`,
                    ['النوع', 'الإدارة', 'الفرع', 'الكمية', 'المتاح للبيع', 'المعلق'],
                    filtered.map((row) => [
                      row.row_type === 'administration_pending' ? 'معلق إدارة' : 'مخزون الفرع',
                      row.administration_name_ar,
                      row.branch_name_ar ?? '',
                      row.quantity,
                      row.available,
                      row.pending ?? (row.row_type === 'administration_pending' ? row.quantity : 0),
                    ]),
                  )
                  void logClientAuditEvent({ event: 'csv_exported', resource: 'inventory', row_count: filtered.length })
                }}
              >
                تصدير CSV
              </button>
              {canOpenProduct || canOpenDistribute || canOpenReturn || canOpenAddStock ? (
              <>
              <Link
                to={buildQueryUrl('/inventory/units', {
                  department: selectedDeptIds.length > 0 ? selectedDeptIds : undefined,
                  state:
                    selectedRowTypes.length === 1 && selectedRowTypes[0] === 'pending'
                      ? ['central_available']
                      : selectedRowTypes.length === 1 && selectedRowTypes[0] === 'branch'
                        ? ['sellable', 'sold', 'custody', 'transfer', 'maintenance', 'other']
                        : undefined,
                })}
                className="flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
              >
                <Icon name="qr_code_2" size={18} />
                عرض الأجهزة بالسيريال
              </Link>
              {canOpenProduct && (
                <Link
                  to="/inventory/settings"
                  className="flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
                >
                  <Icon name="settings" size={18} />
                  إعدادات المنتج
                </Link>
              )}
              {canOpenDistribute && (
                <Link
                  to="/inventory/transfers"
                  className="flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
                >
                  <Icon name="local_shipping" size={18} />
                  سجل التوزيع
                </Link>
              )}
              {canOpenReturn && (
                <Link
                  to="/inventory/returns"
                  className="flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
                >
                  <Icon name="undo" size={18} />
                  استرجاع مخزون
                </Link>
              )}
              {canOpenAddStock && (
                <Link
                  to="/inventory/add"
                  className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
                >
                  <Icon name="add" size={18} />
                  تسجيل مخزون جديد
                </Link>
              )}
              </>
              ) : null}
            </div>
        }
      />

      {productMissing && canEditProduct && (
        <div className="mb-md rounded-xl border border-tertiary/30 bg-tertiary/5 p-md">
          <p className="font-medium text-on-surface">لم يتم إعداد منتج GPS بعد</p>
          <p className="mt-xs text-sm text-on-surface-variant">
            يجب تعريف المنتج أولاً قبل تسجيل المخزون أو البيع.
          </p>
          <Link
            to="/inventory/settings"
            className="mt-sm inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <Icon name="settings" size={16} />
            الذهاب لإعدادات المنتج
          </Link>
        </div>
      )}

      {productQuery.data && (
        <GpsProductCard product={productQuery.data} canEditPrice={canEditProduct} />
      )}

      {successToast && (
        <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />
      )}

      {isSuperAdmin && (
        <div className="mb-md">
          <InsightBanner
            variant="info"
            to="/admin/settings"
            message="لتفعيل البيع بدون مخزون فعلي (مخزون سالب)، فعّل «السماح بالمخزون السالب» من إعدادات النظام → المبيعات."
          />
        </div>
      )}

      <CollapsibleSection
        title="التحليلات والرسوم البيانية"
        summary={analyticsSummary}
        isLoading={overviewQuery.isLoading}
      >
        {!overviewQuery.isLoading && overviewQuery.data?.data && (
          <>
            <div className="mb-md grid grid-cols-1 gap-md sm:grid-cols-3">
              <KpiCard label="إجمالي المتاح للبيع" value={kpis.totalAvailable} icon="inventory" />
              <KpiCard label="معلّق الإدارة" value={kpis.totalPending} icon="pending" />
              <KpiCard label="مخزون الفرع" value={kpis.branchStock} icon="store" />
            </div>

            <div className="mb-md grid grid-cols-1 gap-md lg:grid-cols-2">
              <ChartCard title="مخزون الفروع" subtitle="المتاح للبيع">
                <StackedBarChartPanel
                  data={stackData}
                  xKey="name"
                  series={[
                    { key: 'available', label: 'المتاح للبيع', color: 'var(--color-chart-1)' },
                  ]}
                />
              </ChartCard>
              <ChartCard title="توزيع المتاح للبيع بين الإدارات">
                <DonutChartPanel data={donutData} />
              </ChartCard>
            </div>

            {insights.length > 0 && (
              <div className="space-y-md">
                {insights.map((insight) => (
                  <InsightBanner key={insight.message} message={insight.message} variant={insight.variant} />
                ))}
              </div>
            )}
          </>
        )}
      </CollapsibleSection>

      <FilterBar
        search={branchSearch}
        onSearchChange={(v) => { setBranchSearch(v); setPage(1) }}
        searchPlaceholder="بحث بالفرع أو الإدارة..."
        multiSelects={[
          {
            id: 'department',
            label: 'الإدارات',
            values: selectedDeptIds.map(String),
            onChange: (vals) => {
              setSearchParams((p) => setMultiParam(p, 'department', vals, ['administration_id']), { replace: true })
              setPage(1)
            },
            emptyLabel: 'كل الإدارات',
            countNoun: 'إدارات',
            options:
              departmentsQuery.data?.map((d) => ({
                value: String(d.id),
                label: d.name_ar || d.name,
              })) ?? [],
          },
          {
            id: 'rowType',
            label: 'نوع الصف',
            values: selectedRowTypes,
            onChange: (vals) => {
              setSearchParams((p) => setMultiParam(p, 'row_type', vals), { replace: true })
              setPage(1)
            },
            emptyLabel: 'الكل (مركزي + فروع)',
            countNoun: 'أنواع',
            options: [
              { value: 'pending', label: 'مركزي معلّق (متاح)' },
              { value: 'branch', label: 'موزّع على فرع (كل الحالات)' },
            ],
          },
        ]}
        showClear={hasFilters}
        onClear={() => {
          setBranchSearch('')
          setSearchParams(new URLSearchParams(), { replace: true })
          setPage(1)
        }}
      />

      {!overviewQuery.isLoading && (
        <ActiveFilterChips
          totalLabel="إجمالي الكمية"
          totalValue={formatNumber(quantityTotal)}
          secondaryTotal={`عدد الصفوف: ${formatNumber(filtered.length)}${serverSummary ? ` · مركزي متاح ${formatNumber(serverSummary.central_available)} · متاح فروع ${formatNumber(serverSummary.sellable)} · مباع ${formatNumber(serverSummary.sold)} · عهدة ${formatNumber(serverSummary.in_custody)} · نقل/صيانة ${formatNumber(serverSummary.reserved)} · أخرى ${formatNumber(serverSummary.other)}` : ''}`}
          scopeLabel={
            selectedDeptIds.length > 0
              ? selectedDeptIds
                  .map((id) => departmentsQuery.data?.find((d) => d.id === id)?.name_ar ?? `#${id}`)
                  .join('، ')
              : 'كل الإدارات'
          }
          definitionLabel="المركزي غير المتاح غير محسوب ضمن الإجمالي"
          chips={chips}
          onClearAll={() => {
            setBranchSearch('')
            setSearchParams(new URLSearchParams(), { replace: true })
            setPage(1)
          }}
        />
      )}

      <AsyncState
        isLoading={overviewQuery.isLoading || productQuery.isLoading}
        isError={overviewQuery.isError}
        error={overviewQuery.error}
      >
        <DataTable<InventoryOverviewRow & Record<string, unknown>>
          data={paginated as (InventoryOverviewRow & Record<string, unknown>)[]}
          keyExtractor={(row) =>
            row.row_type === 'administration_pending'
              ? `pending-${row.administration_id}`
              : `branch-${row.branch_id}`
          }
          emptyMessage={hasFilters ? 'لا توجد نتائج مطابقة للفلاتر' : 'لا توجد بيانات'}
          columns={[
            { key: 'administration_name_ar', header: 'الإدارة' },
            {
              key: 'branch_name_ar',
              header: 'الفرع',
              render: (row) =>
                row.row_type === 'administration_pending' ? (
                  <span className="font-medium text-tertiary">— (معلق مركزي)</span>
                ) : (
                  (row.branch_name_ar as string) || '—'
                ),
            },
            {
              key: 'available',
              header: 'متاح للبيع',
              className: 'tabular-nums font-medium',
              render: (row) => formatNumber(row.available),
            },
            {
              key: 'sold',
              header: 'مباع',
              className: 'tabular-nums',
              render: (row) => formatNumber(row.sold ?? 0),
            },
            {
              key: 'in_custody',
              header: 'عهدة',
              className: 'tabular-nums',
              render: (row) => formatNumber(row.in_custody ?? 0),
            },
            {
              key: 'reserved',
              header: 'نقل/صيانة',
              className: 'tabular-nums',
              render: (row) => formatNumber(row.reserved ?? 0),
            },
            {
              key: 'other',
              header: 'أخرى',
              className: 'tabular-nums',
              render: (row) => formatNumber(row.other ?? 0),
            },
            {
              key: 'quantity',
              header: 'الإجمالي',
              className: 'tabular-nums font-bold text-primary',
              render: (row) => formatNumber(row.quantity ?? 0),
            },
            {
              key: 'actions',
              header: 'إجراءات',
              render: (row) => {
                if (row.row_type === 'administration_pending') {
                  const deptId = row.administration_id as number
                  return (
                    <div className="flex flex-wrap gap-sm">
                      {canDistribute && (
                        <button
                          type="button"
                          onClick={() => openDistribute(deptId)}
                          className="text-sm text-primary hover:underline"
                        >
                          توزيع
                        </button>
                      )}
                      <Link
                        to={`/branches?department=${deptId}`}
                        className="text-sm text-primary hover:underline"
                      >
                        عرض الفروع
                      </Link>
                    </div>
                  )
                }
                if (row.row_type === 'branch') {
                  const deptId = row.administration_id as number
                  const branchId = row.branch_id as number
                  const available = row.available as number
                  return (
                    <div className="flex flex-wrap gap-sm">
                      {canReturn && available > 0 && (
                        <button
                          type="button"
                          onClick={() => openReturn(deptId, branchId)}
                          className="text-sm text-primary hover:underline"
                        >
                          استرجاع
                        </button>
                      )}
                      <Link
                        to={`/branches/${branchId}`}
                        className="text-sm text-primary hover:underline"
                      >
                        عرض الفرع
                      </Link>
                    </div>
                  )
                }
                return '—'
              },
            },
          ]}
        />
        <Pagination
          currentPage={page}
          lastPage={lastPage}
          total={filtered.length}
          onPageChange={setPage}
        />
      </AsyncState>

      <DistributeStockModal
        open={distributeOpen}
        onClose={closeDistribute}
        departments={departmentsQuery.data ?? []}
        initialDepartmentId={distributeDeptId}
        onSuccess={() => setSuccessToast('تم التوزيع على الفرع')}
      />

      <ReturnStockModal
        open={returnOpen}
        onClose={closeReturn}
        departments={departmentsQuery.data ?? []}
        initialDepartmentId={returnDeptId}
        initialBranchId={returnBranchId}
        onSuccess={() => setSuccessToast('تم استرجاع المخزون إلى الإدارة')}
      />
    </div>
  )
}
