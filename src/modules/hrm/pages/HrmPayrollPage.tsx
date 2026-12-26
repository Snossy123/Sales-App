import { useEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Branch, Employee, HrmPayrollRecord, PaginatedResponse } from '../../../api/types'
import { AppDatePicker } from '../../../components/AppDatePicker'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { NumericInput } from '../../../components/ui/NumericInput'
import { TextArea } from '../../../components/ui/TextArea'
import { getListScopeQueryKey, mergeScopedListParams } from '../../../lib/dataScope'
import { useAuthStore } from '../../../stores/authStore'
import { EmployeeSearchSelect } from '../components/EmployeeSearchSelect'
import { getPayrollPeriod } from '../lib/payrollPeriod'

interface PayrollSummaryTotals {
  count: number
  basic_salary: number
  base_allowances_total: number
  unused_zero_leave_payout: number
  bonus_total: number
  deductions_total: number
  loan_installment_total: number
  partial_adjustment_total: number
  final_total: number
}

interface PayrollCursorPage {
  data: HrmPayrollRecord[]
  total: number
  per_page: number
  has_more: boolean
  next_cursor: string | null
  filtered_summary: PayrollSummaryTotals
  global_summary: PayrollSummaryTotals
}

const fmt = (n?: string | number | null) =>
  Number(n ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })

const inputClass = 'w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-2 text-sm'

function lifecycleLabel(status?: string | null): string {
  switch (status) {
    case 'reviewed':
      return 'تمت المراجعة'
    case 'approved':
      return 'معتمد'
    case 'paid':
      return 'تم الصرف'
    case 'closed':
      return 'مغلق ومقفل'
    case 'reversed':
      return 'معكوس'
    default:
      return 'مسودة'
  }
}

function payoutMethodLabel(method?: string | null): string {
  switch (method) {
    case 'cash':
      return 'نقدي'
    case 'whatsapp':
    case 'wallet':
      return 'واتساب / محفظة'
    case 'bank':
    case 'bank_transfer':
    case 'transfer':
      return 'تحويل'
    default:
      return 'غير محدد'
  }
}

function buildEmptyForm() {
  const period = getPayrollPeriod(21)
  return {
    employee_id: '' as number | '',
    period_start: period.start,
    period_end: period.end,
    duration: '1',
    duration_unit: 'month',
    rate: '',
    payment_status: 'due',
  }
}

export function HrmPayrollPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const listScopeKey = getListScopeQueryKey(user)

  const [createOpen, setCreateOpen] = useState(false)
  const [lifecycleFilter, setLifecycleFilter] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [payoutFilter, setPayoutFilter] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [form, setForm] = useState(buildEmptyForm)
  const [successToast, setSuccessToast] = useState('')
  const [actionError, setActionError] = useState('')

  const [payTarget, setPayTarget] = useState<HrmPayrollRecord | null>(null)
  const [payMethod, setPayMethod] = useState('cash')
  const [payNumber, setPayNumber] = useState('')

  const [reverseTarget, setReverseTarget] = useState<HrmPayrollRecord | null>(null)
  const [reverseReason, setReverseReason] = useState('')

  const [payslipTarget, setPayslipTarget] = useState<HrmPayrollRecord | null>(null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)

  const branchesQuery = useQuery({
    queryKey: ['branches', 'payroll-list'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', { params: { per_page: 100 } })
      return data.data
    },
  })

  const payrollQuery = useInfiniteQuery({
    queryKey: ['hrm', 'payroll', 'cursor', lifecycleFilter, branchFilter, payoutFilter, searchQ],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const params: Record<string, string | number> = {
        pagination: 'cursor',
        per_page: 20,
      }
      if (pageParam) params.cursor = pageParam
      if (lifecycleFilter) params.lifecycle_status = lifecycleFilter
      if (branchFilter) params.branch_id = branchFilter
      if (payoutFilter) params.payout_method = payoutFilter
      if (searchQ.trim()) params.q = searchQ.trim()

      const { data } = await api.get<PayrollCursorPage>('/hrm/payroll', { params, signal })
      return data
    },
    getNextPageParam: (last) => (last.has_more ? last.next_cursor : undefined),
  })

  const rows = useMemo(() => {
    const seen = new Set<number>()
    const merged: HrmPayrollRecord[] = []
    for (const page of payrollQuery.data?.pages ?? []) {
      for (const r of page.data ?? []) {
        if (seen.has(r.id)) continue
        seen.add(r.id)
        merged.push(r)
      }
    }
    return merged
  }, [payrollQuery.data?.pages])

  const firstPage = payrollQuery.data?.pages[0]
  const totalCount = firstPage?.total ?? 0
  const filteredSummary = firstPage?.filtered_summary
  const globalSummary = firstPage?.global_summary

  useEffect(() => {
    const sentinel = sentinelRef.current
    const root = scrollRef.current
    if (!sentinel || !root) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          payrollQuery.hasNextPage &&
          !payrollQuery.isFetchingNextPage &&
          !payrollQuery.isFetchNextPageError
        ) {
          void payrollQuery.fetchNextPage()
        }
      },
      { root, rootMargin: '120px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [payrollQuery])

  const previewQuery = useQuery({
    queryKey: ['hrm', 'payroll', 'preview', form.employee_id, form.period_start, form.period_end, form.duration, form.rate],
    enabled: createOpen && form.employee_id !== '',
    queryFn: async () => {
      const { data } = await api.get<{
        period_start?: string
        period_end?: string
        basic_salary: number
        daily_rate: number
        gross_total: number
        final_total: number
        allowances_total: number
        base_allowances_total?: number
        bonus_total: number
        leave_deduction_days: number
        leave_deduction_total: number
        approved_zero_leave_days: number
        unused_zero_leave_days: number
        unused_zero_leave_payout: number
        unused_zero_leave_requires_decision: boolean
        unused_zero_leave_note?: string | null
        deductions_total: number
        loan_installment_total: number
        partial_adjustment_total: number
        excluded_items?: Array<{ id: number; description: string; amount: number; reason_label: string }>
      }>('/hrm/payroll/preview', {
        params: {
          employee_id: form.employee_id,
          period_start: form.period_start || undefined,
          period_end: form.period_end || undefined,
          duration: form.duration || 1,
          rate: form.rate || undefined,
        },
      })
      return data
    },
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'payroll', listScopeKey],
    queryFn: async () => {
      const params = mergeScopedListParams(user, { per_page: 200, include: 'branch' })
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', { params })
      return data.data
    },
    enabled: createOpen,
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        employee_id: Number(form.employee_id),
        branch_id: user?.branch_id ?? undefined,
        period_start: form.period_start || undefined,
        period_end: form.period_end || undefined,
        duration: Number(form.duration),
        duration_unit: form.duration_unit,
        rate: form.rate ? Number(form.rate) : undefined,
        payment_status: 'due',
      }
      const { data } = await api.post<HrmPayrollRecord>('/hrm/payroll', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setCreateOpen(false)
      setForm(buildEmptyForm())
      setSuccessToast('تم إنشاء مسودة سجل المرتب بنجاح')
    },
  })

  const transitionMutation = useMutation({
    mutationFn: async ({
      id,
      target_status,
      payout_method,
      payout_number,
    }: {
      id: number
      target_status: 'reviewed' | 'approved' | 'paid' | 'closed'
      payout_method?: string
      payout_number?: string
    }) => {
      const { data } = await api.post<HrmPayrollRecord>(`/hrm/payroll/${id}/transition`, {
        target_status,
        payout_method,
        payout_number,
      })
      return data
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setActionError('')
      setPayTarget(null)
      setSuccessToast(`تم تحديث الحالة إلى «${lifecycleLabel(vars.target_status)}»`)
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const reverseMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: number; reason: string }) => {
      const { data } = await api.post<HrmPayrollRecord>(`/hrm/payroll/${id}/reverse`, { reason })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setActionError('')
      setReverseTarget(null)
      setReverseReason('')
      setSuccessToast('تم عكس سجل المرتب بتوثيق كامل واستعادة رصيد السلفة')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const openPayDialog = (row: HrmPayrollRecord) => {
    const method = row.payout_method_snapshot || row.employee?.payout_method || 'cash'
    const number =
      row.payout_number_snapshot ||
      (method === 'whatsapp' || method === 'wallet'
        ? (row.employee?.payout_whatsapp_number || row.employee?.payout_detail || '')
        : (row.employee?.payout_transfer_number || row.employee?.payout_detail || ''))
    setPayTarget(row)
    setPayMethod(method)
    setPayNumber(method === 'cash' ? '' : number)
  }

  return (
    <div className="flex h-[calc(100vh-88px)] flex-col gap-3 overflow-hidden" dir="rtl">
      <div className="shrink-0">
        <PageHeader
          title="سجلات الصرف وحالتها"
          subtitle="مسودة ← مراجعة ← اعتماد ← صرف ← إغلاق وقفل، مع قسيمة مرتب للطباعة / PDF وعكس موثّق"
          actions={
            <button
              type="button"
              onClick={() => { setForm(buildEmptyForm()); setCreateOpen(true) }}
              className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
            >
              <Icon name="add" size={18} />
              إنشاء سجل مرتب
            </button>
          }
        />
      </div>

      {successToast && <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />}
      {actionError && <p className="shrink-0 rounded-lg border border-error/30 bg-error/5 px-3 py-1.5 text-xs text-error">{actionError}</p>}

      {/* Filtered vs Global Summary Strip */}
      {filteredSummary && globalSummary && (
        <div className="grid shrink-0 grid-cols-2 gap-2 md:grid-cols-6">
          <div className="rounded-lg border border-primary/40 bg-primary/5 p-2">
            <div className="text-[11px] font-bold text-primary">المفلتر ({filteredSummary.count})</div>
            <div className="text-base font-black tabular-nums text-primary">{fmt(filteredSummary.final_total)} ج.م</div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-2">
            <div className="text-[11px] text-on-surface-variant">الإجمالي العام ({globalSummary.count})</div>
            <div className="text-base font-bold tabular-nums">{fmt(globalSummary.final_total)} ج.م</div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-2">
            <div className="text-[11px] text-on-surface-variant">بدل راحة غير مستخدمة</div>
            <div className="text-sm font-bold tabular-nums text-success">{fmt(filteredSummary.unused_zero_leave_payout)} ج.م</div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-2">
            <div className="text-[11px] text-on-surface-variant">البونص</div>
            <div className="text-sm font-bold tabular-nums text-success">{fmt(filteredSummary.bonus_total)} ج.م</div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-2">
            <div className="text-[11px] text-on-surface-variant">الخصومات + الإجازات</div>
            <div className="text-sm font-bold tabular-nums text-error">{fmt(filteredSummary.deductions_total)} ج.م</div>
          </div>
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-2">
            <div className="text-[11px] text-on-surface-variant">قسط السلف</div>
            <div className="text-sm font-bold tabular-nums text-error">{fmt(filteredSummary.loan_installment_total)} ج.م</div>
          </div>
        </div>
      )}

      {/* Compact Filters */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest p-2">
        <input
          type="text"
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
          placeholder="بحث برقم السجل أو الموظف..."
          className="h-8 min-w-[160px] flex-1 rounded-lg border border-outline-variant px-2 text-xs"
        />
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="h-8 rounded-lg border border-outline-variant px-2 text-xs">
          <option value="">كل الفروع</option>
          {(branchesQuery.data ?? []).map((b) => <option key={b.id} value={String(b.id)}>{b.name_ar ?? b.name}</option>)}
        </select>
        <select value={payoutFilter} onChange={(e) => setPayoutFilter(e.target.value)} className="h-8 rounded-lg border border-outline-variant px-2 text-xs">
          <option value="">كل طرق الدفع</option>
          <option value="cash">نقدي</option>
          <option value="transfer">تحويل</option>
          <option value="whatsapp">واتساب / محفظة</option>
        </select>
        <select value={lifecycleFilter} onChange={(e) => setLifecycleFilter(e.target.value)} className="h-8 rounded-lg border border-outline-variant px-2 text-xs">
          <option value="">كل الحالات</option>
          <option value="draft">مسودة</option>
          <option value="reviewed">تمت المراجعة</option>
          <option value="approved">معتمد</option>
          <option value="paid">تم الصرف</option>
          <option value="closed">مغلق ومقفل</option>
          <option value="reversed">معكوس</option>
        </select>
      </div>

      {/* Bounded Scroll Table */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[980px] table-fixed border-collapse text-right text-xs">
            <thead className="sticky top-0 z-10 border-b border-outline-variant bg-surface-container-low font-bold text-on-surface-variant">
              <tr>
                <th className="w-[10%] px-3 py-2">المرجع</th>
                <th className="w-[15%] px-3 py-2">الموظف</th>
                <th className="w-[13%] px-3 py-2">الفترة</th>
                <th className="w-[9%] px-3 py-2">الأساسي</th>
                <th className="w-[14%] px-3 py-2">بدلات / راحة / بونص</th>
                <th className="w-[13%] px-3 py-2">إجازة / خصم / سلفة</th>
                <th className="w-[9%] px-3 py-2">الصافي</th>
                <th className="w-[9%] px-3 py-2">الحالة</th>
                <th className="w-[8%] px-3 py-2">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {payrollQuery.isLoading ? (
                <tr><td colSpan={9} className="py-10 text-center text-on-surface-variant">جاري التحميل...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-on-surface-variant">لا توجد سجلات مرتبات مطابقة</td></tr>
              ) : (
                rows.map((row) => {
                  const stage = row.lifecycle_status || (row.payment_status === 'paid' ? 'paid' : 'draft')
                  return (
                    <tr key={row.id} className="hover:bg-surface-container-low/50">
                      <td className="px-3 py-2 font-mono font-bold">
                        {row.ref_no || `#${row.id}`}
                        {row.is_legacy_snapshot && (
                          <span className="mt-0.5 block rounded bg-amber-500/15 px-1 py-0.5 text-[10px] font-sans text-amber-800">
                            سجل قديم بلا لقطة
                          </span>
                        )}
                      </td>
                      <td className="truncate px-3 py-2 font-bold">{row.employee?.name ?? '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono tabular-nums">
                        {row.period_start && row.period_end
                          ? `${String(row.period_start).slice(0, 10)} → ${String(row.period_end).slice(0, 10)}`
                          : '—'}
                      </td>
                      <td className="px-3 py-2 tabular-nums">{fmt(row.basic_salary ?? row.gross_total)}</td>
                      <td className="px-3 py-2 tabular-nums">
                        <div>بدلات: {fmt(Math.max(0, Number(row.allowances_total ?? 0) - Number(row.unused_zero_leave_payout ?? 0)))}</div>
                        {Number(row.unused_zero_leave_payout ?? 0) > 0 && (
                          <div className="text-success">راحة ({row.unused_zero_leave_days ?? 0}): {fmt(row.unused_zero_leave_payout)}</div>
                        )}
                        <div className="text-success">بونص: {fmt(row.bonus_total)}</div>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-error">
                        <div>إجازة: {fmt(row.leave_deduction_total)}</div>
                        <div>خصم: {fmt(row.deductions_total)}</div>
                        <div>سلفة: {fmt(row.loan_installment_total)}</div>
                      </td>
                      <td className="px-3 py-2 text-sm font-black tabular-nums text-primary">{fmt(row.final_total)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={stage === 'paid' || stage === 'closed' ? 'paid' : stage === 'reversed' ? 'rejected' : 'pending'} label={lifecycleLabel(stage)} />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col items-start gap-0.5">
                          {stage === 'draft' && (
                            <button type="button" onClick={() => transitionMutation.mutate({ id: row.id, target_status: 'reviewed' })} className="font-bold text-primary hover:underline">مراجعة</button>
                          )}
                          {stage === 'reviewed' && (
                            <button type="button" onClick={() => transitionMutation.mutate({ id: row.id, target_status: 'approved' })} className="font-bold text-primary hover:underline">اعتماد</button>
                          )}
                          {stage === 'approved' && (
                            <button type="button" onClick={() => openPayDialog(row)} className="font-bold text-secondary hover:underline">صرف</button>
                          )}
                          {stage === 'paid' && (
                            <button type="button" onClick={() => transitionMutation.mutate({ id: row.id, target_status: 'closed' })} className="font-bold text-on-surface hover:underline">إغلاق وقفل</button>
                          )}
                          {stage !== 'closed' && stage !== 'reversed' && (
                            <button type="button" onClick={() => { setReverseTarget(row); setReverseReason('') }} className="text-error hover:underline">عكس</button>
                          )}
                          <button type="button" onClick={() => setPayslipTarget(row)} className="text-on-surface-variant hover:underline">قسيمة</button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
          <div ref={sentinelRef} className="h-4" />
        </div>
        <div className="flex shrink-0 items-center justify-between border-t border-outline-variant bg-surface-container-low px-4 py-1.5 text-xs text-on-surface-variant">
          <span className="tabular-nums">عرض {rows.length} من {totalCount}</span>
          {payrollQuery.isFetchingNextPage && <span>جاري تحميل المزيد...</span>}
          {payrollQuery.isFetchNextPageError && (
            <button type="button" onClick={() => void payrollQuery.fetchNextPage()} className="font-bold text-error hover:underline">
              إعادة المحاولة
            </button>
          )}
        </div>
      </div>

      {/* Create Payroll Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="إنشاء سجل مرتب (مسودة)">
        <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate() }} className="grid gap-sm sm:grid-cols-2" dir="rtl">
          <div className="sm:col-span-2">
            <EmployeeSearchSelect
              employees={employeesQuery.data ?? []}
              value={form.employee_id}
              onChange={(id, emp) => setForm((c) => ({ ...c, employee_id: id, rate: emp?.salary != null ? String(emp.salary) : c.rate }))}
              placeholder="ابحث باسم الموظف أو الكود أو الهاتف أو الفرع..."
              ariaLabel="الموظف"
              required
            />
          </div>
          <AppDatePicker value={form.period_start} onChange={(v) => setForm({ ...form, period_start: v })} required className={inputClass} />
          <AppDatePicker min={form.period_start || undefined} value={form.period_end} onChange={(v) => setForm({ ...form, period_end: v })} required className={inputClass} />
          <NumericInput type="number" min="0" step="0.01" placeholder="الراتب الأساسي" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} className={`${inputClass} sm:col-span-2`} dir="ltr" />
          {previewQuery.data && (
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-outline-variant bg-surface-container-low p-sm text-xs sm:col-span-2">
              <p className="col-span-2 font-bold">معاينة اللقطة ({previewQuery.data.period_start} → {previewQuery.data.period_end})</p>
              <p>الأساسي: <strong>{fmt(previewQuery.data.basic_salary)}</strong></p>
              <p>اليومية: <strong>{fmt(previewQuery.data.daily_rate)}</strong></p>
              <p className="text-success">بدل راحة غير مستخدمة ({previewQuery.data.unused_zero_leave_days}): <strong>{fmt(previewQuery.data.unused_zero_leave_payout)}</strong></p>
              <p className="text-success">بونص: <strong>{fmt(previewQuery.data.bonus_total)}</strong></p>
              <p className="text-error">خصم إجازات ({previewQuery.data.leave_deduction_days}): <strong>{fmt(previewQuery.data.leave_deduction_total)}</strong></p>
              <p className="text-error">خصومات: <strong>{fmt(previewQuery.data.deductions_total)}</strong></p>
              <p className="text-error">قسط السلفة: <strong>{fmt(previewQuery.data.loan_installment_total)}</strong></p>
              <p>تسوية جزئية: <strong>{fmt(previewQuery.data.partial_adjustment_total)}</strong></p>
              {(previewQuery.data.excluded_items ?? []).length > 0 && (
                <div className="col-span-2 rounded bg-amber-500/10 px-2 py-1 text-amber-800">
                  <strong>بنود مستبعدة:</strong>{' '}
                  {previewQuery.data.excluded_items!.map((ex) => `${ex.description} (${ex.amount}) — ${ex.reason_label}`).join(' | ')}
                </div>
              )}
              <p className="col-span-2 border-t border-outline-variant pt-1 text-sm font-black text-primary">
                الصافي: {fmt(previewQuery.data.final_total)} ج.م
              </p>
            </div>
          )}
          {createMutation.isError && <p className="text-sm text-error sm:col-span-2">{getErrorMessage(createMutation.error)}</p>}
          <div className="flex gap-sm sm:col-span-2">
            <button type="submit" disabled={createMutation.isPending} className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary">حفظ مسودة</button>
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border px-md py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Pay Confirmation Modal (Mandatory Method & Number before Paid!) */}
      <Modal open={payTarget !== null} onClose={() => setPayTarget(null)} title={`تأكيد صرف مرتب ${payTarget?.ref_no ?? ''}`}>
        <form
          dir="rtl"
          onSubmit={(e) => {
            e.preventDefault()
            if (payTarget) {
              transitionMutation.mutate({
                id: payTarget.id,
                target_status: 'paid',
                payout_method: payMethod,
                payout_number: payMethod === 'cash' ? undefined : payNumber,
              })
            }
          }}
          className="space-y-sm text-sm"
        >
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-sm text-xs">
            <p><strong>الموظف:</strong> {payTarget?.employee?.name}</p>
            <p><strong>الفترة:</strong> {payTarget?.period_start ? `${String(payTarget.period_start).slice(0, 10)} → ${String(payTarget.period_end).slice(0, 10)}` : '—'}</p>
            <p className="text-sm font-black text-primary"><strong>صافي الصرف:</strong> {fmt(payTarget?.final_total)} ج.م</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-bold">طريقة الدفع *</span>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} required className={inputClass}>
              <option value="cash">نقدي</option>
              <option value="transfer">تحويل</option>
              <option value="whatsapp">واتساب / محفظة</option>
            </select>
          </label>
          {payMethod !== 'cash' && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold">رقم التحويل / الواتساب *</span>
              <input value={payNumber} onChange={(e) => setPayNumber(e.target.value)} required className={inputClass} dir="ltr" />
            </label>
          )}
          <div className="flex gap-sm">
            <button type="submit" disabled={transitionMutation.isPending} className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary">تأكيد الصرف</button>
            <button type="button" onClick={() => setPayTarget(null)} className="rounded-lg border px-md py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Reversal Modal */}
      <Modal open={reverseTarget !== null} onClose={() => setReverseTarget(null)} title={`عكس سجل مرتب ${reverseTarget?.ref_no ?? ''}`}>
        <form
          dir="rtl"
          onSubmit={(e) => {
            e.preventDefault()
            if (reverseTarget) reverseMutation.mutate({ id: reverseTarget.id, reason: reverseReason })
          }}
          className="space-y-sm"
        >
          <p className="text-xs text-on-surface-variant">
            لن يُحذف السجل الأصلي؛ سيتم وسمه «معكوس» مع إعادة رصيد السلفة وفك استهلاك البدلات/الخصومات بتوثيق كامل.
          </p>
          <TextArea mode="arabic" placeholder="سبب العكس (إلزامي)" value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} required className={inputClass} rows={3} />
          <div className="flex gap-sm">
            <button type="submit" disabled={reverseMutation.isPending} className="rounded-lg bg-error px-md py-2 text-sm font-bold text-on-error">تأكيد العكس</button>
            <button type="button" onClick={() => setReverseTarget(null)} className="rounded-lg border px-md py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Printable Payslip Modal (window.print / Save as PDF) */}
      <Modal open={payslipTarget !== null} onClose={() => setPayslipTarget(null)} title={`قسيمة مرتب — ${payslipTarget?.ref_no ?? ''}`}>
        {payslipTarget && (
          <div dir="rtl" className="space-y-sm text-sm">
            <div className="rounded-lg border border-outline-variant p-md">
              <div className="mb-2 flex items-center justify-between border-b border-outline-variant pb-2">
                <div>
                  <p className="font-bold">{payslipTarget.employee?.name}</p>
                  <p className="text-xs text-on-surface-variant">المرجع: {payslipTarget.ref_no}</p>
                </div>
                <div className="text-left text-xs">
                  <p dir="ltr">{payslipTarget.period_start ? `${String(payslipTarget.period_start).slice(0, 10)} → ${String(payslipTarget.period_end).slice(0, 10)}` : '—'}</p>
                  <p>{lifecycleLabel(payslipTarget.lifecycle_status)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1 text-xs tabular-nums">
                <p>الراتب الأساسي: <strong>{fmt(payslipTarget.basic_salary ?? payslipTarget.gross_total)} ج.م</strong></p>
                <p>اليومية: <strong>{fmt(payslipTarget.daily_rate)} ج.م</strong></p>
                <p>بدل أيام راحة مدفوعة غير مستخدمة ({payslipTarget.unused_zero_leave_days ?? 0}): <strong>{fmt(payslipTarget.unused_zero_leave_payout)} ج.م</strong></p>
                <p>البونص: <strong>{fmt(payslipTarget.bonus_total)} ج.م</strong></p>
                <p>خصم الإجازات ({payslipTarget.leave_deduction_days ?? 0} يوم): <strong>{fmt(payslipTarget.leave_deduction_total)} ج.م</strong></p>
                <p>الخصومات: <strong>{fmt(payslipTarget.deductions_total)} ج.م</strong></p>
                <p>قسط السلفة: <strong>{fmt(payslipTarget.loan_installment_total)} ج.م</strong></p>
                <p>تسوية جزئية: <strong>{fmt(payslipTarget.partial_adjustment_total)} ج.م</strong></p>
                <p>طريقة الدفع: <strong>{payoutMethodLabel(payslipTarget.payout_method_snapshot || payslipTarget.employee?.payout_method)}</strong></p>
                <p>رقم الدفع: <strong dir="ltr">{payslipTarget.payout_number_snapshot || '—'}</strong></p>
              </div>
              <p className="mt-3 border-t border-outline-variant pt-2 text-base font-black text-primary">
                الصافي المستحق: {fmt(payslipTarget.final_total)} ج.م
              </p>
            </div>
            <div className="flex gap-sm no-print">
              <button type="button" onClick={() => window.print()} className="flex items-center gap-1 rounded-lg bg-primary px-md py-2 text-sm font-bold text-on-primary">
                <Icon name="print" size={16} /> طباعة / حفظ PDF
              </button>
              <button type="button" onClick={() => setPayslipTarget(null)} className="rounded-lg border px-md py-2 text-sm">إغلاق</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
