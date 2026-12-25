import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../../api/client'
import type { InstallmentItem } from '../../api/types'
import type { CollectionSortMode, InstallmentCollectionRow } from '../../lib/collectionHelpers'
import {
  collectionStatusLabels,
  compareCollectionSortKeys,
  compareContractCollection,
  contractCollectionSortKey,
  contractFilterTier,
  getCurrentInstallment,
  rowAllowsReconciliation,
  rowRemaining,
} from '../../lib/collectionHelpers'
import { formatDatetime12hDisplay, isReminderDueToday } from '../../lib/datetime12h'
import { customerToPhoneEntries, type CustomerPhoneEntry } from '../../lib/customerForm'
import { formatInvoiceDate, normalizeInstallmentItem } from '../../lib/sales'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { userCanPerform, userHasPermission } from '../../lib/access'
import { useAuthStore } from '../../stores/authStore'
import { canViewFullPii, displayPhone } from '../../lib/pii'
import { CollapsibleSection } from '../CollapsibleSection'
import { Icon } from '../Icon'
import { StatusBadge } from '../StatusBadge'
import { ContractCollectionActions } from './CustomerCollectionActions'

const INSTALLMENT_PAGE_SIZE = 10

interface ContractGroup {
  invoiceId: number
  invoiceNumber: string
  totalRemaining: number
  installmentCount: number
  overdueCount: number
  rows: InstallmentCollectionRow[]
  current?: InstallmentCollectionRow
  collectionStatus?: string | null
  collectionReminderAt?: string | null
  noAnswerCount: number
  collectorUserId?: number | null
  collectorName?: string | null
}

function ReminderDueBell({ title }: { title: string }) {
  return (
    <span
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary"
      title={title}
      aria-label={title}
    >
      <Icon name="notifications_active" filled size={18} />
    </span>
  )
}

export interface CustomerInstallmentGroup {
  customerKey: string
  customerId?: number
  customerName: string
  customerPhones: CustomerPhoneEntry[]
  totalRemaining: number
  installmentCount: number
  overdueCount: number
  contracts: ContractGroup[]
}

type ContractExpandView = 'due' | 'all'

const installmentPaymentMethodLabels: Record<string, string> = {
  cash: 'نقدي',
  wallet: 'محفظة',
  instapay: 'انستا',
  bank_transfer: 'تحويل بنكي',
  card: 'بطاقة',
  distributor_balance: 'رصيد موزع',
}

function formatInstallmentPaymentMethod(value?: string | null): string {
  if (!value?.trim()) return '—'
  return value
    .split(',')
    .map((method) => method.trim())
    .filter(Boolean)
    .map((method) => installmentPaymentMethodLabels[method] ?? method)
    .join(' + ')
}

function isOverdueRow(row: InstallmentCollectionRow): boolean {
  return row.status === 'overdue' || row.display_tier === 'overdue'
}

function sortContractInstallments(rows: InstallmentCollectionRow[]): InstallmentCollectionRow[] {
  return [...rows].sort((a, b) => {
    const dueOrder = new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
    if (dueOrder !== 0) return dueOrder
    const seqA = a.sequence ?? a.installment_number ?? 0
    const seqB = b.sequence ?? b.installment_number ?? 0
    return seqA - seqB || a.id - b.id
  })
}

export function groupInstallmentsByCustomerAndContract(
  rows: InstallmentCollectionRow[],
  sortMode: CollectionSortMode = 'priority',
): CustomerInstallmentGroup[] {
  const customerMap = new Map<string, CustomerInstallmentGroup>()

  for (const row of rows) {
    const customerKey = String(row.customer_id ?? row.customer_name ?? 'unknown')
    let customerGroup = customerMap.get(customerKey)
    if (!customerGroup) {
      const customerRecord =
        (row as InstallmentCollectionRow & { sales_invoice?: { customer?: Parameters<typeof customerToPhoneEntries>[0] } })
          .sales_invoice?.customer ?? { phone: row.customer_phone ?? '' }

      customerGroup = {
        customerKey,
        customerId: row.customer_id,
        customerName: String(row.customer_name ?? '—'),
        customerPhones: customerToPhoneEntries(customerRecord).filter((entry) => entry.number.trim()),
        totalRemaining: 0,
        installmentCount: 0,
        overdueCount: 0,
        contracts: [],
      }
      customerMap.set(customerKey, customerGroup)
    }

    const invoiceId = Number(row.sales_invoice_id ?? 0)
    let contractGroup = customerGroup.contracts.find((c) => c.invoiceId === invoiceId)
    if (!contractGroup) {
      contractGroup = {
        invoiceId,
        invoiceNumber: String(row.invoice_number ?? (invoiceId ? `#${invoiceId}` : '—')),
        totalRemaining: 0,
        installmentCount: 0,
        overdueCount: 0,
        rows: [],
        collectionStatus: row.collection_status,
        collectionReminderAt: row.collection_reminder_at,
        noAnswerCount: Number(row.no_answer_count ?? 0),
        collectorUserId: row.collector_user_id ?? null,
        collectorName: row.collector_name ?? null,
      }
      customerGroup.contracts.push(contractGroup)
    }

    contractGroup.noAnswerCount = Math.max(
      contractGroup.noAnswerCount,
      Number(row.no_answer_count ?? 0),
    )
    contractGroup.rows.push(row)
    const remaining = rowRemaining(row)
    contractGroup.totalRemaining += remaining
    contractGroup.installmentCount += 1
    if (isOverdueRow(row)) contractGroup.overdueCount += 1

    customerGroup.totalRemaining += remaining
    customerGroup.installmentCount += 1
    if (isOverdueRow(row)) customerGroup.overdueCount += 1
  }

  const finalized = Array.from(customerMap.values()).map((customer) => ({
    ...customer,
    contracts: customer.contracts
      .map((contract) => {
        const sortedRows = sortContractInstallments(contract.rows)
        return {
          ...contract,
          rows: sortedRows,
          current: getCurrentInstallment(sortedRows),
        }
      })
      .sort((a, b) => compareContractCollection(a.rows, b.rows, sortMode)),
  }))

  return finalized.sort((a, b) => {
    const keyA = contractCollectionSortKey(
      a.contracts[0]?.rows ?? [],
      sortMode,
    )
    const keyB = contractCollectionSortKey(
      b.contracts[0]?.rows ?? [],
      sortMode,
    )
    return compareCollectionSortKeys(keyA, keyB)
  })
}

function tierRowClass(tier?: string, selected?: boolean): string {
  if (selected) {
    return 'bg-primary/10 ring-1 ring-primary/30 border-primary/40 shadow-sm'
  }
  if (tier === 'overdue') {
    return 'bg-red-50 hover:bg-red-100/80 border-red-300/70'
  }
  if (tier === 'grace') {
    return 'bg-yellow-50 hover:bg-yellow-100/80 border-yellow-300/70'
  }
  if (tier === 'suspended') {
    return 'bg-surface-container-high opacity-75 border-outline-variant/60'
  }
  return 'bg-white hover:bg-surface-container-low border-outline-variant/60'
}

interface InstallmentCollectionGroupedListProps {
  rows: InstallmentCollectionRow[]
  sortMode?: CollectionSortMode
  selectedId?: number | null
  onSelect: (row: InstallmentCollectionRow) => void
  onReconcile: (row: InstallmentCollectionRow) => void
  onQuickCollectionStatus?: (row: InstallmentCollectionRow, status: 'no_answer') => void
  quickStatusPendingId?: number | null
  emptyMessage?: string
  collectors?: Array<{ id: number; name: string }>
  canAssign?: boolean
  onAssignCollector?: (invoiceId: number, collectorUserId: number | null) => void
  assigningInvoiceId?: number | null
  compact?: boolean
  pageKey?: string | number
  focusCustomerId?: number | null
  onOpenProfile?: (customerId: number) => void
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  onLoadMore?: () => void
}

function InstallmentMetricCell({
  label,
  children,
  dir,
}: {
  label: string
  children: React.ReactNode
  dir?: 'ltr' | 'rtl'
}) {
  return (
    <div className="rounded-lg border border-outline-variant/40 bg-surface-container-low/50 px-xs py-1.5 text-center">
      <p className="text-[11px] font-medium text-on-surface-variant">{label}</p>
      <div className="mt-0.5 flex min-h-[1.5rem] items-center justify-center text-sm font-bold text-on-surface" dir={dir}>
        {children}
      </div>
    </div>
  )
}

function ContractMetaCell({
  label,
  children,
  dir,
}: {
  label: string
  children: React.ReactNode
  dir?: 'ltr' | 'rtl'
}) {
  return (
    <div className="flex shrink-0 items-baseline gap-1.5 rounded-lg bg-surface-container-low/60 px-2 py-1">
      <p className="text-[11px] font-medium text-on-surface-variant">{label}</p>
      <div className="whitespace-nowrap text-xs font-semibold text-on-surface" dir={dir}>
        {children}
      </div>
    </div>
  )
}

function ContractOptionsMenu({
  expandedView,
  onToggleDue,
  onToggleAll,
  canAssign,
  collectors,
  collectorUserId,
  assigning,
  onAssignCollector,
  canAddAction,
  onAddAction,
}: {
  expandedView?: ContractExpandView
  onToggleDue?: () => void
  onToggleAll?: () => void
  canAssign?: boolean
  collectors?: Array<{ id: number; name: string }>
  collectorUserId?: number | null
  assigning?: boolean
  onAssignCollector?: (collectorUserId: number | null) => void
  canAddAction?: boolean
  onAddAction?: () => void
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDocClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const hasItems = Boolean(onToggleDue || onToggleAll || (canAssign && onAssignCollector) || (canAddAction && onAddAction))
  if (!hasItems) return null

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        aria-label="خيارات التعاقد"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation()
          setOpen((current) => !current)
        }}
        className="rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
      >
        <Icon name="more_vert" size={22} />
      </button>
      {open && (
        <div className="absolute end-0 z-20 mt-1 min-w-56 rounded-lg border border-outline-variant bg-surface-container-lowest py-1 shadow-lg">
          {onToggleDue && (
            <button
              type="button"
              onClick={() => {
                onToggleDue()
                setOpen(false)
              }}
              className="block w-full px-sm py-2 text-right text-sm text-on-surface hover:bg-surface-container-low"
            >
              {expandedView === 'due' ? 'إخفاء الأقساط المستحقة' : 'عرض جميع الأقساط المستحقة'}
            </button>
          )}
          {onToggleAll && (
            <button
              type="button"
              onClick={() => {
                onToggleAll()
                setOpen(false)
              }}
              className="block w-full px-sm py-2 text-right text-sm text-on-surface hover:bg-surface-container-low"
            >
              {expandedView === 'all' ? 'إخفاء جميع الأقساط' : 'عرض جميع الأقساط'}
            </button>
          )}
          {canAddAction && onAddAction && (
            <button
              type="button"
              onClick={() => {
                onAddAction()
                setOpen(false)
              }}
              className="block w-full px-sm py-2 text-right text-sm text-on-surface hover:bg-surface-container-low"
            >
              إضافة إجراء
            </button>
          )}
          {canAssign && onAssignCollector && (
            <div className="border-t border-outline-variant/60 px-sm py-2">
              <p className="mb-1 text-[11px] text-on-surface-variant">تعيين المحصل</p>
              <select
                value={collectorUserId ?? ''}
                disabled={assigning}
                onChange={(event) => {
                  onAssignCollector(event.target.value ? Number(event.target.value) : null)
                  setOpen(false)
                }}
                className="h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm text-xs"
                onClick={(event) => event.stopPropagation()}
              >
                <option value="">بدون محصل</option>
                {collectors?.map((collector) => (
                  <option key={collector.id} value={collector.id}>
                    {collector.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function CurrentInstallmentCard({
  row,
  selected,
  onSelect,
  onReconcile,
  onQuickCollectionStatus,
  quickStatusPending,
}: {
  row: InstallmentCollectionRow
  selected: boolean
  onSelect: () => void
  onReconcile: () => void
  onQuickCollectionStatus?: (status: 'no_answer') => void
  quickStatusPending?: boolean
}) {
  const remaining = rowRemaining(row)
  const installmentNo = row.installment_number ?? row.sequence ?? '—'
  const tier = String(row.display_tier ?? row.status)
  const canReconcile = userCanPerform(useAuthStore((s) => s.user), 'installments.reconcile')

  return (
    <div className={`rounded-xl border p-md ${tierRowClass(tier, selected)}`}>
      <div className="grid grid-cols-2 gap-xs sm:grid-cols-3 lg:grid-cols-[minmax(3.5rem,0.5fr)_minmax(5.5rem,0.85fr)_minmax(5.5rem,0.85fr)_minmax(4rem,0.55fr)_minmax(12rem,1.6fr)]">
        <InstallmentMetricCell label="رقم القسط في خطته">
          <span className="tabular-nums">#{installmentNo}</span>
        </InstallmentMetricCell>

        <InstallmentMetricCell label="المبلغ المستحق">
          <span className="tabular-nums">{remaining.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م</span>
        </InstallmentMetricCell>

        <InstallmentMetricCell label="تاريخ الاستحقاق" dir="ltr">
          <span className="tabular-nums font-semibold">{formatInvoiceDate(row.due_date)}</span>
        </InstallmentMetricCell>

        <InstallmentMetricCell label="الحالة">
          <StatusBadge status={tier} />
        </InstallmentMetricCell>

        <div className="col-span-2 rounded-lg border border-outline-variant/40 bg-surface-container-low/50 px-xs py-1.5 text-center sm:col-span-3 lg:col-span-1">
          <p className="text-[11px] font-medium text-on-surface-variant">الإجراء</p>
          <div className="mt-0.5 flex min-h-[1.5rem] flex-nowrap items-center justify-center gap-1">
            {row.status === 'cancelled' ? (
              <span className="text-xs text-on-surface-variant">ملغي</span>
            ) : !row.is_suspended ? (
              <button
                type="button"
                onClick={onSelect}
                className="rounded-lg bg-primary px-sm py-1 text-xs font-medium text-on-primary hover:bg-primary/90"
              >
                تحصيل
              </button>
            ) : (
              <Link
                to={row.sales_invoice_id ? `/contracts/${row.sales_invoice_id}?tab=problems` : '/problems'}
                className="text-xs text-on-surface-variant underline underline-offset-2"
              >
                معلّق
              </Link>
            )}
            {canReconcile && tier === 'overdue' && !row.is_suspended && row.status !== 'cancelled' && rowAllowsReconciliation(row) && (
              <button
                type="button"
                onClick={onReconcile}
                className="rounded-lg border border-outline-variant px-sm py-1 text-xs font-medium text-on-surface-variant hover:border-primary/40 hover:text-primary"
              >
                تصالح
              </button>
            )}
            {onQuickCollectionStatus && !row.is_suspended && row.status !== 'cancelled' && (
              <button
                type="button"
                disabled={quickStatusPending}
                onClick={() => onQuickCollectionStatus('no_answer')}
                className="whitespace-nowrap rounded-lg border border-outline-variant px-sm py-1 text-xs font-medium text-on-surface-variant hover:border-primary/40 hover:text-primary disabled:opacity-50"
              >
                لم يتم الرد
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function InstallmentDetailsTable({
  rows,
  selectedId,
  onSelect,
  onReconcile,
  showPaymentColumns = false,
}: Omit<InstallmentCollectionGroupedListProps, 'emptyMessage'> & { showPaymentColumns?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-outline-variant/60">
      <table className={`w-full text-sm ${showPaymentColumns ? 'min-w-[42rem]' : 'min-w-[32rem]'}`}>
        <thead>
          <tr className="border-b border-outline-variant/60 bg-surface-container-low text-[11px] text-on-surface-variant">
            <th className="px-sm py-2 text-start font-bold">ترتيب القسط</th>
            <th className="px-sm py-2 text-start font-bold">المبلغ</th>
            <th className="px-sm py-2 text-start font-bold">المتبقي</th>
            <th aria-sort="ascending" className="px-sm py-2 text-start font-bold">الاستحقاق</th>
            {showPaymentColumns && (
              <>
                <th className="px-sm py-2 text-start font-bold">تاريخ السداد</th>
                <th className="px-sm py-2 text-start font-bold">طريقة الدفع</th>
              </>
            )}
            <th className="px-sm py-2 text-start font-bold">الحالة</th>
            <th className="px-sm py-2 text-start font-bold"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const selected = selectedId === row.id
            const isPaid = row.status === 'paid' || Number(row.paid_amount) >= Number(row.amount)
            return (
              <tr
                key={row.id}
                className={`border-b border-outline-variant/40 ${tierRowClass(String(row.display_tier ?? row.status), selected)}`}
              >
                <td className="px-sm py-2 tabular-nums">{index + 1}</td>
                <td className="px-sm py-2 tabular-nums">{Number(row.amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })}</td>
                <td className="px-sm py-2 tabular-nums font-medium">
                  {isPaid ? '—' : rowRemaining(row).toLocaleString('ar-EG', { numberingSystem: 'latn' })}
                </td>
                <td className="px-sm py-2 tabular-nums">{formatInvoiceDate(row.due_date)}</td>
                {showPaymentColumns && (
                  <>
                    <td className="px-sm py-2 tabular-nums">
                      {row.paid_at ? formatInvoiceDate(row.paid_at) : '—'}
                    </td>
                    <td className="px-sm py-2">{formatInstallmentPaymentMethod(row.payment_method)}</td>
                  </>
                )}
                <td className="px-sm py-2">
                  <StatusBadge status={String(row.display_tier ?? row.status)} />
                </td>
                <td className="px-sm py-2">
                  {!isPaid && !row.is_suspended && row.status !== 'cancelled' && (
                    <button type="button" onClick={() => onSelect(row)} className="text-sm text-primary hover:underline">
                      تحصيل
                    </button>
                  )}
                  {!isPaid && !row.is_suspended && row.status !== 'cancelled' && row.display_tier === 'overdue' && rowAllowsReconciliation(row) && (
                    <button
                      type="button"
                      onClick={() => onReconcile(row)}
                      className="ms-2 text-xs text-on-surface-variant hover:underline"
                    >
                      تصالح
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ContractAllInstallmentsTable({
  invoiceId,
  selectedId,
  onSelect,
  onReconcile,
}: {
  invoiceId: number
} & Omit<InstallmentCollectionGroupedListProps, 'rows' | 'emptyMessage' | 'sortMode'>) {
  const query = useInfiniteQuery({
    queryKey: ['installments', 'by-invoice', invoiceId],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const { data } = await api.get<{
        data: InstallmentItem[]
        meta?: { current_page: number; last_page: number }
        current_page?: number
        last_page?: number
      }>('/installments', {
        params: {
          page: pageParam,
          per_page: INSTALLMENT_PAGE_SIZE,
          'filter[sales_invoice_id]': invoiceId,
          sort: 'due_date',
          include: 'salesInvoice.customer',
        },
      })
      return data
    },
    getNextPageParam: (lastPage) => {
      const current = lastPage.meta?.current_page ?? lastPage.current_page ?? 1
      const last = lastPage.meta?.last_page ?? lastPage.last_page ?? 1
      return current < last ? current + 1 : undefined
    },
    enabled: invoiceId > 0,
  })

  if (query.isLoading) {
    return <p className="text-sm text-on-surface-variant">جاري التحميل…</p>
  }

  if (query.isError) {
    return <p className="text-sm text-error">{getErrorMessage(query.error)}</p>
  }

  const rows = sortContractInstallments(
    (query.data?.pages ?? []).flatMap((page) =>
      page.data.map((item) => normalizeInstallmentItem(item) as InstallmentCollectionRow),
    ),
  )
  if (rows.length === 0) {
    return <p className="text-sm text-on-surface-variant">لا توجد أقساط على هذا التعاقد</p>
  }

  return (
    <div>
      <InstallmentDetailsTable
        rows={rows}
        selectedId={selectedId}
        onSelect={onSelect}
        onReconcile={onReconcile}
        showPaymentColumns
      />
      {query.hasNextPage ? (
        <button
          type="button"
          className="mt-sm text-sm text-primary hover:underline disabled:opacity-50"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'جاري التحميل…' : 'عرض المزيد'}
        </button>
      ) : null}
    </div>
  )
}

export function InstallmentCollectionGroupedList({
  rows,
  sortMode = 'priority',
  selectedId,
  onSelect,
  onReconcile,
  onQuickCollectionStatus,
  quickStatusPendingId = null,
  emptyMessage = 'لا توجد أقساط مستحقة',
  collectors = [],
  canAssign = false,
  onAssignCollector,
  assigningInvoiceId = null,
  compact = false,
  pageKey,
  focusCustomerId = null,
  onOpenProfile,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadMore,
}: InstallmentCollectionGroupedListProps) {
  const groups = useMemo(() => groupInstallmentsByCustomerAndContract(rows, sortMode), [rows, sortMode])
  const user = useAuthStore((s) => s.user)
  const canViewCustomers = userHasPermission(user, 'customers.manage') || userHasPermission(user, 'customers.view')
  const timeZone = useOrgSettingsStore((state) => state.general?.timezone || 'Africa/Cairo')
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const [expandedViews, setExpandedViews] = useState<Record<string, ContractExpandView>>({})
  const [actionsOpenByContract, setActionsOpenByContract] = useState<Record<string, boolean>>({})
  const [contractOpenByKey, setContractOpenByKey] = useState<Record<string, boolean>>({})
  const sentinelRef = useRef<HTMLDivElement>(null)
  const focusRef = useRef<HTMLDivElement>(null)
  const focusIndex = focusCustomerId
    ? groups.findIndex((group) => group.customerId === focusCustomerId)
    : -1

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (focusIndex < 0) return
    focusRef.current?.scrollIntoView({ block: 'start' })
  }, [focusIndex, pageKey])

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasNextPage || !onLoadMore || isFetchingNextPage) return
    let scrollRoot = node.parentElement
    while (scrollRoot) {
      const { overflowY } = window.getComputedStyle(scrollRoot)
      if (/^(auto|scroll)$/.test(overflowY) && scrollRoot.scrollHeight > scrollRoot.clientHeight) break
      scrollRoot = scrollRoot.parentElement
    }
    let requested = false
    const loadNextPage = () => {
      if (requested) return
      requested = true
      onLoadMore()
    }
    const checkScrollPosition = () => {
      const bounds = node.getBoundingClientRect()
      const rootBounds = scrollRoot?.getBoundingClientRect()
      const bottom = Math.min(rootBounds?.bottom ?? window.innerHeight, window.innerHeight)
      const top = Math.max(rootBounds?.top ?? 0, 0)
      if (bounds.top <= bottom + 160 && bounds.bottom >= top) loadNextPage()
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadNextPage()
      },
      { root: scrollRoot, rootMargin: '160px' },
    )
    observer?.observe(node)
    window.addEventListener('scroll', checkScrollPosition, { capture: true, passive: true })
    window.addEventListener('resize', checkScrollPosition)
    checkScrollPosition()
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', checkScrollPosition, true)
      window.removeEventListener('resize', checkScrollPosition)
    }
  }, [hasNextPage, isFetchingNextPage, onLoadMore])

  const toggleView = (key: string, view: ContractExpandView) => {
    setExpandedViews((prev) => {
      if (prev[key] === view) {
        const next = { ...prev }
        delete next[key]
        return next
      }
      return { ...prev, [key]: view }
    })
  }

  if (groups.length === 0) {
    return (
      <p className="rounded-lg border border-outline-variant bg-surface-container-low p-md text-center text-sm text-on-surface-variant">
        {emptyMessage}
      </p>
    )
  }

  return (
    <div className="space-y-sm">
      {groups.map((customer, index) => {
        const customerReminderDue = customer.contracts.some((contract) =>
          isReminderDueToday(contract.collectionReminderAt, timeZone, new Date(currentTime)),
        )
        return (
        <div
          key={customer.customerKey}
          ref={customer.customerId === focusCustomerId ? focusRef : undefined}
          className="scroll-mt-4"
        >
        <CollapsibleSection
          title={customer.customerName}
          summary={`${customer.contracts.length} عقد · ${customer.totalRemaining.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م متبقي${customer.overdueCount > 0 ? ` · ${customer.overdueCount} متأخر` : ''}`}
          defaultOpen={compact || index === 0 || customer.customerId === focusCustomerId}
          indicator={customerReminderDue ? <ReminderDueBell title="يوجد موعد متابعة حان وقته" /> : null}
          actions={
            customer.customerId && canViewCustomers ? (
              <Link
                to={`/customers/${customer.customerId}`}
                title="فتح بروفايل العميل"
                aria-label={`فتح بروفايل العميل ${customer.customerName}`}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/20"
                onClick={(e) => {
                  e.stopPropagation()
                  if (customer.customerId) onOpenProfile?.(customer.customerId)
                }}
              >
                <Icon name="open_in_new" size={16} />
                بروفايل
              </Link>
            ) : null
          }
        >
          {customer.customerPhones.length > 0 && (
            <div className="mb-sm grid grid-cols-2 gap-sm sm:grid-cols-3 lg:grid-cols-4">
              {customer.customerPhones.map((entry, index) => (
                <div
                  key={`${entry.number}-${index}`}
                  className="rounded-lg border border-outline-variant/40 bg-surface-container-low/50 px-sm py-2 text-center"
                >
                  <p className="text-[11px] font-medium text-on-surface-variant">
                    {(entry.label ?? '').trim() || `رقم ${index + 1}`}
                  </p>
                  <a
                    href={canViewFullPii(user) ? `tel:${entry.number.replace(/\s+/g, '')}` : undefined}
                    dir="ltr"
                    className="mt-1 block text-sm font-bold tabular-nums text-primary hover:underline"
                  >
                    {displayPhone(entry.number, canViewFullPii(user))}
                  </a>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-xs">
            {customer.contracts.map((contract, contractIndex) => {
              const contractKey = `${customer.customerKey}-${contract.invoiceId}`
              const expandedView = expandedViews[contractKey]
              const current = contract.current
              const multipleContracts = customer.contracts.length > 1
              const contractOpen =
                contractOpenByKey[contractKey] ?? (!multipleContracts || contractIndex === 0)
              const allRowsPaid = contract.rows.length > 0 && contract.rows.every((r) => r.status === 'paid')
              const contractTier = allRowsPaid ? 'paid' : contractFilterTier(contract.rows)
              const reminderDueToday = isReminderDueToday(
                contract.collectionReminderAt,
                timeZone,
                new Date(currentTime),
              )
              const deviceRow =
                contract.rows.find((row) => {
                  const serial = String(row.serial_number ?? '').trim()
                  const username = String(row.username ?? '').trim()
                  const sim = String(row.sim_number ?? '').trim()
                  return Boolean(serial || username || sim)
                }) ??
                current ??
                contract.rows[0]
              const serial = String(deviceRow?.serial_number ?? '').trim()
              const username = String(deviceRow?.username ?? '').trim()
              const sim = String(deviceRow?.sim_number ?? '').trim()
              const optionsMenu = (
                <ContractOptionsMenu
                  expandedView={expandedView}
                  onToggleDue={compact ? undefined : () => toggleView(contractKey, 'due')}
                  onToggleAll={compact ? undefined : () => toggleView(contractKey, 'all')}
                  canAssign={!compact && canAssign}
                  collectors={collectors}
                  collectorUserId={contract.collectorUserId}
                  assigning={assigningInvoiceId === contract.invoiceId}
                  onAssignCollector={
                    onAssignCollector
                      ? (collectorUserId) => onAssignCollector(contract.invoiceId, collectorUserId)
                      : undefined
                  }
                  canAddAction={Boolean(customer.customerId)}
                  onAddAction={() =>
                    setActionsOpenByContract((prev) => ({ ...prev, [contractKey]: true }))
                  }
                />
              )
              const reminderBell =
                reminderDueToday && contract.collectionReminderAt ? (
                  <ReminderDueBell
                    title={`حان موعد المتابعة · ${formatDatetime12hDisplay(contract.collectionReminderAt)}`}
                  />
                ) : null
              const contractHeaderActions = (
                <div className="flex shrink-0 items-center gap-1">
                  {reminderBell}
                  {optionsMenu}
                </div>
              )

              return (
                <div
                  key={contractKey}
                  className={`rounded-lg border ${
                    reminderDueToday
                      ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/15 shadow-sm'
                      : 'border-outline-variant/70 bg-surface-container-lowest'
                  } ${
                    multipleContracts && !contractOpen ? 'px-sm py-1' : 'p-sm'
                  }`}
                >
                  {multipleContracts && !contractOpen ? (
                    <div className="flex flex-nowrap items-center gap-xs overflow-x-auto">
                      <button
                        type="button"
                        aria-expanded={false}
                        aria-label={`فتح تعاقد ${contract.invoiceNumber}`}
                        onClick={() =>
                          setContractOpenByKey((prev) => ({ ...prev, [contractKey]: true }))
                        }
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low"
                      >
                        <Icon name="expand_more" size={22} />
                      </button>
                      <p className="min-w-0 flex-1 font-semibold text-on-surface">
                        تعاقد{' '}
                        {contract.invoiceId > 0 ? (
                          <Link
                            to={`/contracts/${contract.invoiceId}`}
                            dir="ltr"
                            className="text-primary hover:underline"
                            onClick={(e) => {
                              e.stopPropagation()
                              if (customer.customerId) onOpenProfile?.(customer.customerId)
                            }}
                          >
                            {contract.invoiceNumber}
                          </Link>
                        ) : (
                          contract.invoiceNumber
                        )}
                      </p>
                      <span className="tabular-nums text-sm font-medium text-on-surface">
                        {contract.totalRemaining.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </span>
                      <StatusBadge status={contractTier} />
                      {current && !current.is_suspended ? (
                        <button
                          type="button"
                          onClick={() => onSelect(current)}
                          className="rounded-lg bg-primary px-md py-1.5 text-sm font-medium text-on-primary hover:bg-primary/90"
                        >
                          تحصيل
                        </button>
                      ) : null}
                      {contractHeaderActions}
                    </div>
                  ) : (
                    <>
                  <div className="mb-xs">
                    <div className="mb-xs flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-xs">
                        {multipleContracts ? (
                          <button
                            type="button"
                            aria-expanded
                            aria-label={`طي تعاقد ${contract.invoiceNumber}`}
                            onClick={() =>
                              setContractOpenByKey((prev) => ({ ...prev, [contractKey]: false }))
                            }
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low"
                          >
                            <Icon name="expand_less" size={22} />
                          </button>
                        ) : null}
                        <p className="min-w-0 font-semibold text-on-surface">
                        تعاقد{' '}
                        {contract.invoiceId > 0 ? (
                          <Link
                            to={`/contracts/${contract.invoiceId}`}
                            dir="ltr"
                            className="text-primary hover:underline"
                            onClick={(e) => {
                              e.stopPropagation()
                              if (customer.customerId) onOpenProfile?.(customer.customerId)
                            }}
                          >
                            {contract.invoiceNumber}
                          </Link>
                        ) : (
                          contract.invoiceNumber
                        )}
                        </p>
                      </div>
                      {contractHeaderActions}
                    </div>
                    <div className="flex flex-nowrap items-center gap-1 overflow-x-auto">
                      <ContractMetaCell label="الأقساط">
                        <span className="tabular-nums">{contract.installmentCount}</span>
                      </ContractMetaCell>
                      <ContractMetaCell label="المتبقي">
                        <span className="tabular-nums">
                          {contract.totalRemaining.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                        </span>
                      </ContractMetaCell>
                      {contract.collectionStatus ? (
                        <ContractMetaCell label="حالة التحصيل">
                          {collectionStatusLabels[contract.collectionStatus] ?? contract.collectionStatus}
                        </ContractMetaCell>
                      ) : null}
                      {(contract.noAnswerCount > 0 || contract.collectionStatus === 'no_answer') ? (
                        <ContractMetaCell label="مرات عدم الرد">
                          <span className="tabular-nums">{contract.noAnswerCount}</span>
                        </ContractMetaCell>
                      ) : null}
                      <ContractMetaCell label="المحصل">
                        {contract.collectorName || 'بدون محصل'}
                      </ContractMetaCell>
                      <ContractMetaCell label="السريال" dir="ltr">
                        {serial || '—'}
                      </ContractMetaCell>
                      <ContractMetaCell label="اليوزر" dir="ltr">
                        {username || '—'}
                      </ContractMetaCell>
                      <ContractMetaCell label="الشريحة" dir="ltr">
                        {sim || '—'}
                      </ContractMetaCell>
                      {contract.collectionReminderAt ? (
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                            reminderDueToday
                              ? 'border-primary bg-primary text-on-primary shadow-sm'
                              : 'border-primary/25 bg-primary/5 text-primary'
                          }`}
                          title={`موعد التذكير: ${formatDatetime12hDisplay(contract.collectionReminderAt)}`}
                        >
                          <Icon name="schedule" size={16} />
                          <span className="sr-only">موعد التذكير: </span>
                          <span className="tabular-nums">
                            {reminderDueToday ? 'حان موعد المتابعة · ' : ''}
                            {formatDatetime12hDisplay(contract.collectionReminderAt)}
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <ContractCollectionActions
                    customerId={customer.customerId}
                    invoiceId={contract.invoiceId}
                    hasPhone={customer.customerPhones.length > 0}
                    hideTrigger
                    openActions={Boolean(actionsOpenByContract[contractKey])}
                    onOpenActionsChange={(open) =>
                      setActionsOpenByContract((prev) => ({ ...prev, [contractKey]: open }))
                    }
                  />

                  {current ? (
                    <CurrentInstallmentCard
                      row={current}
                      selected={selectedId === current.id}
                      onSelect={() => onSelect(current)}
                      onReconcile={() => onReconcile(current)}
                      onQuickCollectionStatus={
                        onQuickCollectionStatus
                          ? (status) => onQuickCollectionStatus(current, status)
                          : undefined
                      }
                      quickStatusPending={quickStatusPendingId === current.id}
                    />
                  ) : allRowsPaid ? (
                    <button
                      type="button"
                      onClick={() => {
                        const fallback = contract.rows[contract.rows.length - 1]
                        if (fallback) onSelect(fallback)
                      }}
                      className={`flex w-full items-center justify-between gap-sm rounded-lg border px-sm py-sm text-right text-sm ${
                        selectedId && contract.rows.some((row) => row.id === selectedId)
                          ? 'border-primary/40 bg-primary/10'
                          : 'border-outline-variant/70 bg-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center gap-xs">
                        <StatusBadge status="paid" />
                        <span className="text-on-surface">تم سداد الأقساط المعروضة</span>
                      </div>
                      {contract.rows[contract.rows.length - 1]?.paid_at ? (
                        <span className="tabular-nums text-xs text-on-surface-variant" dir="ltr">
                          {formatInvoiceDate(contract.rows[contract.rows.length - 1].paid_at)}
                        </span>
                      ) : null}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const fallback = contract.rows[0]
                        if (fallback) onSelect(fallback)
                      }}
                      className={`w-full rounded-lg border px-sm py-sm text-right text-sm ${
                        selectedId && contract.rows.some((row) => row.id === selectedId)
                          ? 'border-primary/40 bg-primary/10'
                          : 'border-outline-variant/70 bg-surface-container-low'
                      }`}
                    >
                      <Link
                        to={contract.invoiceId > 0 ? `/contracts/${contract.invoiceId}?tab=problems` : '/problems'}
                        className="inline-flex rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-medium text-on-surface-variant underline underline-offset-2"
                        onClick={(event) => event.stopPropagation()}
                      >
                        معلّق
                      </Link>
                      <p className="mt-1 text-on-surface">
                        {contract.collectionReminderAt
                          ? `متابعة ${formatDatetime12hDisplay(contract.collectionReminderAt)}`
                          : 'أضف ميعاد متابعة من لوحة التحصيل'}
                      </p>
                    </button>
                  )}

                  {expandedView === 'due' && (
                    <div className="mt-sm">
                      <InstallmentDetailsTable
                        rows={contract.rows}
                        selectedId={selectedId}
                        onSelect={onSelect}
                        onReconcile={onReconcile}
                      />
                    </div>
                  )}

                  {expandedView === 'all' && (
                    <div className="mt-sm">
                      <ContractAllInstallmentsTable
                        invoiceId={contract.invoiceId}
                        selectedId={selectedId}
                        onSelect={onSelect}
                        onReconcile={onReconcile}
                      />
                    </div>
                  )}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </CollapsibleSection>
        </div>
        )
      })}
      {hasNextPage ? (
        <div ref={sentinelRef} className="py-sm text-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={isFetchingNextPage || !onLoadMore}
            className="rounded-lg border border-primary/30 px-md py-2 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
          >
            {isFetchingNextPage ? 'جاري التحميل…' : 'عرض المزيد من العقود'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
