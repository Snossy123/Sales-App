import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, getErrorMessage } from '../../../api/client'
import type { Employee, HrmUserSalesTarget, PaginatedResponse } from '../../../api/types'
import { AppDatePicker } from '../../../components/AppDatePicker'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { SalesPageShell } from '../../../components/SalesPageShell'
import { ToastBanner } from '../../../components/ToastBanner'
import { formatAccountingMoney } from '../../../lib/format'
import { SalesTargetFormModal } from '../components/SalesTargetFormModal'
import { getPayrollPeriod, toLocalDateString } from '../lib/payrollPeriod'
import {
  formatTargetDate,
  salesTargetCommissionLabel,
  salesTargetEarnedLabel,
} from '../salesTargetCommission'

const PIE_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#06B6D4',
  '#EC4899',
  '#84CC16',
  '#F97316',
  '#6366F1',
]

type TargetWithEmployee = HrmUserSalesTarget & {
  employee?: { id?: number; name?: string }
}

interface BreakdownRow {
  sales_invoice_id: number
  invoice_number?: string
  invoice_date?: string | null
  customer_name?: string | null
  attribution_source?: string
  attribution_label?: string
  paid_amount?: number
  down_payment?: number
  review_status?: string | null
  exclusion_reason?: string
  note?: string
}

interface TargetBreakdownResponse {
  target: TargetWithEmployee
  period_start: string
  period_end: string
  counted_contracts: BreakdownRow[]
  eligible_not_allocated: BreakdownRow[]
  excluded_contracts: BreakdownRow[]
  summary: {
    commission_earned: string
    commission_prorated: string
    achievement_percent: number
    is_achieved: boolean
    achieved_count: number
    target_count: number
  }
  message?: string
}

function employeeName(row: TargetWithEmployee): string {
  return row.employee?.name ?? `#${row.employee_id}`
}

function TargetBarTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: { name?: string; التارجت?: number; المحقق?: number } }>
}) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null

  return (
    <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-xs text-xs shadow-sm">
      <p className="mb-xs font-medium text-on-surface">{row.name}</p>
      <p className="text-on-surface-variant">التارجت: {row.التارجت ?? 0}</p>
      <p className="text-on-surface-variant">المحقق: {row.المحقق ?? 0}</p>
    </div>
  )
}

function aggregateByEmployee(targets: TargetWithEmployee[]) {
  const map = new Map<number, { employee_id: number; name: string; target: number; achieved: number }>()

  for (const row of targets) {
    const existing = map.get(row.employee_id)
    const target = Number(row.target_count ?? 0)
    const achieved = Number(row.achieved_count ?? 0)
    if (existing) {
      existing.target += target
      existing.achieved += achieved
    } else {
      map.set(row.employee_id, {
        employee_id: row.employee_id,
        name: employeeName(row),
        target,
        achieved,
      })
    }
  }

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'ar'))
}

export function HrmSalesTargetsPage() {
  const queryClient = useQueryClient()
  const [modalOpen, setModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<HrmUserSalesTarget | null>(null)
  const [employeeFilter, setEmployeeFilter] = useState<string>('all')
  const [fromFilter, setFromFilter] = useState<string>(() => getPayrollPeriod(1).start)
  const [toFilter, setToFilter] = useState<string>(() => getPayrollPeriod(1).end)
  const [breakdownTargetId, setBreakdownTargetId] = useState<number | null>(null)
  const [toast, setToast] = useState('')

  const employeesQuery = useQuery({
    queryKey: ['employees', 'sales-targets-filter'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 200 },
      })
      return data.data ?? []
    },
  })

  const targetsQuery = useQuery({
    queryKey: ['hrm', 'sales-targets', employeeFilter, fromFilter, toFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 100,
        include: 'employee',
      }
      if (employeeFilter !== 'all') {
        params['filter[employee_id]'] = Number(employeeFilter)
      }
      if (fromFilter) params.from = fromFilter
      if (toFilter) params.to = toFilter
      const { data } = await api.get<PaginatedResponse<TargetWithEmployee>>('/hrm/sales-targets', {
        params,
      })
      return data.data ?? []
    },
  })

  const breakdownQuery = useQuery({
    queryKey: ['hrm', 'sales-targets', 'breakdown', breakdownTargetId],
    enabled: breakdownTargetId !== null,
    queryFn: async () => {
      const { data } = await api.get<TargetBreakdownResponse>(`/hrm/sales-targets/${breakdownTargetId}/breakdown`)
      return data
    },
  })

  const recalcMutation = useMutation({
    mutationFn: async (targetId: number) => {
      const { data } = await api.post<TargetBreakdownResponse>(`/hrm/sales-targets/${targetId}/recalculate`)
      return data
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['hrm', 'sales-targets'] })
      setToast(res.message ?? 'تم إعادة احتساب التارجت بنجاح')
    },
    onError: (err) => setToast(getErrorMessage(err)),
  })

  const today = toLocalDateString(new Date())
  const filteredTargets = useMemo(() => targetsQuery.data ?? [], [targetsQuery.data])
  const chartTargets = useMemo(() => {
    if (fromFilter || toFilter) return filteredTargets
    return filteredTargets.filter(
      (t) => formatTargetDate(t.target_start) <= today && formatTargetDate(t.target_end) >= today,
    )
  }, [filteredTargets, fromFilter, toFilter, today])

  const chartRows = useMemo(() => aggregateByEmployee(chartTargets), [chartTargets])

  const summary = useMemo(() => {
    const target = chartRows.reduce((sum, row) => sum + row.target, 0)
    const achieved = chartRows.reduce((sum, row) => sum + row.achieved, 0)
    const percent = target > 0 ? Math.min(100, Math.round((achieved / target) * 100)) : 0
    return { target, achieved, percent }
  }, [chartRows])

  const barData = useMemo(
    () =>
      chartRows.map((row) => ({
        name: row.name,
        التارجت: row.target,
        المحقق: row.achieved,
        المتبقي: Math.max(0, row.target - row.achieved),
      })),
    [chartRows],
  )

  const pieData = useMemo(
    () =>
      chartRows
        .filter((row) => row.achieved > 0)
        .map((row) => ({ name: row.name, value: row.achieved })),
    [chartRows],
  )

  return (
    <SalesPageShell
      title="أهداف المبيعات"
      subtitle="إسناد التعاقدات (فرع / موظف / ترشيح مسجل صراحةً)، تفصيل أسباب الاستبعاد، واحتساب العمولة عند التحقيق"
      actions={
        <button
          type="button"
          onClick={() => {
            setEditTarget(null)
            setModalOpen(true)
          }}
          className="rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary"
        >
          هدف جديد
        </button>
      }
    >
      {toast && (
        <div className="mb-sm">
          <ToastBanner message={toast} onDismiss={() => setToast('')} />
        </div>
      )}

      {/* Employee + Period Filters */}
      <div className="mb-md flex flex-wrap items-end gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-3">
        <div className="w-full max-w-[220px] space-y-1">
          <label htmlFor="employee-filter" className="text-xs font-medium text-on-surface-variant">
            الموظف
          </label>
          <select
            id="employee-filter"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm text-sm text-on-surface"
          >
            <option value="all">الكل</option>
            {(employeesQuery.data ?? []).map((emp) => (
              <option key={emp.id} value={String(emp.id)}>
                {emp.name}
              </option>
            ))}
          </select>
        </div>

        <div className="w-40 space-y-1">
          <span className="text-xs font-medium text-on-surface-variant">من تاريخ</span>
          <AppDatePicker
            value={fromFilter}
            onChange={setFromFilter}
            className="h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm text-sm"
          />
        </div>

        <div className="w-40 space-y-1">
          <span className="text-xs font-medium text-on-surface-variant">إلى تاريخ</span>
          <AppDatePicker
            value={toFilter}
            min={fromFilter || undefined}
            onChange={setToFilter}
            className="h-9 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const p = getPayrollPeriod(1)
              setFromFilter(p.start)
              setToFilter(p.end)
            }}
            className="h-9 rounded-lg border border-outline-variant px-3 text-xs font-medium hover:bg-surface-container-low"
          >
            الشهر الحالي
          </button>
          <button
            type="button"
            onClick={() => {
              setFromFilter('')
              setToFilter('')
              setEmployeeFilter('all')
            }}
            className="h-9 rounded-lg border border-outline-variant px-3 text-xs font-medium text-on-surface-variant hover:bg-surface-container-low"
          >
            عرض الكل
          </button>
        </div>
      </div>

      {chartRows.length > 0 && (
        <div className="mb-md space-y-md">
          <div className="max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
            <div className="mb-sm flex items-center justify-between gap-sm">
              <div className="flex items-center gap-sm">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Icon name="track_changes" size={18} className="text-primary" />
                </span>
                <h2 className="text-sm font-semibold text-on-surface">تقدم التارجت</h2>
              </div>
              <span className="text-sm font-bold tabular-nums text-on-surface">
                {summary.achieved}/{summary.target}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-surface-container">
              <div
                className="ms-auto h-full rounded-full bg-primary transition-all"
                style={{ width: `${summary.percent}%` }}
              />
            </div>
            <p className="mt-xs text-left text-xs text-on-surface-variant tabular-nums">
              {summary.percent}% · تعاقد
            </p>
          </div>

          <div className="grid grid-cols-1 gap-md xl:grid-cols-2">
            <div className="min-h-[300px] rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
              <p className="mb-sm text-xs font-semibold text-on-surface-variant">
                التارجت مقابل المحقق
              </p>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={barData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-outline-variant, #e2e8f0)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip content={<TargetBarTooltip />} />
                  <Legend />
                  <Bar dataKey="المحقق" stackId="target" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="المتبقي" name="التارجت" stackId="target" fill="#93C5FD" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="min-h-[300px] rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
              <p className="mb-sm text-xs font-semibold text-on-surface-variant">
                حصة كل موظف من المحقق
              </p>
              {pieData.length === 0 ? (
                <div className="flex h-[280px] items-center justify-center text-sm text-on-surface-variant">
                  لا يوجد تعاقدات محققة في الفترة المحددة
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={95}
                      paddingAngle={2}
                    >
                      {pieData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => [`${value} تعاقد`, 'المحقق']} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}

      <AsyncState
        isLoading={targetsQuery.isLoading}
        isError={targetsQuery.isError}
        error={targetsQuery.error}
      >
        <DataTable<TargetWithEmployee & Record<string, unknown>>
          data={filteredTargets as (TargetWithEmployee & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          pageSize={15}
          emptyMessage="لا توجد أهداف مبيعات مطابقة للفترة/الموظف"
          columns={[
            {
              key: 'employee',
              header: 'الموظف',
              render: (row) => employeeName(row as TargetWithEmployee),
            },
            {
              key: 'target_start',
              header: 'من',
              render: (row) => (
                <span dir="ltr" className="font-mono text-xs tabular-nums">
                  {formatTargetDate(String(row.target_start ?? ''))}
                </span>
              ),
            },
            {
              key: 'target_end',
              header: 'إلى',
              render: (row) => (
                <span dir="ltr" className="font-mono text-xs tabular-nums">
                  {formatTargetDate(String(row.target_end ?? ''))}
                </span>
              ),
            },
            {
              key: 'progress',
              header: 'التقدم',
              render: (row) => (
                <span className="font-bold tabular-nums">
                  {row.achieved_count ?? 0}/{row.target_count ?? 0}
                  <span className="mr-1.5 text-[11px] font-normal text-on-surface-variant">
                    ({Number(row.achievement_percent ?? 0)}%)
                  </span>
                </span>
              ),
            },
            {
              key: 'commission',
              header: 'العمولة',
              render: (row) => salesTargetCommissionLabel(row as HrmUserSalesTarget),
            },
            {
              key: 'commission_earned',
              header: 'المستحق',
              render: (row) => {
                const t = row as HrmUserSalesTarget
                const prorated = Number(t.commission_prorated ?? 0)
                return (
                  <div className="text-xs tabular-nums">
                    <div className={Number(t.commission_earned ?? 0) > 0 ? 'font-bold text-success' : 'font-medium text-on-surface-variant'}>
                      {salesTargetEarnedLabel(t)}
                    </div>
                    {t.commission_type === 'fixed' && !t.is_achieved && prorated > 0 && (
                      <div className="text-[10px] text-on-surface-variant">
                        تناسبي: {formatAccountingMoney(prorated)}
                      </div>
                    )}
                  </div>
                )
              },
            },
            {
              key: 'actions',
              header: 'إجراءات',
              render: (row) => (
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setBreakdownTargetId(row.id)}
                    className="font-bold text-primary hover:underline"
                  >
                    تفصيل التقدم
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditTarget(row as HrmUserSalesTarget)
                      setModalOpen(true)
                    }}
                    className="text-on-surface hover:underline"
                  >
                    تعديل
                  </button>
                  <Link
                    to={`/hrm/employees/${row.employee_id}`}
                    className="text-on-surface-variant hover:underline"
                  >
                    الموظف
                  </Link>
                </div>
              ),
            },
          ]}
        />
      </AsyncState>

      {/* Sales Target Diagnostic Breakdown & Recalculate Modal */}
      <Modal
        open={breakdownTargetId !== null}
        onClose={() => setBreakdownTargetId(null)}
        title={`تفصيل التقدم — ${breakdownQuery.data?.target?.employee?.name ?? ''}`}
        size="lg"
      >
        <AsyncState isLoading={breakdownQuery.isLoading} isError={breakdownQuery.isError} error={breakdownQuery.error}>
          {breakdownQuery.data && (
            <div className="space-y-3 text-xs" dir="rtl">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <div>
                  <p className="font-bold">
                    الفترة: <span dir="ltr" className="font-mono">{breakdownQuery.data.period_start} → {breakdownQuery.data.period_end}</span>
                  </p>
                  <p className="mt-0.5 tabular-nums">
                    المحقق: <strong>{breakdownQuery.data.summary.achieved_count}/{breakdownQuery.data.summary.target_count}</strong> ({breakdownQuery.data.summary.achievement_percent}%)
                    {' · '}المستحق: <strong>{formatAccountingMoney(breakdownQuery.data.summary.commission_earned)}</strong>
                    {' · '}تناسبي: <strong>{formatAccountingMoney(breakdownQuery.data.summary.commission_prorated)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={recalcMutation.isPending}
                  onClick={() => recalcMutation.mutate(breakdownQuery.data!.target.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary disabled:opacity-50"
                >
                  <Icon name="refresh" size={14} />
                  {recalcMutation.isPending ? 'جاري الاحتساب...' : 'إعادة احتساب'}
                </button>
              </div>

              {/* Eligible but NOT allocated */}
              {breakdownQuery.data.eligible_not_allocated.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5">
                  <p className="mb-1.5 font-bold text-amber-900">
                    عقود مستحقة غير مدرجة ({breakdownQuery.data.eligible_not_allocated.length}) — اضغط «إعادة احتساب» لإضافتها:
                  </p>
                  <div className="space-y-1">
                    {breakdownQuery.data.eligible_not_allocated.map((r) => (
                      <div key={r.sales_invoice_id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface-container-lowest px-2 py-1">
                        <span>
                          <Link to={`/contracts/${r.sales_invoice_id}`} className="font-mono font-bold text-primary hover:underline">
                            {r.invoice_number}
                          </Link>
                          {' · '}{r.customer_name} · {r.attribution_label}
                        </span>
                        <span dir="ltr" className="font-mono text-[11px] tabular-nums">
                          {r.invoice_date} · مدفوع {r.paid_amount} · مقدم {r.down_payment}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Counted */}
              <div className="rounded-lg border border-outline-variant p-2.5">
                <p className="mb-1.5 font-bold text-success">
                  العقود المحتسبة ({breakdownQuery.data.counted_contracts.length})
                </p>
                {breakdownQuery.data.counted_contracts.length === 0 ? (
                  <p className="text-on-surface-variant">لا توجد عقود محتسبة بعد.</p>
                ) : (
                  <div className="max-h-48 space-y-1 overflow-y-auto">
                    {breakdownQuery.data.counted_contracts.map((r) => (
                      <div key={r.sales_invoice_id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface-container-low/50 px-2 py-1">
                        <span>
                          <Link to={`/contracts/${r.sales_invoice_id}`} className="font-mono font-bold text-primary hover:underline">
                            {r.invoice_number}
                          </Link>
                          {' · '}{r.customer_name} · <span className="font-bold text-secondary">{r.attribution_label}</span>
                        </span>
                        <span dir="ltr" className="font-mono text-[11px] tabular-nums">
                          {r.invoice_date} · مدفوع {r.paid_amount} · مقدم {r.down_payment}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Excluded */}
              <div className="rounded-lg border border-outline-variant p-2.5">
                <p className="mb-1.5 font-bold text-error">
                  العقود المستبعدة وسبب الاستبعاد ({breakdownQuery.data.excluded_contracts.length})
                </p>
                {breakdownQuery.data.excluded_contracts.length === 0 ? (
                  <p className="text-on-surface-variant">لا توجد عقود مستبعدة.</p>
                ) : (
                  <div className="max-h-52 space-y-1 overflow-y-auto">
                    {breakdownQuery.data.excluded_contracts.map((r) => (
                      <div key={r.sales_invoice_id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-error/5 px-2 py-1">
                        <span>
                          <Link to={`/contracts/${r.sales_invoice_id}`} className="font-mono font-bold text-primary hover:underline">
                            {r.invoice_number}
                          </Link>
                          {' · '}{r.customer_name} · <span className="font-bold text-error">{r.exclusion_reason}</span>
                        </span>
                        <span dir="ltr" className="font-mono text-[11px] tabular-nums">
                          {r.invoice_date} · مدفوع {r.paid_amount} · مقدم {r.down_payment}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </AsyncState>
      </Modal>

      <SalesTargetFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        target={editTarget}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ['hrm', 'sales-targets'] })}
      />
    </SalesPageShell>
  )
}
