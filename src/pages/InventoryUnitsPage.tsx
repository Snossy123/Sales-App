import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Administration, Branch, PaginatedResponse } from '../api/types'
import { ActiveFilterChips, type FilterChipItem } from '../components/ActiveFilterChips'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { Icon } from '../components/Icon'
import { Pagination } from '../components/Pagination'
import { SalesPageShell } from '../components/SalesPageShell'
import { StatusBadge } from '../components/StatusBadge'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { resolveInventoryUnitSerial } from '../lib/deviceSerials'
import { userCanPerform } from '../lib/access'
import { useAuthStore } from '../stores/authStore'
import { formatNumber } from '../lib/format'
import {
  parseMultiIntParam,
  parseMultiParam,
  serializeMultiParam,
  setMultiParam,
} from '../lib/multiSelectQuery'

interface InventoryUnitRow {
  id: number
  serial_number?: string | null
  physical_serial?: string | null
  imei?: string | null
  sim_number?: string | null
  username?: string | null
  state: string
  brd_state: string
  other_sub_state?: string | null
  inventory_bucket?: string | null
  maintenance_status?: string | null
  origin?: string | null
  warehouse?: {
    id: number
    name: string
    is_central: boolean
    branch_id?: number | null
    branch_name?: string | null
  } | null
  custody_employee?: { id: number; name: string } | null
  custody_customer?: { id: number; name: string } | null
  owner_customer?: { id: number; name: string } | null
  sales_invoice?: { id: number; invoice_number?: string | null } | null
}

interface InventoryUnitGroup {
  key: string
  warehouse?: {
    id: number
    name: string
    is_central: boolean
    branch_id?: number | null
    branch_name?: string | null
  } | null
  brd_state: string
  other_sub_state?: string | null
  total_count: number
  stock_count: number
  serialized_count: number
}

interface InventoryUnitsResponse {
  data: InventoryUnitRow[]
  groups?: InventoryUnitGroup[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
  summary: {
    central_available: number
    distributed_total: number
    grand_total: number
    filtered_total: number
    by_state: Record<string, number>
    other_breakdown: Record<string, number>
    active_states: string[]
    active_sub_states: string[]
    scope_label: string
    definition_label: string
  }
}

const STATE_OPTIONS = [
  { value: 'central_available', label: 'معلّق (مركزي متاح)' },
  { value: 'sellable', label: 'متاح للبيع (فروع)' },
  { value: 'sold', label: 'تم البيع والربط' },
  { value: 'custody', label: 'في العهدة' },
  { value: 'transfer', label: 'قيد النقل' },
  { value: 'maintenance', label: 'قيد الصيانة' },
  { value: 'other', label: 'حالات أخرى' },
]

const STATE_LABELS: Record<string, string> = Object.fromEntries(
  STATE_OPTIONS.map((o) => [o.value, o.label]),
)

const SUB_STATE_OPTIONS = [
  { value: 'returned', label: 'مرتجع' },
  { value: 'exchanged', label: 'مستبدل' },
  { value: 'scrapped', label: 'تالف / سكراب' },
  { value: 'pending', label: 'معلّق (حالة)' },
  { value: 'archived', label: 'مؤرشف' },
  { value: 'unavailable_other', label: 'غير قابل للبيع (مالك/صيانة/أصل)' },
]

const SUB_STATE_LABELS: Record<string, string> = Object.fromEntries(
  SUB_STATE_OPTIONS.map((o) => [o.value, o.label]),
)

const STATE_BADGE_MAP: Record<string, string> = {
  central_available: 'pending',
  sellable: 'active',
  sold: 'paid',
  custody: 'warning',
  transfer: 'pending',
  maintenance: 'warning',
  other: 'inactive',
}

export function InventoryUnitsPage() {
  const user = useAuthStore((s) => s.user)
  const canManageCases = userCanPerform(user, 'contract_cases.manage')
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [searchText, setSearchText] = useState(() => searchParams.get('search') ?? '')
  const debouncedSearch = useDebouncedValue(searchText, 300)

  const selectedStates = useMemo(
    () => parseMultiParam(searchParams, 'state'),
    [searchParams],
  )
  const selectedSubStates = useMemo(
    () => parseMultiParam(searchParams, 'sub_state'),
    [searchParams],
  )
  const selectedDeptIds = useMemo(
    () => parseMultiIntParam(searchParams, 'department', ['administration_id']),
    [searchParams],
  )
  const selectedBranchIds = useMemo(
    () => parseMultiIntParam(searchParams, 'branch', ['branch_id']),
    [searchParams],
  )
  const selectedWarehouseIds = useMemo(
    () => parseMultiIntParam(searchParams, 'warehouse_id', ['warehouse']),
    [searchParams],
  )
  const metricMode = searchParams.get('metric') ?? ''
  const viewParam = searchParams.get('view')
  const viewMode: 'grouped' | 'detailed' =
    viewParam === 'detailed' || viewParam === 'grouped'
      ? viewParam
      : debouncedSearch.trim()
        ? 'detailed'
        : 'grouped'

  const departmentsQuery = useQuery({
    queryKey: ['administrations', 'units-filter'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Administration>>('/administrations', {
        params: { per_page: 100 },
      })
      return data.data
    },
  })

  const branchesQuery = useQuery({
    queryKey: ['branches', 'units-filter'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 200 },
      })
      return data.data
    },
  })

  const branchOptions = useMemo(() => {
    const all = branchesQuery.data ?? []
    const scoped = selectedDeptIds.length > 0
      ? all.filter((b) => b.administration_id != null && selectedDeptIds.includes(b.administration_id))
      : all
    return scoped.map((b) => ({
      value: String(b.id),
      label: b.name_ar || b.name,
    }))
  }, [branchesQuery.data, selectedDeptIds])

  const unitsQuery = useQuery({
    queryKey: [
      'inventory',
      'units',
      selectedDeptIds.join(','),
      selectedBranchIds.join(','),
      selectedWarehouseIds.join(','),
      selectedStates.join(','),
      selectedSubStates.join(','),
      debouncedSearch,
      page,
    ],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 25,
        page,
      }
      if (selectedDeptIds.length > 0) params.department = serializeMultiParam(selectedDeptIds)
      if (selectedBranchIds.length > 0) params.branch_id = serializeMultiParam(selectedBranchIds)
      if (selectedWarehouseIds.length > 0) params.warehouse_id = serializeMultiParam(selectedWarehouseIds)
      if (selectedStates.length > 0) params.state = serializeMultiParam(selectedStates)
      if (selectedSubStates.length > 0) params.sub_state = serializeMultiParam(selectedSubStates)
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim()

      const { data } = await api.get<InventoryUnitsResponse>('/inventory/units', { params })
      return data
    },
    placeholderData: keepPreviousData,
  })

  const updateParams = (updater: (current: URLSearchParams) => URLSearchParams) => {
    setSearchParams((prev) => updater(prev), { replace: true })
    setPage(1)
  }

  const summary = unitsQuery.data?.summary
  const meta = unitsQuery.data?.meta
  const rows = unitsQuery.data?.data ?? []
  const groups = useMemo(() => unitsQuery.data?.groups ?? [], [unitsQuery.data?.groups])
  const byState = summary?.by_state ?? {}
  const otherBreakdown = summary?.other_breakdown ?? {}

  const warehouseGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string
        warehouseName: string
        isCentral: boolean
        warehouseId: number | null
        branchId: number | null
        totalCount: number
        stockCount: number
        serializedCount: number
        items: InventoryUnitGroup[]
      }
    >()

    for (const g of groups) {
      const whId = g.warehouse?.id ?? null
      const mapKey = whId !== null ? `w-${whId}` : 'w-none'
      const warehouseName = g.warehouse
        ? g.warehouse.is_central
          ? `${g.warehouse.name} (مركزي)`
          : g.warehouse.branch_name || g.warehouse.name
        : 'بدون مخزن'

      const existing = map.get(mapKey)
      if (existing) {
        existing.totalCount += g.total_count
        existing.stockCount += g.stock_count
        existing.serializedCount += g.serialized_count
        existing.items.push(g)
      } else {
        map.set(mapKey, {
          key: mapKey,
          warehouseName,
          isCentral: Boolean(g.warehouse?.is_central),
          warehouseId: whId,
          branchId: g.warehouse?.branch_id ?? null,
          totalCount: g.total_count,
          stockCount: g.stock_count,
          serializedCount: g.serialized_count,
          items: [g],
        })
      }
    }

    return Array.from(map.values())
  }, [groups])

  const openGroupDetails = (group: InventoryUnitGroup) => {
    updateParams((p) => {
      let next = new URLSearchParams(p)
      next.set('view', 'detailed')
      if (group.warehouse?.id != null) {
        next = setMultiParam(next, 'warehouse_id', [group.warehouse.id], ['warehouse'])
      } else {
        next.delete('warehouse_id')
        next.delete('warehouse')
      }
      next = setMultiParam(next, 'state', [group.brd_state])
      if (group.other_sub_state) {
        next = setMultiParam(next, 'sub_state', [group.other_sub_state])
      } else {
        next.delete('sub_state')
      }
      return next
    })
  }

  const totalStockInGroups = useMemo(
    () => groups.reduce((acc, g) => acc + g.stock_count, 0),
    [groups],
  )
  const totalSerializedInGroups = useMemo(
    () => groups.reduce((acc, g) => acc + g.serialized_count, 0),
    [groups],
  )

  const sellThroughPct =
    summary && summary.distributed_total > 0
      ? Math.round(((byState.sold ?? 0) / summary.distributed_total) * 100)
      : 0

  const chips = useMemo<FilterChipItem[]>(() => {
    const items: FilterChipItem[] = []
    for (const deptId of selectedDeptIds) {
      const dept = departmentsQuery.data?.find((d) => d.id === deptId)
      items.push({
        key: `dept-${deptId}`,
        label: `إدارة: ${dept?.name_ar || dept?.name || `#${deptId}`}`,
        onRemove: () =>
          updateParams((p) =>
            setMultiParam(p, 'department', selectedDeptIds.filter((id) => id !== deptId), ['administration_id']),
          ),
      })
    }
    for (const branchId of selectedBranchIds) {
      const branch = branchesQuery.data?.find((b) => b.id === branchId)
      items.push({
        key: `branch-${branchId}`,
        label: `فرع: ${branch?.name_ar || branch?.name || `#${branchId}`}`,
        onRemove: () =>
          updateParams((p) =>
            setMultiParam(p, 'branch', selectedBranchIds.filter((id) => id !== branchId), ['branch_id']),
          ),
      })
    }
    for (const warehouseId of selectedWarehouseIds) {
      const matched =
        groups.find((g) => g.warehouse?.id === warehouseId)?.warehouse ??
        rows.find((r) => r.warehouse?.id === warehouseId)?.warehouse
      const whLabel = matched
        ? matched.is_central
          ? `${matched.name} (مركزي)`
          : matched.branch_name || matched.name
        : `#${warehouseId}`
      items.push({
        key: `warehouse-${warehouseId}`,
        label: `مخزن: ${whLabel}`,
        onRemove: () =>
          updateParams((p) =>
            setMultiParam(p, 'warehouse_id', selectedWarehouseIds.filter((id) => id !== warehouseId), ['warehouse']),
          ),
      })
    }
    for (const st of selectedStates) {
      items.push({
        key: `state-${st}`,
        label: STATE_LABELS[st] ?? st,
        onRemove: () =>
          updateParams((p) =>
            setMultiParam(p, 'state', selectedStates.filter((s) => s !== st)),
          ),
      })
    }
    for (const sub of selectedSubStates) {
      items.push({
        key: `sub-${sub}`,
        label: `فرعي: ${SUB_STATE_LABELS[sub] ?? sub}`,
        onRemove: () =>
          updateParams((p) =>
            setMultiParam(p, 'sub_state', selectedSubStates.filter((s) => s !== sub)),
          ),
      })
    }
    return items
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDeptIds, selectedBranchIds, selectedStates, selectedSubStates, departmentsQuery.data, branchesQuery.data])

  const hasFilters = Boolean(
    selectedDeptIds.length ||
      selectedBranchIds.length ||
      selectedWarehouseIds.length ||
      selectedStates.length ||
      selectedSubStates.length ||
      searchText.trim(),
  )

  const clearAll = () => {
    setSearchText('')
    setPage(1)
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const showTransferMaintenanceSplit =
    selectedStates.includes('transfer') || selectedStates.includes('maintenance')
  const showOtherSplit = selectedStates.includes('other')

  return (
    <SalesPageShell
      title="تفاصيل أجهزة GPS (بالسيريال)"
      subtitle="عرض الأجهزة مطابقةً تمامًا لتعريف كروت لوحة الإدارة — المركزي غير المتاح غير محسوب"
      actions={
        <div className="flex flex-wrap gap-sm">
          <Link
            to="/inventory"
            className="inline-flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
          >
            <Icon name="inventory_2" size={18} />
            ملخص المخزون
          </Link>
          <Link
            to="/gps/management"
            className="inline-flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
          >
            <Icon name="dashboard" size={18} />
            لوحة الإدارة
          </Link>
        </div>
      }
      filters={
        <FilterBar
          search={searchText}
          onSearchChange={(val) => {
            setSearchText(val)
            setPage(1)
            updateParams((p) => {
              const next = new URLSearchParams(p)
              if (val.trim()) {
                next.set('search', val.trim())
                next.set('view', 'detailed')
              } else {
                next.delete('search')
              }
              return next
            })
          }}
          searchPlaceholder="بحث بالسيريال / IMEI / الشريحة / اسم المستخدم..."
          multiSelects={[
            {
              id: 'units-departments',
              label: 'الإدارات',
              values: selectedDeptIds.map(String),
              options: (departmentsQuery.data ?? []).map((d) => ({
                value: String(d.id),
                label: d.name_ar || d.name,
              })),
              emptyLabel: 'كل الإدارات',
              countNoun: 'إدارات',
              onChange: (vals) =>
                updateParams((p) => {
                  const next = setMultiParam(p, 'department', vals, ['administration_id'])
                  if (vals.length > 0) next.delete('branch')
                  return next
                }),
            },
            {
              id: 'units-branches',
              label: 'الفروع',
              values: selectedBranchIds.map(String),
              options: branchOptions,
              emptyLabel: 'كل الفروع',
              countNoun: 'فروع',
              onChange: (vals) =>
                updateParams((p) => setMultiParam(p, 'branch', vals, ['branch_id'])),
            },
            {
              id: 'units-states',
              label: 'حالة الجهاز',
              values: selectedStates,
              options: STATE_OPTIONS,
              emptyLabel: 'كل الحالات (BRD)',
              countNoun: 'حالات',
              onChange: (vals) =>
                updateParams((p) => setMultiParam(p, 'state', vals)),
            },
            ...(selectedStates.includes('other')
              ? [
                  {
                    id: 'units-sub-states',
                    label: 'تفصيل حالات أخرى',
                    values: selectedSubStates,
                    options: SUB_STATE_OPTIONS,
                    emptyLabel: 'كل الحالات الأخرى',
                    countNoun: 'حالات',
                    onChange: (vals: string[]) =>
                      updateParams((p) => setMultiParam(p, 'sub_state', vals)),
                  },
                ]
              : []),
          ]}
          showClear={hasFilters}
          onClear={clearAll}
        />
      }
    >
      {metricMode === 'sell_through' && summary && (
        <div className="mb-md rounded-xl border border-emerald-200 bg-emerald-50/70 p-md text-sm">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <div className="flex items-center gap-xs font-bold text-emerald-900">
              <Icon name="trending_up" size={18} />
              <span>تفصيل معدل البيع والربط: {formatNumber(sellThroughPct)}%</span>
            </div>
            <span className="tabular-nums font-semibold text-emerald-800">
              {formatNumber(byState.sold ?? 0)} مباع ÷ {formatNumber(summary.distributed_total)} موزّع على الفروع
            </span>
          </div>
        </div>
      )}

      {summary && (
        <ActiveFilterChips
          totalLabel="إجمالي الأجهزة المفلترة"
          totalValue={formatNumber(summary.filtered_total)}
          secondaryTotal={`مركزي متاح ${formatNumber(summary.central_available)} + موزّع ${formatNumber(summary.distributed_total)} = ${formatNumber(summary.grand_total)}`}
          scopeLabel={summary.scope_label}
          definitionLabel={summary.definition_label}
          chips={chips}
          onClearAll={clearAll}
        />
      )}

      {summary && (
        <div className="mb-md grid grid-cols-2 gap-xs sm:grid-cols-4 lg:grid-cols-7">
          {STATE_OPTIONS.map((opt) => {
            const count = byState[opt.value] ?? 0
            const active = selectedStates.includes(opt.value)
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  updateParams((p) => {
                    const nextStates = active
                      ? selectedStates.filter((s) => s !== opt.value)
                      : [...selectedStates, opt.value]
                    return setMultiParam(p, 'state', nextStates)
                  })
                }
                className={`rounded-lg border px-sm py-2 text-start transition-all ${
                  active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary/40'
                }`}
              >
                <p className="truncate text-[11px] font-medium text-on-surface-variant">{opt.label}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums">{formatNumber(count)}</p>
              </button>
            )
          })}
        </div>
      )}

      {showTransferMaintenanceSplit && summary && (
        <div className="mb-md flex flex-wrap gap-sm rounded-lg border border-outline-variant bg-surface-container-low px-md py-sm text-xs">
          <span className="font-semibold text-on-surface">تفصيل النقل والصيانة:</span>
          <span className="tabular-nums">قيد النقل: <strong>{formatNumber(byState.transfer ?? 0)}</strong></span>
          <span>·</span>
          <span className="tabular-nums">قيد الصيانة: <strong>{formatNumber(byState.maintenance ?? 0)}</strong></span>
          <span>·</span>
          <span className="tabular-nums">الإجمالي: <strong>{formatNumber((byState.transfer ?? 0) + (byState.maintenance ?? 0))}</strong></span>
        </div>
      )}

      {showOtherSplit && summary && (
        <div className="mb-md flex flex-wrap gap-sm rounded-lg border border-outline-variant bg-surface-container-low px-md py-sm text-xs">
          <span className="font-semibold text-on-surface">تفصيل الحالات الأخرى:</span>
          {SUB_STATE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() =>
                updateParams((p) => {
                  const next = selectedSubStates.includes(opt.value)
                    ? selectedSubStates.filter((s) => s !== opt.value)
                    : [...selectedSubStates, opt.value]
                  return setMultiParam(p, 'sub_state', next)
                })
              }
              className={`rounded-full border px-2 py-0.5 tabular-nums transition-colors ${
                selectedSubStates.includes(opt.value)
                  ? 'border-primary bg-primary/10 font-bold text-primary'
                  : 'border-outline-variant bg-white text-on-surface'
              }`}
            >
              {opt.label}: {formatNumber(otherBreakdown[opt.value] ?? 0)}
            </button>
          ))}
        </div>
      )}

      <AsyncState isLoading={unitsQuery.isLoading} isError={unitsQuery.isError} error={unitsQuery.error}>
        <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest px-md py-sm">
          <div className="inline-flex rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
            <button
              type="button"
              aria-pressed={viewMode === 'grouped'}
              onClick={() =>
                updateParams((p) => {
                  const next = new URLSearchParams(p)
                  next.set('view', 'grouped')
                  next.delete('warehouse_id')
                  next.delete('warehouse')
                  return next
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-md px-sm py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'grouped'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon name="view_agenda" size={16} />
              مجمّع (المخزون والأجهزة)
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'detailed'}
              onClick={() =>
                updateParams((p) => {
                  const next = new URLSearchParams(p)
                  next.set('view', 'detailed')
                  return next
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-md px-sm py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'detailed'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Icon name="list" size={16} />
              تفصيلي (جهاز بجهاز)
            </button>
          </div>

          {summary && (
            <div className="flex flex-wrap items-center gap-sm text-xs text-on-surface-variant">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#ef9900]/10 px-2.5 py-1 font-medium text-[#653e00]">
                <span className="tabular-nums font-bold">{formatNumber(totalStockInGroups)}</span>
                مخزون بدون سيريال
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-2.5 py-1 font-medium text-secondary">
                <span className="tabular-nums font-bold">{formatNumber(totalSerializedInGroups)}</span>
                بسيريال حقيقي
              </span>
              <span className="tabular-nums font-semibold text-on-surface">
                الإجمالي: {formatNumber(summary.filtered_total)} جهاز
              </span>
            </div>
          )}
        </div>

        {viewMode === 'grouped' ? (
          warehouseGroups.length === 0 ? (
            <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-lg text-center text-sm text-on-surface-variant">
              لا توجد أجهزة مطابقة للفلاتر المحددة
            </div>
          ) : (
            <div className="space-y-md">
              {warehouseGroups.map((group) => (
                <section
                  key={group.key}
                  className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest"
                >
                  <div className="flex flex-wrap items-center justify-between gap-sm border-b border-outline-variant bg-surface-container-low px-md py-sm">
                    <div className="flex flex-wrap items-center gap-xs">
                      <Icon
                        name={group.isCentral ? 'warehouse' : 'store'}
                        size={18}
                        className={group.isCentral ? 'text-[#653e00]' : 'text-primary'}
                      />
                      <h3 className="text-sm font-bold text-on-surface">{group.warehouseName}</h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          group.isCentral
                            ? 'bg-[#ef9900]/10 text-[#653e00]'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {group.isCentral ? 'مخزن مركزي' : 'فرع'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-sm text-xs">
                      {group.stockCount > 0 && (
                        <span className="text-[#653e00]">
                          مخزون: <strong className="tabular-nums">{formatNumber(group.stockCount)}</strong>
                        </span>
                      )}
                      {group.serializedCount > 0 && (
                        <span className="text-secondary">
                          بسيريال: <strong className="tabular-nums">{formatNumber(group.serializedCount)}</strong>
                        </span>
                      )}
                      <span className="rounded-lg bg-surface-container px-2.5 py-1 font-bold text-on-surface tabular-nums">
                        {formatNumber(group.totalCount)} جهاز
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-outline-variant/60">
                    {group.items.map((item) => {
                      const onlyStock = item.stock_count > 0 && item.serialized_count === 0
                      const onlySerialized = item.serialized_count > 0 && item.stock_count === 0

                      return (
                        <div
                          key={item.key}
                          className="flex flex-wrap items-center justify-between gap-sm px-md py-3 transition-colors hover:bg-surface-container-low/50"
                        >
                          <div className="flex min-w-[200px] flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-xs">
                              <StatusBadge
                                status={STATE_BADGE_MAP[item.brd_state] ?? 'inactive'}
                                label={STATE_LABELS[item.brd_state] ?? item.brd_state}
                              />
                              {item.other_sub_state && (
                                <span className="rounded-full border border-outline-variant px-2 py-0.5 text-[11px] text-on-surface-variant">
                                  {SUB_STATE_LABELS[item.other_sub_state] ?? item.other_sub_state}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-1 flex-wrap items-center gap-2 text-xs">
                            {onlyStock && (
                              <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-[#ef9900]/25 bg-[#ef9900]/10 px-2.5 py-1 text-[#653e00]">
                                <Icon name="inventory_2" size={14} />
                                <span className="font-semibold">مخزون بدون سيريال</span>
                                <span className="text-[11px] opacity-80">· يأخذ السيريال عند البيع</span>
                              </span>
                            )}
                            {onlySerialized && (
                              <span className="inline-flex items-center gap-1.5 rounded-lg border border-secondary/20 bg-secondary/10 px-2.5 py-1 text-secondary">
                                <Icon name="qr_code_2" size={14} />
                                <span className="font-semibold">أجهزة مسجّلة بسيريال</span>
                              </span>
                            )}
                            {!onlyStock && !onlySerialized && (
                              <>
                                <span className="inline-flex items-center gap-1 rounded-lg border border-[#ef9900]/25 bg-[#ef9900]/10 px-2 py-0.5 font-medium text-[#653e00]">
                                  <span className="tabular-nums font-bold">{formatNumber(item.stock_count)}</span>
                                  مخزون بدون سيريال
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-lg border border-secondary/20 bg-secondary/10 px-2 py-0.5 font-medium text-secondary">
                                  <span className="tabular-nums font-bold">{formatNumber(item.serialized_count)}</span>
                                  بسيريال
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-md">
                            <div className="text-end">
                              <span className="text-xl font-bold tabular-nums text-on-surface">
                                {formatNumber(item.total_count)}
                              </span>
                              <span className="ms-1 text-xs text-on-surface-variant">جهاز</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openGroupDetails(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs font-medium text-primary transition-colors hover:border-primary/40 hover:bg-primary/5"
                            >
                              {onlyStock ? 'عرض المعرّفات' : 'عرض الأجهزة'}
                              <Icon name="arrow_forward" size={14} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )
        ) : (
          <>
            <DataTable<InventoryUnitRow & Record<string, unknown>>
              data={rows as (InventoryUnitRow & Record<string, unknown>)[]}
              keyExtractor={(row) => row.id}
              emptyMessage="لا توجد أجهزة مطابقة للفلاتر المحددة"
              columns={[
                {
                  key: 'serial_number',
                  header: 'السيريال / المعرّف',
                  className: 'font-mono text-xs tabular-nums',
                  render: (row) => {
                    const display = resolveInventoryUnitSerial(row)
                    if (!display.isFallbackImei) {
                      return <span dir="ltr">{display.value}</span>
                    }

                    return (
                      <div
                        className="inline-flex flex-wrap items-center gap-1.5"
                        title={display.title ?? undefined}
                      >
                        <span dir="ltr" className="text-on-surface-variant">
                          {display.value}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 font-sans text-[10px] font-medium ${
                            display.isTemporary
                              ? 'bg-[#ef9900]/10 text-[#653e00]'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {display.label}
                        </span>
                      </div>
                    )
                  },
                },
                {
                  key: 'brd_state',
                  header: 'تصنيف اللوحة',
                  render: (row) => (
                    <div className="flex flex-col gap-0.5">
                      <StatusBadge
                        status={STATE_BADGE_MAP[row.brd_state] ?? 'inactive'}
                        label={STATE_LABELS[row.brd_state] ?? row.brd_state}
                      />
                      {row.other_sub_state && (
                        <span className="text-[11px] text-on-surface-variant">
                          {SUB_STATE_LABELS[row.other_sub_state] ?? row.other_sub_state}
                        </span>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'warehouse',
                  header: 'المخزن / الفرع',
                  render: (row) =>
                    row.warehouse
                      ? row.warehouse.is_central
                        ? `${row.warehouse.name} (مركزي)`
                        : row.warehouse.branch_name || row.warehouse.name
                      : '—',
                },
                {
                  key: 'holder',
                  header: 'العميل / العهدة / العقد',
                  render: (row) => {
                    if (row.sales_invoice) {
                      return (
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/contracts/${row.sales_invoice.id}`} className="text-xs font-semibold text-primary hover:underline">
                            {row.sales_invoice.invoice_number || `#${row.sales_invoice.id}`}
                          </Link>
                          {canManageCases && (
                            <Link
                              to={`/contracts/${row.sales_invoice.id}?tab=problems`}
                              className="rounded border border-outline-variant px-1.5 py-0.5 text-[11px] font-medium text-on-surface hover:bg-surface-container"
                            >
                              مشكلة / استبدال
                            </Link>
                          )}
                        </div>
                      )
                    }
                    if (row.custody_employee) return `موظف: ${row.custody_employee.name}`
                    if (row.custody_customer) return `عميل (عهدة): ${row.custody_customer.name}`
                    if (row.owner_customer) return `مالك: ${row.owner_customer.name}`
                    return '—'
                  },
                },
                {
                  key: 'sim_number',
                  header: 'الشريحة',
                  className: 'font-mono text-xs tabular-nums',
                  render: (row) => row.sim_number || '—',
                },
              ]}
            />
            {meta && (
              <Pagination
                currentPage={meta.current_page}
                lastPage={meta.last_page}
                total={meta.total}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </AsyncState>
    </SalesPageShell>
  )
}
