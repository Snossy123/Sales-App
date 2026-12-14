import { AppDatePicker } from '../components/AppDatePicker'
import { useBranchFilterOptions } from '../hooks/useBranchFilterOptions'
import { Link, useSearchParams } from 'react-router-dom'
import { normalizeDigits } from '../lib/normalizeDigits'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { CustodyVoucher, PaginatedResponse, ProductUnit } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { KpiCard } from '../components/KpiCard'
import { CustodyVoucherDetails } from '../components/inventory/CustodyVoucherDetails'
import { BranchInventoryUnitForm } from '../components/inventory/BranchInventoryUnitForm'
import { CustodyVoucherModal } from '../components/inventory/CustodyVoucherModal'
import { DeviceInformation, DeviceHistoryTable } from '../components/inventory/DeviceReport'
import { InventoryUnitTags } from '../components/inventory/InventoryUnitTags'
import { openDeviceReport } from '../lib/printDeviceReport'
import { Modal } from '../components/Modal'
import { SalesPageShell } from '../components/SalesPageShell'
import {
  CUSTODY_BUCKET_OPTIONS,
  formatVisitDate,
  inventoryBucketLabel,
  maintenanceVisitStatusLabel,
  productUnitDisplayCode,
  productUnitStateLabel,
} from '../lib/inventoryBuckets'
import { formatDatetime12hDisplay } from '../lib/datetime12h'
import { userCanPerform } from '../lib/access'
import { useAuthStore } from '../stores/authStore'

type InventoryView = 'custody' | 'log'

interface BranchInventoryResponse {
  sellable_stock_count?: number
  daily?: {
    day: string
    available_from: string | null
    opening: Record<string, number> | null
    closing: Record<string, number> | null
    sold: DailyMovement[]
    spare: DailyMovement[]
  } | null
  units: ProductUnit[]
  grouped: {
    new: ProductUnit[]
    by_bucket: Record<string, ProductUnit[]>
  }
}

interface DailyMovement {
  voucher_id: number
  voucher_number: string
  status: string
  serial_number: string | null
  branch: string | null
  sales_invoice_id: number | null
  invoice_number: string | null
}

function DailyBalanceCards({ title, balance }: { title: string; balance: Record<string, number> | null }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold text-on-surface">{title}</h2>
      <div className="grid grid-cols-2 gap-md lg:grid-cols-5">
        <KpiCard label="أجهزة متاحة للبيع" value={balance?.sellable ?? '—'} icon="inventory_2" />
        {CUSTODY_BUCKET_OPTIONS.map((option) => (
          <KpiCard key={option.value} label={option.label} value={balance?.[option.value] ?? '—'} icon="inventory" />
        ))}
      </div>
    </section>
  )
}

const PAGE_SIZE = 15

function voucherTypeLabel(type?: string): string {
  if (type === 'receipt') return 'استلام'
  if (type === 'issuance') return 'صرف'
  return type ?? '—'
}

function voucherDateKey(createdAt?: string | null): string {
  if (!createdAt) return ''
  const parsed = new Date(createdAt)
  return Number.isNaN(parsed.getTime()) ? createdAt.slice(0, 10) : new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(parsed)
}

function compactSearch(value?: string | null): string {
  return normalizeDigits(value ?? '').replace(/\s/g, '').toLowerCase()
}

function modelName(unit?: ProductUnit | null): string {
  return unit?.product_model?.name_ar ?? unit?.product_model?.name ?? '—'
}

function todayIsoDate(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

function PageSelectCheckbox({
  checked,
  indeterminate,
  onChange,
}: {
  checked: boolean
  indeterminate: boolean
  onChange: (checked: boolean) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate
  }, [indeterminate])

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      aria-label="تحديد أجهزة الصفحة"
      onChange={(event) => onChange(event.target.checked)}
    />
  )
}

export function BranchInventoryPage({ reviewMode = false }: { reviewMode?: boolean }) {
  const [searchParams] = useSearchParams()
  const branchOptions = useBranchFilterOptions()
  const [branchFilter, setBranchFilter] = useState('')
  const [reviewDay, setReviewDay] = useState('')
  const user = useAuthStore((s) => s.user)
  const canAdd = !reviewMode && userCanPerform(user, 'inventory.branch.add')
  const canEdit = !reviewMode && userCanPerform(user, 'inventory.branch.edit')
  const canDelete = !reviewMode && userCanPerform(user, 'inventory.branch.delete')
  const [unitEditor, setUnitEditor] = useState<ProductUnit | 'new' | null>(null)
  const [deleteUnit, setDeleteUnit] = useState<ProductUnit | null>(null)
  const canReceive = !reviewMode && userCanPerform(user, 'inventory.branch.receive.add')
  const canIssue = !reviewMode && userCanPerform(user, 'inventory.branch.issue.add')
  const canViewReceipts = reviewMode || userCanPerform(user, 'inventory.branch.receive.view')
  const canViewIssues = reviewMode || userCanPerform(user, 'inventory.branch.issue.view')
  const canViewVouchers = canViewReceipts || canViewIssues
  const canMarkVisit = !reviewMode && (canReceive || userCanPerform(user, 'inventory.branch.maintenance'))
  const branchId = reviewMode ? Number(branchFilter) || undefined : user?.branch_id
  const inventoryEndpoint = reviewMode ? '/review/branch-inventory' : '/inventory/branch'
  const vouchersEndpoint = reviewMode ? '/review/branch-inventory/vouchers' : '/inventory/custody/vouchers'
  const queryClient = useQueryClient()
  const refreshInventory = () => {
    queryClient.invalidateQueries({ queryKey: ['branch-inventory'] })
    queryClient.invalidateQueries({ queryKey: ['custody-vouchers'] })
    queryClient.invalidateQueries({ queryKey: ['inventory'] })
    queryClient.invalidateQueries({ queryKey: ['product-units'] })
  }
  const deleteMutation = useMutation({
    mutationFn: async (unitId: number) => api.delete(`/inventory/branch/units/${unitId}`),
    onSuccess: () => { setDeleteUnit(null); setSelectedUnit(null); refreshInventory() },
  })
  const [view, setView] = useState<InventoryView>('custody')
  const [voucherOpen, setVoucherOpen] = useState(false)
  const [voucherMode, setVoucherMode] = useState<'receive' | 'issue'>('receive')

  const [unitSearch, setUnitSearch] = useState(() => searchParams.get('search') ?? '')
  const [bucketFilter, setBucketFilter] = useState('')
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [customerFilter, setCustomerFilter] = useState('')
  const [reviewFilter, setReviewFilter] = useState('')
  const reviewMutation = useMutation({
    mutationFn: ({ id, reviewed }: { id: number; reviewed: boolean }) =>
      api.patch(`/review/branch-inventory/units/${id}/review`, { inventory_reviewed: reviewed }),
    onSuccess: refreshInventory,
  })

  const [logSearch, setLogSearch] = useState('')
  const [logTypeFilter, setLogTypeFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedVoucher, setSelectedVoucher] = useState<CustodyVoucher | null>(null)
  const [printError, setPrintError] = useState('')
  const [selectedUnit, setSelectedUnit] = useState<ProductUnit | null>(null)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [visibleIds, setVisibleIds] = useState<number[]>([])
  const [visitAction, setVisitAction] = useState<'enter' | 'exit' | null>(null)
  const [visitDate, setVisitDate] = useState(todayIsoDate)
  const [visitError, setVisitError] = useState('')
  const [visitCharges, setVisitCharges] = useState<Record<number, { amount: string; notes: string }>>({})

  const query = useQuery({
    queryKey: ['branch-inventory', user?.id, branchId, reviewMode, reviewDay],
    queryFn: async () => {
      const params: Record<string, string | number> = {}
      if (branchId) params.branch_id = branchId
      if (reviewMode) params.day = reviewDay || todayIsoDate()
      const { data } = await api.get<BranchInventoryResponse>(inventoryEndpoint, { params })
      return data
    },
    enabled: Boolean(user),
  })

  const vouchersQuery = useQuery({
    queryKey: ['custody-vouchers', user?.id, branchId, reviewMode, canViewReceipts, canViewIssues],
    queryFn: async () => {
      const vouchers: CustodyVoucher[] = []
      let page = 1
      let lastPage: number
      do {
        const { data } = await api.get<PaginatedResponse<CustodyVoucher>>(vouchersEndpoint, {
          params: { branch_id: branchId, per_page: 100, page },
        })
        vouchers.push(...(data.data ?? []))
        lastPage = data.last_page ?? 1
        page += 1
      } while (page <= lastPage)
      return vouchers
    },
    enabled: Boolean(user) && canViewVouchers,
  })

  const unitHistoryQuery = useQuery({
    queryKey: ['custody-vouchers', 'unit', user?.id, reviewMode, selectedUnit?.id, canViewReceipts, canViewIssues],
    queryFn: async () => {
      const vouchers: CustodyVoucher[] = []
      let page = 1
      let lastPage: number
      do {
        const { data } = await api.get<PaginatedResponse<CustodyVoucher>>(vouchersEndpoint, {
          params: { product_unit_id: selectedUnit!.id, per_page: 100, page },
        })
        vouchers.push(...(data.data ?? []))
        lastPage = data.last_page
        page += 1
      } while (page <= lastPage)
      return vouchers
    },
    enabled: selectedUnit != null && canViewVouchers,
  })

  const onVisibleRowsChange = useCallback((rows: ProductUnit[]) => {
    setVisibleIds((current) => {
      const next = rows.map((row) => row.id)
      if (current.length === next.length && current.every((id, index) => id === next[index])) return current
      return next
    })
  }, [])

  const units = useMemo(() => query.data?.units ?? [], [query.data])
  const vouchers = useMemo(() => {
    const groups = new Map<string, CustodyVoucher>()
    const rows: CustodyVoucher[] = []
    for (const voucher of vouchersQuery.data ?? []) {
      if (!voucher.group_id) { rows.push(voucher); continue }
      const existing = groups.get(voucher.group_id)
      if (existing) existing.items?.push(voucher)
      else {
        const grouped = { ...voucher, items: [voucher] }
        groups.set(voucher.group_id, grouped)
        rows.push(grouped)
      }
    }
    return rows
  }, [vouchersQuery.data])

  const sellableStockCount = query.data?.sellable_stock_count ?? 0
  const bucketCounts = useMemo(() => {
    const counts = Object.fromEntries(CUSTODY_BUCKET_OPTIONS.map((option) => [option.value, 0])) as Record<
      string,
      number
    >
    for (const unit of units) {
      if (unit.inventory_bucket && unit.inventory_bucket in counts) {
        counts[unit.inventory_bucket] += 1
      }
    }
    return counts
  }, [units])

  const employeeOptions = useMemo(() => {
    const names = new Map<string, string>()
    for (const unit of units) {
      if (unit.custody_employee?.id && unit.custody_employee.name) {
        names.set(String(unit.custody_employee.id), unit.custody_employee.name)
      }
    }
    return [
      { value: '', label: 'الكل' },
      ...[...names.entries()]
        .sort((a, b) => a[1].localeCompare(b[1], 'ar'))
        .map(([value, label]) => ({ value, label })),
    ]
  }, [units])

  const customerOptions = useMemo(() => {
    const names = new Map<string, string>()
    for (const unit of units) {
      if (unit.custody_customer?.id && unit.custody_customer.name) {
        names.set(String(unit.custody_customer.id), unit.custody_customer.name)
      }
    }
    return [
      { value: '', label: 'الكل' },
      ...[...names.entries()]
        .sort((a, b) => a[1].localeCompare(b[1], 'ar'))
        .map(([value, label]) => ({ value, label })),
    ]
  }, [units])

  const filteredUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase()
    return units.filter((unit) => {
      if (reviewMode && reviewDay && ![unit.custody_received_at, unit.custody_issued_at].some((date) => voucherDateKey(date) === reviewDay)) return false
      if (reviewMode && reviewFilter && Boolean(unit.inventory_reviewed) !== (reviewFilter === 'reviewed')) return false
      if (bucketFilter && unit.inventory_bucket !== bucketFilter) return false
      if (employeeFilter && String(unit.custody_employee_id ?? unit.custody_employee?.id ?? '') !== employeeFilter) {
        return false
      }
      if (customerFilter && String(unit.custody_customer_id ?? unit.custody_customer?.id ?? '') !== customerFilter) {
        return false
      }
      if (!q) return true
      const qCompact = compactSearch(q)
      const serials = [productUnitDisplayCode(unit), unit.serial_number, unit.physical_serial, unit.sim_number, unit.username]
      const phones = [unit.custody_customer?.phone, unit.custody_customer?.phone_2, unit.custody_customer?.phone_3]
      const employee = (unit.custody_employee?.name ?? '').toLowerCase()
      const customer = (unit.custody_customer?.name ?? '').toLowerCase()
      const model = modelName(unit).toLowerCase()
      return (
        serials.some((value) => {
          const text = (value ?? '').toLowerCase()
          return text.includes(q) || compactSearch(value).includes(qCompact)
        }) ||
        phones.some((value) => compactSearch(value).includes(qCompact)) ||
        employee.includes(q) ||
        customer.includes(q) ||
        model.includes(q)
      )
    })
  }, [units, unitSearch, bucketFilter, employeeFilter, customerFilter, reviewFilter, reviewMode, reviewDay])

  const maintenanceMode = bucketFilter === 'custody_maintenance'
  const selectedMaintenanceIds = useMemo(
    () => selectedIds.filter((id) => filteredUnits.some((unit) => unit.id === id)),
    [filteredUnits, selectedIds],
  )
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))
  const someVisibleSelected = visibleIds.some((id) => selectedIds.includes(id))

  function updateBucketFilter(value: string) {
    setBucketFilter(value)
    if (value !== 'custody_maintenance') setSelectedIds([])
  }

  const visitMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        product_unit_ids: selectedMaintenanceIds,
        action: visitAction,
        occurred_on: visitDate,
      }
      if (visitAction === 'exit') {
        const charges: Record<number, { amount: number; notes?: string }> = {}
        for (const id of selectedMaintenanceIds) {
          const row = visitCharges[id] ?? { amount: '', notes: '' }
          const amount = Number(String(row.amount).replace(/,/g, ''))
          if (!Number.isFinite(amount) || amount < 0) {
            throw new Error('أدخل مبلغ صيانة صالحاً لكل جهاز (صفر أو أكثر).')
          }
          charges[id] = {
            amount,
            ...(row.notes.trim() ? { notes: row.notes.trim() } : {}),
          }
        }
        payload.charges = charges
      }
      const { data } = await api.post<{ units: ProductUnit[] }>('/inventory/maintenance/visits', payload)
      return data
    },
    onSuccess: (data) => {
      setSelectedUnit((current) => {
        if (!current) return current
        return data.units.find((unit) => unit.id === current.id) ?? current
      })
      setSelectedIds([])
      setVisitAction(null)
      setVisitCharges({})
      setVisitError('')
      queryClient.invalidateQueries({ queryKey: ['branch-inventory'] })
    },
    onError: (error) => setVisitError(getErrorMessage(error)),
  })

  function openVisit(action: 'enter' | 'exit') {
    setVisitAction(action)
    setVisitDate(todayIsoDate())
    setVisitError('')
    if (action === 'exit') {
      const next: Record<number, { amount: string; notes: string }> = {}
      for (const id of selectedMaintenanceIds) {
        const unit = filteredUnits.find((row) => row.id === id)
        next[id] = {
          amount: unit?.maintenance_amount != null ? String(unit.maintenance_amount) : '',
          notes: unit?.maintenance_notes ?? '',
        }
      }
      setVisitCharges(next)
    } else {
      setVisitCharges({})
    }
  }

  const selectedVisitUnits = useMemo(
    () => selectedMaintenanceIds
      .map((id) => filteredUnits.find((unit) => unit.id === id))
      .filter((unit): unit is ProductUnit => Boolean(unit)),
    [filteredUnits, selectedMaintenanceIds],
  )

  function toggleUnit(id: number) {
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  function toggleVisiblePage(checked: boolean) {
    setSelectedIds((current) => {
      if (checked) return [...new Set([...current, ...visibleIds])]
      const hidden = new Set(visibleIds)
      return current.filter((id) => !hidden.has(id))
    })
  }

  const filteredVouchers = useMemo(() => {
    const q = logSearch.trim().toLowerCase()
    return vouchers.filter((voucher) => {
      if (logTypeFilter && voucher.type !== logTypeFilter) return false
      const dateKey = voucherDateKey(voucher.created_at)
      if (reviewMode && reviewDay && dateKey !== reviewDay) return false
      if (dateFrom && dateKey && dateKey < dateFrom) return false
      if (dateTo && dateKey && dateKey > dateTo) return false
      if (!q) return true
      const unit = voucher.product_unit
      const values = [
        unit ? productUnitDisplayCode(unit) : '',
        ...(voucher.items ?? []).map((item) => item.product_unit ? productUnitDisplayCode(item.product_unit) : ''),
        unit?.serial_number, unit?.physical_serial, unit?.username, unit?.sim_number,
        voucher.voucher_number, voucher.employee?.name, voucher.creator?.name, voucher.customer?.name,
      ]
      const compactQuery = compactSearch(q)
      return values.some((value) => compactSearch(value).includes(compactQuery))
    })
  }, [vouchers, logSearch, logTypeFilter, dateFrom, dateTo, reviewMode, reviewDay])

  const hasCustodyFilters = Boolean(unitSearch || bucketFilter || employeeFilter || customerFilter || (reviewMode && (reviewFilter || reviewDay)))
  const hasLogFilters = Boolean(logSearch || logTypeFilter || dateFrom || dateTo || (reviewMode && reviewDay))

  return (
    <SalesPageShell
      title={reviewMode ? 'مراجعة مخزون الفرع' : 'مخزون الفرع'}
      subtitle={view === 'custody' ? 'الأجهزة الحالية في العهدة' : 'سجل أذون الاستلام والصرف'}
      actions={
        view === 'custody' && (canReceive || canIssue || canAdd) ? (
          <div className="flex gap-2">
            {canAdd && <button type="button" className="rounded-lg bg-primary px-3 py-2 text-sm text-on-primary" onClick={() => setUnitEditor('new')}>إضافة جهاز</button>}
            {canReceive && (
              <button
                type="button"
                className="rounded-lg border border-outline-variant px-3 py-2 text-sm"
                onClick={() => {
                  setVoucherMode('receive')
                  setVoucherOpen(true)
                }}
              >
                إذن استلام
              </button>
            )}
            {canIssue && (
              <button
                type="button"
                className="rounded-lg bg-primary px-3 py-2 text-sm text-on-primary"
                onClick={() => {
                  setVoucherMode('issue')
                  setVoucherOpen(true)
                }}
              >
                إذن صرف
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      {reviewMode && (
        <section aria-label="تصفية مراجعة المخزون" className="mb-md rounded-xl border border-outline-variant bg-surface p-md shadow-sm">
          <div className="mb-md flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-on-surface">تصفية المخزون</h2>
            <span className="text-xs text-on-surface-variant">اختر فرعًا ويومًا لعرض حركة الاستلام والصرف</span>
          </div>
          <div className="grid items-end gap-md md:grid-cols-[minmax(220px,1fr)_minmax(220px,1fr)_auto]">
            <label htmlFor="review-branch" className="flex min-w-0 flex-col gap-2 text-sm font-medium text-on-surface">
              الفرع
              <select
                id="review-branch"
                value={branchFilter}
                onChange={(event) => { setBranchFilter(event.target.value); setSelectedUnit(null); setSelectedVoucher(null) }}
                className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-on-surface focus-visible:outline-2 focus-visible:outline-primary"
              >
                {branchOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-on-surface">
              يوم الاستلام أو الصرف
              <AppDatePicker value={reviewDay} onChange={setReviewDay} aria-label="يوم الاستلام أو الصرف" className="min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3" />
            </label>
            <div className="flex flex-wrap gap-2 md:pb-0">
              <button type="button" className="min-h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary" onClick={() => setReviewDay(todayIsoDate())}>اليوم</button>
              {reviewDay && <button type="button" className="min-h-11 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary" onClick={() => setReviewDay('')}>كل الأيام</button>}
            </div>
          </div>
        </section>
      )}
      <div aria-label="عرض المخزون" className="mb-md flex flex-wrap gap-2 border-b border-outline-variant pb-2">
        {(
          [
            { id: 'custody' as const, label: 'العهدة' },
            ...(canViewVouchers ? [{ id: 'log' as const, label: reviewMode ? 'الاستلام والصرف' : 'السجل' }] : []),
          ]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={view === tab.id}
            onClick={() => setView(tab.id)}
            className={`min-h-11 rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
              view === tab.id
                ? 'bg-primary text-on-primary shadow-sm'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {view === 'custody' && (
        <>
          {reviewMode && query.data?.daily && (
            <div className="mb-md space-y-5">
              <DailyBalanceCards title={`رصيد بداية اليوم — ${query.data.daily.day}`} balance={query.data.daily.opening} />
              {!query.data.daily.opening && <p className="text-sm text-on-surface-variant">الأرصدة التاريخية متاحة من {query.data.daily.available_from ?? 'بعد بدء تتبع المخزون'}؛ الأذون القديمة تظل ظاهرة في السجل.</p>}
              <div className="grid gap-md md:grid-cols-2">
                {([['الأجهزة المباعة', query.data.daily.sold], ['الأجهزة المصروفة احتياطيًا', query.data.daily.spare]] as const).map(([label, rows]) => (
                  <details key={label} className="rounded-lg border border-outline-variant bg-surface-container-lowest p-md">
                    <summary className="cursor-pointer font-semibold text-on-surface">{label} <span className="ms-2 rounded-full bg-primary/10 px-2 py-1 text-primary">{rows.length}</span></summary>
                    <div className="mt-3 space-y-2">
                      {rows.length === 0 && <p className="text-sm text-on-surface-variant">لا توجد أجهزة في هذا اليوم.</p>}
                      {rows.map((row) => (
                        <div key={row.voucher_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-2 text-sm">
                          <span><b dir="ltr">{row.serial_number ?? '—'}</b>{!branchId && row.branch ? ` · ${row.branch}` : ''}{row.status === 'voided' ? ' · ملغي' : ''}</span>
                          <span className="flex gap-3">
                            {row.sales_invoice_id && row.status !== 'voided' && <Link className="text-primary hover:underline" to={`/contracts/${row.sales_invoice_id}`}>العقد {row.invoice_number ?? `#${row.sales_invoice_id}`}</Link>}
                            {row.sales_invoice_id && row.status === 'voided' && <span>العقد {row.invoice_number ?? `#${row.sales_invoice_id}`}</span>}
                            <button type="button" className="text-primary hover:underline" onClick={() => {
                              const voucher = vouchersQuery.data?.find((item) => item.id === row.voucher_id)
                              if (voucher) setSelectedVoucher(voucher)
                              else { setLogSearch(row.voucher_number); setView('log') }
                            }}>الإذن {row.voucher_number}</button>
                          </span>
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
              <DailyBalanceCards title={`رصيد نهاية اليوم — ${query.data.daily.day}`} balance={query.data.daily.closing} />
            </div>
          )}
          {!reviewMode && <div className="mb-md grid grid-cols-1 gap-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <KpiCard label="أجهزة متاحة للبيع" value={query.isSuccess ? sellableStockCount : '—'} icon="inventory_2" />
            {CUSTODY_BUCKET_OPTIONS.map((option) => {
              const selected = bucketFilter === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={selected}
                  className={`min-w-0 rounded-lg text-start transition-shadow hover:shadow-sm focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'ring-2 ring-primary' : ''}`}
                  onClick={() => updateBucketFilter(selected ? '' : option.value)}
                >
                  <KpiCard label={option.label} value={bucketCounts[option.value] ?? 0} icon="inventory" />
                </button>
              )
            })}
          </div>}
          <FilterBar
            search={unitSearch}
            onSearchChange={setUnitSearch}
            searchPlaceholder="اسم العميل أو رقمه أو السريال أو اليوزر أو الشريحة أو الموظف"
            selects={[
              ...(reviewMode ? [{ id: 'review-status', label: 'حالة المراجعة', value: reviewFilter, options: [{ value: '', label: 'الكل' }, { value: 'reviewed', label: 'تم المراجعة' }, { value: 'pending', label: 'لم يتم المراجعة' }], onChange: setReviewFilter }] : []),
              {
                id: 'bucket',
                label: 'التصنيف',
                value: bucketFilter,
                options: [
                  { value: '', label: 'الكل' },
                  ...CUSTODY_BUCKET_OPTIONS.map((option) => ({
                    value: option.value,
                    label: option.label,
                  })),
                ],
                onChange: updateBucketFilter,
              },
              {
                id: 'employee',
                label: 'الموظف',
                value: employeeFilter,
                options: employeeOptions,
                onChange: setEmployeeFilter,
              },
              {
                id: 'customer',
                label: 'العميل',
                value: customerFilter,
                options: customerOptions,
                onChange: setCustomerFilter,
              },
            ]}
            showClear={hasCustodyFilters}
            onClear={() => {
              setUnitSearch('')
              updateBucketFilter('')
              setEmployeeFilter('')
              setCustomerFilter('')
              setReviewFilter('')
              setReviewDay('')
            }}
          />
          {maintenanceMode && canMarkVisit && selectedMaintenanceIds.length > 0 && (
            <div className="mb-sm flex flex-wrap items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2">
              <span className="text-sm text-on-surface">{selectedMaintenanceIds.length} جهاز محدد</span>
              <button
                type="button"
                className="rounded-lg bg-primary px-3 py-2 text-sm text-on-primary"
                onClick={() => openVisit('enter')}
              >
                راح الصيانة
              </button>
              <button
                type="button"
                className="rounded-lg border border-outline-variant px-3 py-2 text-sm"
                onClick={() => openVisit('exit')}
              >
                خلص صيانة
              </button>
            </div>
          )}
          {reviewMode && reviewMutation.isError && <p role="alert" className="mb-sm text-error">{getErrorMessage(reviewMutation.error)}</p>}
          <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
              <DataTable<ProductUnit>
                data={filteredUnits}
                keyExtractor={(row) => row.id}
                pageSize={PAGE_SIZE}
                pageKey={`${unitSearch}|${bucketFilter}|${employeeFilter}|${customerFilter}|${reviewFilter}|${reviewDay}`}
                striped={false}
                onVisibleRowsChange={maintenanceMode ? onVisibleRowsChange : undefined}
                emptyMessage={hasCustodyFilters ? 'لا توجد أجهزة مطابقة' : 'لا توجد وحدات مصنّفة في مخزون الفرع بعد.'}
                columns={[
                  ...(reviewMode ? [{
                    key: 'inventory_reviewed', header: 'حالة المراجعة',
                    render: (row: ProductUnit) => (
                      <select
                        aria-label={`حالة مراجعة ${productUnitDisplayCode(row)}`}
                        value={row.inventory_reviewed ? 'reviewed' : 'pending'}
                        disabled={reviewMutation.isPending}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) => reviewMutation.mutate({ id: row.id, reviewed: event.target.value === 'reviewed' })}
                        className="rounded-lg border border-outline-variant bg-surface px-2 py-1 text-sm"
                      >
                        <option value="pending">لم يتم المراجعة</option>
                        <option value="reviewed">تم المراجعة</option>
                      </select>
                    ),
                  }] : []),
                  ...(reviewMode ? [{ key: 'branch', header: 'الفرع', render: (row: ProductUnit) => row.warehouse?.branch?.name_ar ?? row.warehouse?.branch?.name ?? '—' }] : []),
                  ...(maintenanceMode && canMarkVisit
                    ? [
                        {
                          key: 'select',
                          header: (
                            <PageSelectCheckbox
                              checked={allVisibleSelected}
                              indeterminate={someVisibleSelected && !allVisibleSelected}
                              onChange={toggleVisiblePage}
                            />
                          ),
                          render: (row: ProductUnit) => (
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(row.id)}
                              aria-label={`تحديد ${productUnitDisplayCode(row)}`}
                              onChange={() => toggleUnit(row.id)}
                            />
                          ),
                        },
                      ]
                    : []),
                  {
                    key: 'serial',
                    header: 'السريال',
                    className: 'font-mono',
                    render: (row) => productUnitDisplayCode(row),
                  },
                  {
                    key: 'bucket',
                    header: 'التصنيف',
                    render: (row) => inventoryBucketLabel(row.inventory_bucket) ?? '—',
                  },
                  {
                    key: 'state',
                    header: 'الحالة',
                    render: (row) => productUnitStateLabel(row.state) ?? '—',
                  },
                  ...(maintenanceMode
                    ? [
                        {
                          key: 'visit_status',
                          header: 'حالة الصيانة',
                          render: (row: ProductUnit) => maintenanceVisitStatusLabel(row),
                        },
                        {
                          key: 'entered_on',
                          header: 'تاريخ الدخول',
                          className: 'tabular-nums',
                          render: (row: ProductUnit) => formatVisitDate(row.maintenance_entered_on),
                        },
                        {
                          key: 'exited_on',
                          header: 'تاريخ الخروج',
                          className: 'tabular-nums',
                          render: (row: ProductUnit) => formatVisitDate(row.maintenance_exited_on),
                        },
                      ]
                    : []),
                  {
                    key: 'employee',
                    header: 'الموظف',
                    render: (row) => row.custody_employee?.name ?? '—',
                  },
                  {
                    key: 'customer',
                    header: 'العميل',
                    render: (row) => row.custody_customer ? (
                      <Link to={`/customers/${row.custody_customer.id}`} className="text-primary hover:underline" onClick={(event) => event.stopPropagation()}>
                        {row.custody_customer.name}
                      </Link>
                    ) : '—',
                  },
                  {
                    key: 'received_at',
                    header: 'تاريخ الاستلام',
                    className: 'tabular-nums',
                    render: (row) => formatDatetime12hDisplay(row.custody_received_at),
                  },
                  {
                    key: 'issued_at',
                    header: 'تاريخ الصرف',
                    className: 'tabular-nums',
                    render: (row) => formatDatetime12hDisplay(row.custody_issued_at),
                  },
                  {
                    key: 'details',
                    header: '',
                    render: (row) => (
                      <div className="flex gap-3">
                        <button type="button" className="text-sm font-bold text-primary hover:underline" onClick={() => setSelectedUnit(row)}>تفاصيل</button>
                        {canEdit && <button type="button" className="text-sm text-primary hover:underline" onClick={() => setUnitEditor(row)}>تعديل</button>}
                        {canDelete && <button type="button" className="text-sm text-error hover:underline" onClick={() => { deleteMutation.reset(); setDeleteUnit(row) }}>حذف</button>}
                      </div>
                    ),
                  },
                ]}
              />
          </AsyncState>
        </>
      )}

      {view === 'log' && canViewVouchers && (
        <>
          <FilterBar
            search={logSearch}
            onSearchChange={setLogSearch}
            searchPlaceholder="بحث برقم الإذن أو السريال أو اسم المستخدم أو رقم الشريحة"
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={setDateFrom}
            onDateToChange={setDateTo}
            selects={[
              {
                id: 'voucher-type',
                label: 'النوع',
                value: logTypeFilter,
                options: [
                  { value: '', label: 'الكل' },
                  { value: 'receipt', label: 'استلام' },
                  { value: 'issuance', label: 'صرف' },
                ],
                onChange: setLogTypeFilter,
              },
            ]}
            showClear={hasLogFilters}
            onClear={() => {
              setLogSearch('')
              setLogTypeFilter('')
              setDateFrom('')
              setDateTo('')
              setReviewDay('')
            }}
          />
          <AsyncState
            isLoading={vouchersQuery.isLoading}
            isError={vouchersQuery.isError}
            error={vouchersQuery.error}
          >
              <DataTable<CustodyVoucher>
                data={filteredVouchers}
                keyExtractor={(row) => row.id}
                pageSize={PAGE_SIZE}
                pageKey={`${logSearch}|${logTypeFilter}|${dateFrom}|${dateTo}|${reviewDay}`}
                striped={false}
                emptyMessage={hasLogFilters ? 'لا توجد أذون مطابقة' : 'لا توجد أذون استلام أو صرف بعد.'}
                columns={[
                  ...(reviewMode ? [{ key: 'branch', header: 'الفرع', render: (row: CustodyVoucher) => row.branch?.name_ar ?? row.branch?.name ?? '—' }] : []),
                  {
                    key: 'type',
                    header: 'النوع',
                    render: (row) => row.status === 'voided' ? `${voucherTypeLabel(row.type)} ملغي` : voucherTypeLabel(row.type),
                  },
                  {
                    key: 'voucher_number',
                    header: 'رقم الإذن',
                    render: (row) => row.voucher_number ?? '—',
                  },
                  {
                    key: 'serial',
                    header: 'السريال',
                    className: 'font-mono',
                    render: (row) => row.items?.length ? row.items.map((item) => item.product_unit ? productUnitDisplayCode(item.product_unit) : '—').join('، ') : (row.product_unit ? productUnitDisplayCode(row.product_unit) : '—'),
                  },
                  {
                    key: 'employee',
                    header: 'الموظف / المستلم',
                    render: (row) => row.employee?.name ?? row.creator?.name ?? '—',
                  },
                  {
                    key: 'customer',
                    header: 'العميل',
                    render: (row) => row.customer ? (
                      <Link to={`/customers/${row.customer.id}`} className="text-primary hover:underline" onClick={(event) => event.stopPropagation()}>
                        {row.customer.name}
                      </Link>
                    ) : '—',
                  },
                  {
                    key: 'received_at',
                    header: 'تاريخ الاستلام',
                    className: 'tabular-nums',
                    render: (row) =>
                      row.type === 'receipt' ? formatDatetime12hDisplay(row.created_at) : '—',
                  },
                  {
                    key: 'issued_at',
                    header: 'تاريخ الصرف',
                    className: 'tabular-nums',
                    render: (row) =>
                      row.type === 'issuance' ? formatDatetime12hDisplay(row.created_at) : '—',
                  },
                  {
                    key: 'details',
                    header: '',
                    render: (row) => (
                      <div className="flex gap-3">
                      {reviewMode && row.product_unit && <button type="button" className="text-sm text-primary hover:underline" onClick={() => setSelectedUnit(row.product_unit!)}>سجل الجهاز</button>}
                      <button
                        type="button"
                        className="text-sm font-bold text-primary hover:underline"
                        onClick={() => setSelectedVoucher(row)}
                      >
                        تفاصيل
                      </button>
                      </div>
                    ),
                  },
                ]}
              />
          </AsyncState>
        </>
      )}

      <Modal
        open={selectedUnit !== null}
        onClose={() => setSelectedUnit(null)}
        title={selectedUnit ? `سجل الجهاز ${productUnitDisplayCode(selectedUnit)}` : 'سجل الجهاز'}
        size="lg"
        headerActions={
          <button type="button" className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary disabled:opacity-50"
            disabled={!unitHistoryQuery.isSuccess || unitHistoryQuery.isFetching}
            onClick={() => {
              setPrintError('')
              if (selectedUnit && !openDeviceReport(selectedUnit, unitHistoryQuery.data ?? [])) {
                setPrintError('تعذر فتح التقرير. يرجى السماح بالنوافذ المنبثقة وإعادة المحاولة.')
              }
            }}>طباعة التقرير</button>
        }
      >
        {selectedUnit && (
          <div dir="rtl" className="max-h-[70vh] space-y-3 overflow-y-auto">
            <InventoryUnitTags state={selectedUnit.state} inventoryBucket={selectedUnit.inventory_bucket} />
            {printError && <p role="alert" className="text-sm text-error">{printError}</p>}
            <DeviceInformation unit={selectedUnit} />
            <div className="space-y-sm">
              <h3 className="text-sm font-bold text-on-surface">سجل العهدة</h3>
              <AsyncState
                isLoading={unitHistoryQuery.isLoading}
                isError={unitHistoryQuery.isError}
                error={unitHistoryQuery.error}
              >
                <div className="overflow-x-auto rounded-lg border border-outline-variant">
                  {canViewVouchers && <DeviceHistoryTable vouchers={unitHistoryQuery.data ?? []} />}
                </div>
              </AsyncState>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={selectedVoucher !== null}
        onClose={() => setSelectedVoucher(null)}
        title={selectedVoucher?.type === 'issuance' ? 'تفاصيل إذن الصرف' : 'تفاصيل إذن الاستلام'}
      >
        {selectedVoucher && <CustodyVoucherDetails voucher={selectedVoucher} />}
      </Modal>

      <Modal
        open={visitAction !== null}
        onClose={() => {
          if (!visitMutation.isPending) {
            setVisitAction(null)
            setVisitCharges({})
          }
        }}
        title={visitAction === 'exit' ? 'خلص صيانة' : 'راح الصيانة'}
        size={visitAction === 'exit' ? 'md' : 'sm'}
      >
        <form
          className="space-y-md"
          onSubmit={(event) => {
            event.preventDefault()
            setVisitError('')
            visitMutation.mutate()
          }}
        >
          <label className="block text-sm">
            <span className="text-on-surface-variant">{visitAction === 'exit' ? 'تاريخ الخروج' : 'تاريخ الدخول'}</span>
            <AppDatePicker
              required
              value={visitDate}
              onChange={(event) => setVisitDate(event)}
              className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2"
            />
          </label>
          {visitAction === 'exit' ? (
            <div className="space-y-3">
              <p className="text-sm text-on-surface-variant">
                هيتم تسجيل خروج {selectedMaintenanceIds.length} جهاز، ويفضلوا في قائمة الصيانة. أدخل مبلغ الصيانة وملاحظات لكل جهاز.
              </p>
              {selectedVisitUnits.map((unit) => {
                const charge = visitCharges[unit.id] ?? { amount: '', notes: '' }
                return (
                  <div key={unit.id} className="rounded-lg border border-outline-variant bg-surface-container-low p-3 space-y-2">
                    <p className="text-sm font-medium text-on-surface">{productUnitDisplayCode(unit)}</p>
                    <label className="block text-sm">
                      <span className="text-on-surface-variant">مبلغ الصيانة</span>
                      <input
                        required
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        dir="ltr"
                        className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2"
                        value={charge.amount}
                        onChange={(event) =>
                          setVisitCharges((current) => ({
                            ...current,
                            [unit.id]: { ...charge, amount: event.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="text-on-surface-variant">ملاحظات على ما حصل في الصيانة</span>
                      <textarea
                        rows={2}
                        className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2"
                        value={charge.notes}
                        onChange={(event) =>
                          setVisitCharges((current) => ({
                            ...current,
                            [unit.id]: { ...charge, notes: event.target.value },
                          }))
                        }
                      />
                    </label>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-sm text-on-surface-variant">
              هيتم تسجيل دخول {selectedMaintenanceIds.length} جهاز للصيانة.
            </p>
          )}
          {visitError && <p className="text-sm text-error">{visitError}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-lg border border-outline-variant px-3 py-2 text-sm"
              onClick={() => {
                setVisitAction(null)
                setVisitCharges({})
              }}
              disabled={visitMutation.isPending}
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-lg bg-primary px-3 py-2 text-sm text-on-primary disabled:opacity-60"
              disabled={visitMutation.isPending || selectedMaintenanceIds.length === 0}
            >
              حفظ
            </button>
          </div>
        </form>
      </Modal>

      {unitEditor && <BranchInventoryUnitForm unit={unitEditor === 'new' ? null : unitEditor} branchId={user?.branch_id} onClose={() => setUnitEditor(null)} onSuccess={() => { setUnitEditor(null); refreshInventory() }} />}
      <Modal open={Boolean(deleteUnit)} onClose={() => { if (!deleteMutation.isPending) setDeleteUnit(null) }} title="حذف الجهاز">
        <p className="mb-3 text-sm">هل تريد حذف الجهاز {deleteUnit ? productUnitDisplayCode(deleteUnit) : ''}؟</p>
        {deleteMutation.isError && <p role="alert" className="mb-3 text-sm text-error">{getErrorMessage(deleteMutation.error)}</p>}
        <div className="flex justify-end gap-2"><button type="button" disabled={deleteMutation.isPending} onClick={() => setDeleteUnit(null)} className="rounded-lg border px-4 py-2 text-sm">إلغاء</button><button type="button" disabled={deleteMutation.isPending} onClick={() => { if (deleteUnit) deleteMutation.mutate(deleteUnit.id) }} className="rounded-lg bg-error px-4 py-2 text-sm text-white disabled:opacity-50">{deleteMutation.isPending ? 'جارٍ الحذف...' : 'حذف'}</button></div>
      </Modal>

      <CustodyVoucherModal
        open={voucherOpen}
        mode={voucherMode}
        branchId={user?.branch_id}
        onClose={() => setVoucherOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['branch-inventory'] })
          queryClient.invalidateQueries({ queryKey: ['custody-vouchers'] })
        }}
      />
    </SalesPageShell>
  )
}
