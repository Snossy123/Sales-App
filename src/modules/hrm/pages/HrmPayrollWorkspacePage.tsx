import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Branch, Employee, HrmPayrollGroup, HrmPayrollRecord, PaginatedResponse } from '../../../api/types'
import { AppDatePicker } from '../../../components/AppDatePicker'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { NumericInput } from '../../../components/ui/NumericInput'
import { TextArea } from '../../../components/ui/TextArea'
import { TextInput } from '../../../components/ui/TextInput'
import { userCanPerform } from '../../../lib/access'
import { getListScopeQueryKey, mergeScopedListParams } from '../../../lib/dataScope'
import { useAuthStore } from '../../../stores/authStore'
import { EmployeeSearchSelect } from '../components/EmployeeSearchSelect'
import { HrmScrollTable } from '../components/HrmScrollTable'
import {
  formatMoney,
  lifecycleStatusLabel,
  paymentStatusLabel,
  payoutMethodLabel,
  payrollGroupStatusLabel,
} from '../lib/payrollLabels'
import {
  ARABIC_MONTHS,
  formatArabicMonthYear,
  getCalendarMonthPeriod,
  getCurrentYearMonth,
  toLocalDateString,
} from '../lib/payrollPeriod'
import { formatTime12AmPm } from '../lib/shiftTime'

export type PayrollWorkspaceTab = 'calculate' | 'records' | 'run' | 'daily'

interface MonthlySummaryRow {
  employee_id: number
  employee_name: string
  employee_code: string | null
  branch_id?: number | null
  branch_name?: string | null
  job_title: string | null
  payroll_record_id?: number | null
  payroll_ref_no?: string | null
  payroll_lifecycle_status?: string | null
  payroll_payment_status?: string | null
  is_legacy_snapshot?: boolean
  has_payout_method?: boolean
  basic_salary: number
  daily_rate: number
  working_days: number
  leave_days: number
  leave_deduction_days?: number
  leave_deduction_total?: number
  approved_zero_leave_days?: number
  unused_zero_leave_days?: number
  unused_zero_leave_payout?: number
  unused_zero_leave_requires_decision?: boolean
  unused_zero_leave_note?: string | null
  absent_days: number
  incomplete_days?: number
  out_of_service_days?: number
  allowances_total?: number
  base_allowances_total?: number
  bonus_total?: number
  deductions_total?: number
  loan_installment_total?: number
  partial_adjustment_total?: number
  daily_loan_total: number
  daily_bonus_total: number
  daily_deduction_total: number
  earned_salary: number
  allowances: Array<{ description: string; calculated_amount: number }>
  bonuses?: Array<{ description: string; calculated_amount: number }>
  deductions: Array<{ description: string; calculated_amount: number }>
  loan_installments?: Array<{ description: string; calculated_amount: number }>
  partial_adjustments?: Array<{ id: number; description: string; amount: number; creator_name?: string | null }>
  excluded_items?: Array<{ id: number; type: string; description: string; amount: number; reason_label: string }>
  final_total: number
  payout_method: string | null
  payout_method_label?: string
  payout_detail: string | null
  payout_transfer_number?: string | null
  payout_whatsapp_number?: string | null
}

interface DailyLedgerRow {
  employee_id: number
  employee_name: string
  employee_code: string | null
  job_title: string | null
  payout_method: string | null
  payout_method_label?: string
  payout_detail: string | null
  attendance_id: number | null
  date: string
  status: string
  is_incomplete?: boolean
  check_in: string | null
  check_out: string | null
  daily_loan: number
  daily_bonus: number
  daily_deduction: number
  movement_allowance?: number
  movement_bonus?: number
  movement_deduction?: number
  movement_loan?: number
  movements?: Array<{ id: number; type: string; description: string; amount: number; status?: string }>
  deduction_reason: string | null
  notes: string | null
  leave_type_name?: string | null
  leave_deduction_multiplier?: number | null
}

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

interface HrmPayrollWorkspacePageProps {
  defaultTab?: PayrollWorkspaceTab
}

const inputClass =
  'h-8 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-xs focus:outline-none focus:border-primary'
const modalInputClass =
  'w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm focus:outline-none focus:border-primary'

function normalizeTab(value: string | null, fallback: PayrollWorkspaceTab): PayrollWorkspaceTab {
  if (value === 'calculate' || value === 'records' || value === 'run' || value === 'daily') return value
  if (value === 'monthly') return 'calculate'
  return fallback
}

export function HrmPayrollWorkspacePage({ defaultTab = 'calculate' }: HrmPayrollWorkspacePageProps) {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const listScopeKey = getListScopeQueryKey(user)
  const canManagePayroll = userCanPerform(user, 'hrm.payroll.manage')
  const canEditLedger = userCanPerform(user, 'hrm.reports.manage')

  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = normalizeTab(searchParams.get('tab'), defaultTab)

  const initialYm = getCurrentYearMonth()
  const [selectedYear, setSelectedYear] = useState(initialYm.year)
  const [selectedMonth, setSelectedMonth] = useState(initialYm.month)
  const [useCustomRange, setUseCustomRange] = useState(false)
  const [customStart, setCustomStart] = useState(() => getCalendarMonthPeriod(initialYm.year, initialYm.month).start)
  const [customEnd, setCustomEnd] = useState(() => getCalendarMonthPeriod(initialYm.year, initialYm.month).end)

  const period = useMemo(() => {
    if (useCustomRange && customStart && customEnd) {
      return { start: customStart, end: customEnd }
    }
    return getCalendarMonthPeriod(selectedYear, selectedMonth)
  }, [useCustomRange, customStart, customEnd, selectedYear, selectedMonth])

  const periodLabel = useCustomRange
    ? `${period.start} → ${period.end}`
    : formatArabicMonthYear(selectedYear, selectedMonth)

  // Shared Filters
  const [branchFilter, setBranchFilter] = useState('')
  const [payoutFilter, setPayoutFilter] = useState('')
  const [lifecycleFilter, setLifecycleFilter] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [exceptionsOnly, setExceptionsOnly] = useState(false)
  const [dailyDate, setDailyDate] = useState(() => toLocalDateString(new Date()))

  // Selections & Feedback
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<number[]>([])
  const [toast, setToast] = useState('')
  const [actionError, setActionError] = useState('')

  // Modals
  const [bulkCreateOpen, setBulkCreateOpen] = useState(false)
  const [bulkRunName, setBulkRunName] = useState('')
  const [bulkCreateGroup, setBulkCreateGroup] = useState(false)

  const [singleCreateOpen, setSingleCreateOpen] = useState(false)
  const [singleForm, setSingleForm] = useState({ employee_id: '' as number | '', rate: '' })

  const [adjTarget, setAdjTarget] = useState<MonthlySummaryRow | null>(null)
  const [adjAmount, setAdjAmount] = useState('')
  const [adjReason, setAdjReason] = useState('')

  const [payTarget, setPayTarget] = useState<HrmPayrollRecord | null>(null)
  const [payMethod, setPayMethod] = useState('cash')
  const [payNumber, setPayNumber] = useState('')

  const [reverseTarget, setReverseTarget] = useState<HrmPayrollRecord | null>(null)
  const [reverseReason, setReverseReason] = useState('')

  const [payslipTarget, setPayslipTarget] = useState<HrmPayrollRecord | null>(null)

  const [createRunOpen, setCreateRunOpen] = useState(false)
  const [runName, setRunName] = useState('')
  const [runRecordIds, setRunRecordIds] = useState<number[]>([])

  const [payRunTarget, setPayRunTarget] = useState<HrmPayrollGroup | null>(null)
  const [payRunConfirmed, setPayRunConfirmed] = useState(false)
  const [payRunOverrides, setPayRunOverrides] = useState<Record<number, { payout_method: string; payout_number: string }>>({})

  const [editLedgerRow, setEditLedgerRow] = useState<DailyLedgerRow | null>(null)
  const [ledgerForm, setLedgerForm] = useState({
    status: 'present',
    daily_loan: '0',
    daily_bonus: '0',
    daily_deduction: '0',
    deduction_reason: '',
    notes: '',
  })

  const recordsScrollRef = useRef<HTMLDivElement>(null)
  const recordsSentinelRef = useRef<HTMLDivElement>(null)

  const setTab = (next: PayrollWorkspaceTab) => {
    setActionError('')
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev)
      p.set('tab', next)
      return p
    }, { replace: true })
  }

  // Queries
  const branchesQuery = useQuery({
    queryKey: ['branches', 'hrm-workspace'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', { params: { per_page: 100 } })
      return data.data
    },
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'hrm-workspace', listScopeKey],
    queryFn: async () => {
      const params = mergeScopedListParams(user, { per_page: 200, 'filter[status]': 'active', include: 'branch' })
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', { params })
      return data.data
    },
    enabled: singleCreateOpen,
  })

  // Step 1: Monthly Sheet
  const monthlyQuery = useQuery({
    queryKey: ['hrm', 'reports', 'monthly-summary', period.start, period.end, branchFilter],
    queryFn: async () => {
      const { data } = await api.get<{ data: MonthlySummaryRow[] }>('/hrm/reports/monthly-summary', {
        params: {
          start_date: period.start,
          end_date: period.end,
          branch_id: branchFilter || undefined,
        },
      })
      return data.data
    },
  })

  // Step 2: Cursor-paginated Payroll Records
  const recordsQuery = useInfiniteQuery({
    queryKey: [
      'hrm',
      'payroll',
      'cursor',
      period.start,
      period.end,
      branchFilter,
      payoutFilter,
      lifecycleFilter,
      searchQ,
      useCustomRange,
    ],
    initialPageParam: null as string | null,
    enabled: activeTab === 'records' || activeTab === 'run' || createRunOpen,
    queryFn: async ({ pageParam, signal }) => {
      const params: Record<string, string | number> = {
        pagination: 'cursor',
        per_page: 25,
      }
      if (pageParam) params.cursor = pageParam
      if (branchFilter) params.branch_id = branchFilter
      if (payoutFilter) params.payout_method = payoutFilter
      if (lifecycleFilter) params.lifecycle_status = lifecycleFilter
      if (searchQ.trim()) params.q = searchQ.trim()
      if (!useCustomRange) {
        params.period_start = period.start
        params.period_end = period.end
      }
      const { data } = await api.get<PayrollCursorPage>('/hrm/payroll', { params, signal })
      return data
    },
    getNextPageParam: (last) => (last.has_more ? last.next_cursor : undefined),
  })

  const recordRows = useMemo(() => {
    const seen = new Set<number>()
    const out: HrmPayrollRecord[] = []
    for (const p of recordsQuery.data?.pages ?? []) {
      for (const r of p.data ?? []) {
        if (seen.has(r.id)) continue
        seen.add(r.id)
        out.push(r)
      }
    }
    return out
  }, [recordsQuery.data?.pages])

  useEffect(() => {
    const sentinel = recordsSentinelRef.current
    const root = recordsScrollRef.current
    if (!sentinel || !root || activeTab !== 'records') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          recordsQuery.hasNextPage &&
          !recordsQuery.isFetchingNextPage &&
          !recordsQuery.isFetchNextPageError
        ) {
          void recordsQuery.fetchNextPage()
        }
      },
      { root, rootMargin: '120px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [recordsQuery, activeTab])

  // Step 3: Payroll Runs (Groups)
  const groupsQuery = useQuery({
    queryKey: ['hrm', 'payroll-groups', branchFilter],
    enabled: activeTab === 'run',
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<HrmPayrollGroup>>('/hrm/payroll-groups', {
        params: {
          per_page: 50,
          'filter[branch_id]': branchFilter || undefined,
        },
      })
      return data.data
    },
  })

  // Tab 4: Daily Ledger (includes same-day movements!)
  const dailyQuery = useQuery({
    queryKey: ['hrm', 'reports', 'daily-ledger', dailyDate, branchFilter],
    enabled: activeTab === 'daily',
    queryFn: async () => {
      const { data } = await api.get<DailyLedgerRow[]>('/hrm/reports/daily-ledger', {
        params: { date: dailyDate, branch_id: branchFilter || undefined },
      })
      return data
    },
  })

  // Derived Monthly Sheet Filtering & Summaries
  const allSheetRows = useMemo(() => monthlyQuery.data ?? [], [monthlyQuery.data])
  const filteredSheetRows = useMemo(() => {
    const q = searchQ.trim().toLowerCase()
    return allSheetRows.filter((row) => {
      if (q) {
        const hit =
          row.employee_name.toLowerCase().includes(q) ||
          (row.employee_code ?? '').toLowerCase().includes(q) ||
          (row.branch_name ?? '').toLowerCase().includes(q)
        if (!hit) return false
      }
      if (payoutFilter) {
        const m = row.payout_method ?? 'missing'
        if (payoutFilter === 'missing' && row.has_payout_method) return false
        if (payoutFilter !== 'missing' && m !== payoutFilter) return false
      }
      if (exceptionsOnly) {
        const hasExc =
          !row.has_payout_method ||
          (row.incomplete_days ?? 0) > 0 ||
          (row.excluded_items?.length ?? 0) > 0 ||
          Boolean(row.unused_zero_leave_requires_decision)
        if (!hasExc) return false
      }
      return true
    })
  }, [allSheetRows, searchQ, payoutFilter, exceptionsOnly])

  const summarizeSheet = (list: MonthlySummaryRow[]) => {
    let basic = 0
    let baseAllow = 0
    let rest = 0
    let bonus = 0
    let ded = 0
    let loan = 0
    let adj = 0
    let net = 0
    for (const r of list) {
      const rp = Number(r.unused_zero_leave_payout ?? 0)
      basic += Number(r.basic_salary ?? 0)
      baseAllow += r.base_allowances_total ?? Math.max(0, Number(r.allowances_total ?? 0) - rp)
      rest += rp
      bonus += Number(r.bonus_total ?? 0)
      ded += Number(r.deductions_total ?? 0) + Number(r.leave_deduction_total ?? 0)
      loan += Number(r.loan_installment_total ?? 0)
      adj += Number(r.partial_adjustment_total ?? 0)
      net += Number(r.final_total ?? 0)
    }
    return {
      count: list.length,
      basic: Math.round(basic * 100) / 100,
      baseAllow: Math.round(baseAllow * 100) / 100,
      rest: Math.round(rest * 100) / 100,
      bonus: Math.round(bonus * 100) / 100,
      ded: Math.round(ded * 100) / 100,
      loan: Math.round(loan * 100) / 100,
      adj: Math.round(adj * 100) / 100,
      net: Math.round(net * 100) / 100,
    }
  }

  const sheetFilteredTotals = useMemo(() => summarizeSheet(filteredSheetRows), [filteredSheetRows])
  const sheetGlobalTotals = useMemo(() => summarizeSheet(allSheetRows), [allSheetRows])

  const exceptionsStats = useMemo(() => {
    let missingPayout = 0
    let incompleteAtt = 0
    let excludedCount = 0
    let recordsCreated = 0
    for (const r of allSheetRows) {
      if (!r.has_payout_method) missingPayout++
      if ((r.incomplete_days ?? 0) > 0) incompleteAtt++
      excludedCount += r.excluded_items?.length ?? 0
      if (r.payroll_record_id) recordsCreated++
    }
    return { missingPayout, incompleteAtt, excludedCount, recordsCreated }
  }, [allSheetRows])

  // Mutations
  const bulkGenerateMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<{ message: string; created_count: number; skipped_count: number }>(
        '/hrm/reports/generate-payroll-group',
        {
          name: bulkRunName.trim() || `رواتب ${periodLabel}`,
          start_date: period.start,
          end_date: period.end,
          branch_id: branchFilter ? Number(branchFilter) : undefined,
          employee_ids: selectedEmployeeIds.length > 0 ? selectedEmployeeIds : undefined,
          create_group: bulkCreateGroup,
        },
      )
      return data
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setBulkCreateOpen(false)
      setSelectedEmployeeIds([])
      setActionError('')
      setToast(res.message)
      setTab(bulkCreateGroup ? 'run' : 'records')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const singleCreateMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<HrmPayrollRecord>('/hrm/payroll', {
        employee_id: Number(singleForm.employee_id),
        period_start: period.start,
        period_end: period.end,
        duration: 1,
        duration_unit: 'month',
        rate: singleForm.rate ? Number(singleForm.rate) : undefined,
        payment_status: 'due',
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setSingleCreateOpen(false)
      setSingleForm({ employee_id: '', rate: '' })
      setActionError('')
      setToast('تم إنشاء مسودة سجل المرتب بنجاح')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const createAdjMutation = useMutation({
    mutationFn: async () => {
      if (!adjTarget) throw new Error('No employee')
      const { data } = await api.post('/hrm/partial-adjustments', {
        employee_id: adjTarget.employee_id,
        period_start: period.start,
        period_end: period.end,
        amount: Number(adjAmount),
        reason: adjReason,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setAdjAmount('')
      setAdjReason('')
      setToast('تم حفظ التسوية الجزئية')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const deleteAdjMutation = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/hrm/partial-adjustments/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setToast('تم حذف التسوية الجزئية')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const transitionMutation = useMutation({
    mutationFn: async (vars: {
      id: number
      target_status: 'reviewed' | 'approved' | 'paid' | 'closed'
      payout_method?: string
      payout_number?: string
    }) => {
      const { data } = await api.post<HrmPayrollRecord>(`/hrm/payroll/${vars.id}/transition`, vars)
      return data
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setPayTarget(null)
      setActionError('')
      setToast(`تم تحديث الحالة إلى «${lifecycleStatusLabel(vars.target_status)}»`)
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
      setReverseTarget(null)
      setReverseReason('')
      setActionError('')
      setToast('تم عكس سجل المرتب واستعادة رصيد السلفة بتوثيق كامل')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const createRunMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<HrmPayrollGroup>('/hrm/payroll-groups', {
        name: runName.trim() || `مسير ${periodLabel}`,
        period_start: period.start,
        period_end: period.end,
        branch_id: branchFilter ? Number(branchFilter) : undefined,
        payroll_record_ids: runRecordIds,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setCreateRunOpen(false)
      setRunName('')
      setRunRecordIds([])
      setToast('تم إنشاء مسير الصرف بنجاح')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const markRunPaidMutation = useMutation({
    mutationFn: async () => {
      if (!payRunTarget) throw new Error('No run')
      const { data } = await api.post<HrmPayrollGroup>(`/hrm/payroll-groups/${payRunTarget.id}/mark-paid`, {
        confirmed: payRunConfirmed,
        payout_overrides: payRunOverrides,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setPayRunTarget(null)
      setPayRunConfirmed(false)
      setPayRunOverrides({})
      setActionError('')
      setToast('تم تأكيد وصرف المسير بالكامل مع تحديث أرصدة السلف')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const upsertLedgerMutation = useMutation({
    mutationFn: async () => {
      if (!editLedgerRow) throw new Error('No row')
      await api.post('/hrm/reports/daily-ledger/upsert', {
        employee_id: editLedgerRow.employee_id,
        date: editLedgerRow.date,
        status: ledgerForm.status,
        daily_loan: Number(ledgerForm.daily_loan || 0),
        daily_bonus: Number(ledgerForm.daily_bonus || 0),
        daily_deduction: Number(ledgerForm.daily_deduction || 0),
        deduction_reason: ledgerForm.deduction_reason || null,
        notes: ledgerForm.notes || null,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setEditLedgerRow(null)
      setToast('تم حفظ الحركة اليومية')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  // Helpers
  const openPayDialog = (row: HrmPayrollRecord) => {
    const method = row.payout_method_snapshot || row.employee?.payout_method || ''
    const number =
      row.payout_number_snapshot ||
      (method === 'whatsapp' || method === 'wallet'
        ? (row.employee?.payout_whatsapp_number || row.employee?.payout_detail || '')
        : (row.employee?.payout_transfer_number || row.employee?.payout_detail || ''))
    setPayTarget(row)
    setPayMethod(method)
    setPayNumber(method === 'cash' ? '' : number)
  }

  const openPayRunDialog = (group: HrmPayrollGroup) => {
    const recs = group.payroll_records ?? group.payrollRecords ?? []
    const overrides: Record<number, { payout_method: string; payout_number: string }> = {}
    for (const r of recs) {
      const m = r.payout_method_snapshot || r.employee?.payout_method || ''
      const num =
        r.payout_number_snapshot ||
        (m === 'whatsapp' || m === 'wallet'
          ? (r.employee?.payout_whatsapp_number || r.employee?.payout_detail || '')
          : (r.employee?.payout_transfer_number || r.employee?.payout_detail || ''))
      if (m) overrides[r.id] = { payout_method: m, payout_number: m === 'cash' ? '' : num }
    }
    setPayRunOverrides(overrides)
    setPayRunConfirmed(false)
    setPayRunTarget(group)
  }

  const handleExportCsv = () => {
    if (filteredSheetRows.length === 0) return
    const headers = [
      'كود الموظف', 'الموظف', 'الفرع', 'طريقة الدفع', 'بيانات الدفع',
      'الأساسي', 'اليومية', 'عمل', 'إجازة فعلية', 'خصم بالمعامل', 'غياب',
      'بدلات ثابتة', 'بدل راحة غير مستخدمة', 'بونص', 'قسط السلفة',
      'خصم إجازة', 'خصومات ثابتة', 'تسوية جزئية', 'الصافي',
    ]
    const csvRows = [
      '\uFEFF' + headers.join(','),
      ...filteredSheetRows.map((r) => {
        const rest = Number(r.unused_zero_leave_payout ?? 0)
        const base = r.base_allowances_total ?? Math.max(0, Number(r.allowances_total ?? 0) - rest)
        return [
          `"${r.employee_code ?? ''}"`,
          `"${r.employee_name}"`,
          `"${r.branch_name ?? ''}"`,
          `"${r.payout_method_label ?? payoutMethodLabel(r.payout_method)}"`,
          `"${r.payout_detail ?? ''}"`,
          r.basic_salary, r.daily_rate, r.working_days, r.leave_days, r.leave_deduction_days ?? 0, r.absent_days,
          base, rest, r.bonus_total ?? 0, r.loan_installment_total ?? 0,
          r.leave_deduction_total ?? 0, r.deductions_total ?? 0, r.partial_adjustment_total ?? 0, r.final_total,
        ].join(',')
      }),
    ]
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `رواتب_${period.start}_${period.end}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const toggleSelectEmployee = (id: number) => {
    setSelectedEmployeeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const toggleSelectAllSheet = () => {
    const visibleIds = filteredSheetRows.map((r) => r.employee_id)
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedEmployeeIds.includes(id))
    setSelectedEmployeeIds(allSelected ? [] : visibleIds)
  }

  const years = [initialYm.year - 1, initialYm.year, initialYm.year + 1]
  const recordsFirstPage = recordsQuery.data?.pages[0]

  const payRunRecords = payRunTarget ? (payRunTarget.payroll_records ?? payRunTarget.payrollRecords ?? []) : []
  const payRunMissingAny = payRunRecords.some((r) => {
    if (['paid', 'closed', 'reversed'].includes(String(r.lifecycle_status ?? ''))) return false
    const ov = payRunOverrides[r.id]
    if (!ov?.payout_method) return true
    if (ov.payout_method !== 'cash' && !ov.payout_number.trim()) return true
    return false
  })

  return (
    <div className="flex h-[calc(100vh-88px)] flex-col gap-2.5 overflow-hidden" dir="rtl">
      {/* Header + Calendar Month Picker */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 no-print">
        <PageHeader
          title="رواتب الشهر"
          subtitle={`الشهر التقويمي: ${periodLabel} (${period.start} → ${period.end})`}
        />
        <div data-tour="payroll-period" className="flex flex-wrap items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5">
          {!useCustomRange ? (
            <>
              <select
                aria-label="الشهر"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className={inputClass}
              >
                {ARABIC_MONTHS.map((name, idx) => (
                  <option key={name} value={idx + 1}>{name}</option>
                ))}
              </select>
              <select
                aria-label="السنة"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className={inputClass}
              >
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </>
          ) : (
            <div className="flex items-center gap-1">
              <AppDatePicker value={customStart} onChange={setCustomStart} className={`${inputClass} w-28`} />
              <span className="text-xs text-on-surface-variant">←</span>
              <AppDatePicker value={customEnd} min={customStart || undefined} onChange={setCustomEnd} className={`${inputClass} w-28`} />
            </div>
          )}
          <button
            type="button"
            onClick={() => setUseCustomRange((v) => !v)}
            className="h-8 rounded-lg border border-outline-variant px-2 text-[11px] font-medium text-on-surface-variant hover:bg-surface-container-low"
          >
            {useCustomRange ? 'العودة للشهر' : 'نطاق مخصص'}
          </button>
        </div>
      </div>

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}
      {actionError && (
        <div className="flex shrink-0 items-center justify-between rounded-lg border border-error/30 bg-error/5 px-3 py-1.5 text-xs text-error">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="font-bold">✕</button>
        </div>
      )}

      {/* 3-Step Visual Progress Tabs + Daily Ledger */}
      <div data-tour="payroll-tabs" className="flex shrink-0 flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'calculate' as const, step: '1', label: 'حساب الشهر', hint: `${allSheetRows.length} موظف` },
            { id: 'records' as const, step: '2', label: 'سجلات الموظفين', hint: `${exceptionsStats.recordsCreated} مسجّل` },
            { id: 'run' as const, step: '3', label: 'مسير الصرف', hint: 'اعتماد وتأكيد وصرف' },
            { id: 'daily' as const, step: '•', label: 'دفتر اليومية', hint: 'حضور وحركات اليوم' },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-right transition ${
                activeTab === t.id
                  ? 'border-primary bg-primary text-on-primary shadow-sm'
                  : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black ${
                activeTab === t.id ? 'bg-on-primary text-primary' : 'bg-surface-container text-on-surface-variant'
              }`}>
                {t.step}
              </span>
              <span className="leading-tight">
                <span className="block text-xs font-bold">{t.label}</span>
                <span className={`block text-[10px] ${activeTab === t.id ? 'text-on-primary/80' : 'text-on-surface-variant'}`}>
                  {t.hint}
                </span>
              </span>
            </button>
          ))}
        </div>

        {/* Exceptions Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {exceptionsStats.missingPayout > 0 && (
            <button
              type="button"
              onClick={() => { setTab('calculate'); setExceptionsOnly(true); setPayoutFilter('missing') }}
              className="rounded-full bg-error/10 px-2.5 py-0.5 font-bold text-error hover:bg-error/20"
            >
              دفع غير محدد: {exceptionsStats.missingPayout}
            </button>
          )}
          {exceptionsStats.incompleteAtt > 0 && (
            <button
              type="button"
              onClick={() => { setTab('calculate'); setExceptionsOnly(true) }}
              className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-800 hover:bg-amber-500/25"
            >
              حضور ناقص: {exceptionsStats.incompleteAtt}
            </button>
          )}
          {exceptionsStats.excludedCount > 0 && (
            <button
              type="button"
              onClick={() => { setTab('calculate'); setExceptionsOnly(true) }}
              className="rounded-full bg-surface-container-high px-2.5 py-0.5 font-bold text-on-surface-variant"
            >
              حركات مستبعدة: {exceptionsStats.excludedCount}
            </button>
          )}
        </div>
      </div>

      {/* Filter-Aware Summary Strip (Filtered vs Global!) */}
      {(activeTab === 'calculate' || activeTab === 'records') && (
        <div data-tour="payroll-content" className="grid shrink-0 grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7 no-print">
          {activeTab === 'calculate' ? (
            <>
              <div className="rounded-lg border border-primary/40 bg-primary/5 px-2.5 py-1.5">
                <div className="text-[10px] font-bold text-primary">صافي المفلتر ({sheetFilteredTotals.count})</div>
                <div className="text-sm font-black tabular-nums text-primary">{formatMoney(sheetFilteredTotals.net)} ج.م</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">الإجمالي العام ({sheetGlobalTotals.count})</div>
                <div className="text-sm font-bold tabular-nums">{formatMoney(sheetGlobalTotals.net)} ج.م</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">الأساسي</div>
                <div className="text-xs font-bold tabular-nums">{formatMoney(sheetFilteredTotals.basic)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">بدلات + راحة غير مستخدمة</div>
                <div className="text-xs font-bold tabular-nums text-success">{formatMoney(sheetFilteredTotals.baseAllow + sheetFilteredTotals.rest)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">البونص</div>
                <div className="text-xs font-bold tabular-nums text-success">{formatMoney(sheetFilteredTotals.bonus)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">الخصومات + الإجازات</div>
                <div className="text-xs font-bold tabular-nums text-error">{formatMoney(sheetFilteredTotals.ded)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">قسط السلف</div>
                <div className="text-xs font-bold tabular-nums text-error">{formatMoney(sheetFilteredTotals.loan)}</div>
              </div>
            </>
          ) : recordsFirstPage?.filtered_summary ? (
            <>
              <div className="rounded-lg border border-primary/40 bg-primary/5 px-2.5 py-1.5">
                <div className="text-[10px] font-bold text-primary">صافي المفلتر ({recordsFirstPage.filtered_summary.count})</div>
                <div className="text-sm font-black tabular-nums text-primary">{formatMoney(recordsFirstPage.filtered_summary.final_total)} ج.م</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">الإجمالي العام ({recordsFirstPage.global_summary.count})</div>
                <div className="text-sm font-bold tabular-nums">{formatMoney(recordsFirstPage.global_summary.final_total)} ج.م</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">الأساسي</div>
                <div className="text-xs font-bold tabular-nums">{formatMoney(recordsFirstPage.filtered_summary.basic_salary)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">بدلات + راحة</div>
                <div className="text-xs font-bold tabular-nums text-success">{formatMoney(recordsFirstPage.filtered_summary.base_allowances_total + recordsFirstPage.filtered_summary.unused_zero_leave_payout)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">البونص</div>
                <div className="text-xs font-bold tabular-nums text-success">{formatMoney(recordsFirstPage.filtered_summary.bonus_total)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">الخصومات + الإجازات</div>
                <div className="text-xs font-bold tabular-nums text-error">{formatMoney(recordsFirstPage.filtered_summary.deductions_total)}</div>
              </div>
              <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5">
                <div className="text-[10px] text-on-surface-variant">قسط السلف</div>
                <div className="text-xs font-bold tabular-nums text-error">{formatMoney(recordsFirstPage.filtered_summary.loan_installment_total)}</div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Fixed Compact Filter Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest p-2 no-print">
        <input
          type="text"
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
          placeholder="بحث باسم / كود الموظف أو المرجع..."
          className={`${inputClass} min-w-[160px] flex-1`}
        />
        <select aria-label="الفرع" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className={inputClass}>
          <option value="">كل الفروع</option>
          {(branchesQuery.data ?? []).map((b) => <option key={b.id} value={String(b.id)}>{b.name_ar ?? b.name}</option>)}
        </select>

        {(activeTab === 'calculate' || activeTab === 'records') && (
          <select aria-label="طريقة الدفع" value={payoutFilter} onChange={(e) => setPayoutFilter(e.target.value)} className={inputClass}>
            <option value="">كل طرق الدفع</option>
            <option value="cash">نقدي</option>
            <option value="transfer">تحويل</option>
            <option value="whatsapp">واتساب / محفظة</option>
            {activeTab === 'calculate' && <option value="missing">غير محدد</option>}
          </select>
        )}

        {activeTab === 'records' && (
          <select aria-label="الحالة" value={lifecycleFilter} onChange={(e) => setLifecycleFilter(e.target.value)} className={inputClass}>
            <option value="">كل الحالات</option>
            <option value="draft">مسودة</option>
            <option value="reviewed">تمت المراجعة</option>
            <option value="approved">معتمد</option>
            <option value="paid">تم الصرف</option>
            <option value="closed">مغلق ومقفل</option>
            <option value="reversed">معكوس</option>
          </select>
        )}

        {activeTab === 'calculate' && (
          <label className="flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-outline-variant px-2 text-xs">
            <input type="checkbox" checked={exceptionsOnly} onChange={(e) => setExceptionsOnly(e.target.checked)} />
            الاستثناءات فقط
          </label>
        )}

        {activeTab === 'daily' && (
          <AppDatePicker value={dailyDate} onChange={setDailyDate} className={`${inputClass} w-32`} />
        )}

        {/* Contextual Action Buttons */}
        <div className="mr-auto flex flex-wrap items-center gap-1.5">
          {activeTab === 'calculate' && (
            <>
              <button type="button" onClick={handleExportCsv} className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant px-2.5 text-xs font-medium hover:bg-surface-container-low">
                <Icon name="download" size={14} /> CSV
              </button>
              <button type="button" onClick={() => window.print()} className="flex h-8 items-center gap-1 rounded-lg border border-outline-variant px-2.5 text-xs font-medium hover:bg-surface-container-low">
                <Icon name="print" size={14} /> طباعة
              </button>
              {canManagePayroll && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkRunName(`رواتب ${periodLabel}`)
                    setBulkCreateGroup(false)
                    setBulkCreateOpen(true)
                  }}
                  className="flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-bold text-on-primary"
                >
                  <Icon name="save" size={14} />
                  {selectedEmployeeIds.length > 0 ? `إنشاء لقطات (${selectedEmployeeIds.length})` : 'إنشاء لقطات الشهر'}
                </button>
              )}
            </>
          )}
          {activeTab === 'records' && canManagePayroll && (
            <button
              type="button"
              onClick={() => { setSingleForm({ employee_id: '', rate: '' }); setSingleCreateOpen(true) }}
              className="flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-bold text-on-primary"
            >
              <Icon name="add" size={14} /> إنشاء سجل فردي
            </button>
          )}
          {activeTab === 'run' && canManagePayroll && (
            <button
              type="button"
              onClick={() => { setRunName(`مسير ${periodLabel}`); setRunRecordIds([]); setCreateRunOpen(true) }}
              className="flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-bold text-on-primary"
            >
              <Icon name="add" size={14} /> مسير صرف جديد
            </button>
          )}
        </div>
      </div>

      {/* ============ TAB 1: حساب الشهر (Grouped RTL Columns) ============ */}
      {activeTab === 'calculate' && (
        <HrmScrollTable
          minWidthClass="min-w-[1460px]"
          footer={(
            <>
              <span className="tabular-nums">عرض {filteredSheetRows.length} من {allSheetRows.length} موظف</span>
              <span>المصدر الموحّد: الأساسي ÷ 30 لليومية — {period.start} → {period.end}</span>
            </>
          )}
        >
          <table className="w-full table-fixed border-collapse text-right text-xs">
            <colgroup>
              <col className="w-[40px]" />
              <col className="w-[170px]" />
              <col className="w-[125px]" />
              <col className="w-[115px]" />
              <col className="w-[130px]" />
              <col className="w-[135px]" />
              <col className="w-[95px]" />
              <col className="w-[90px]" />
              <col className="w-[115px]" />
              <col className="w-[100px]" />
              <col className="w-[105px]" />
              <col className="w-[120px]" />
            </colgroup>
            <thead className="sticky top-0 z-20 border-b border-outline-variant bg-surface-container-low text-[11px] font-bold text-on-surface-variant shadow-sm">
              <tr>
                <th className="px-2 py-2.5 text-center">
                  <input
                    type="checkbox"
                    aria-label="تحديد الكل"
                    checked={filteredSheetRows.length > 0 && filteredSheetRows.every((r) => selectedEmployeeIds.includes(r.employee_id))}
                    onChange={toggleSelectAllSheet}
                  />
                </th>
                <th className="sticky right-0 z-30 border-l border-outline-variant/60 bg-surface-container-low px-3 py-2.5">الموظف</th>
                <th className="px-2.5 py-2.5">الدفع</th>
                <th className="px-2.5 py-2.5">الأساسي وقيمة اليوم</th>
                <th className="px-2.5 py-2.5">العمل والإجازة</th>
                <th className="px-2.5 py-2.5">بدل الراحة</th>
                <th className="px-2.5 py-2.5">البونص</th>
                <th className="px-2.5 py-2.5">السلفة</th>
                <th className="px-2.5 py-2.5">الخصومات</th>
                <th className="px-2.5 py-2.5">التسوية الجزئية</th>
                <th className="sticky left-[120px] z-30 border-r border-outline-variant/60 bg-surface-container-low px-2.5 py-2.5">الصافي</th>
                <th className="sticky left-0 z-30 border-r border-outline-variant/60 bg-surface-container-low px-2.5 py-2.5">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {monthlyQuery.isLoading ? (
                <tr><td colSpan={12} className="py-10 text-center text-on-surface-variant">جاري حساب رواتب الشهر...</td></tr>
              ) : filteredSheetRows.length === 0 ? (
                <tr><td colSpan={12} className="py-10 text-center text-on-surface-variant">لا توجد نتائج مطابقة للفلاتر الحالية</td></tr>
              ) : (
                filteredSheetRows.map((row, idx) => {
                  const zebraBg = idx % 2 === 1 ? 'bg-surface-container-low/30' : 'bg-surface-container-lowest'
                  const restPayout = Number(row.unused_zero_leave_payout ?? 0)
                  const baseAllow = row.base_allowances_total ?? Math.max(0, Number(row.allowances_total ?? 0) - restPayout)
                  const fixedDed = Number(row.deductions_total ?? 0)
                  const leaveDed = Number(row.leave_deduction_total ?? 0)
                  const adjVal = Number(row.partial_adjustment_total ?? 0)
                  return (
                    <tr key={row.employee_id} className={`${zebraBg} hover:bg-primary/5 transition-colors`}>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          aria-label={`تحديد ${row.employee_name}`}
                          checked={selectedEmployeeIds.includes(row.employee_id)}
                          onChange={() => toggleSelectEmployee(row.employee_id)}
                        />
                      </td>
                      <td className={`sticky right-0 z-10 border-l border-outline-variant/60 px-3 py-2 ${zebraBg}`}>
                        <div className="truncate font-bold">{row.employee_name}</div>
                        <div className="flex items-center gap-1 text-[10px] text-on-surface-variant">
                          <span dir="ltr" className="font-mono">{row.employee_code ?? '—'}</span>
                          {row.branch_name && <span>· {row.branch_name}</span>}
                        </div>
                        {row.payroll_ref_no && (
                          <span className="mt-0.5 inline-block rounded bg-secondary/10 px-1.5 py-0.5 text-[10px] font-bold text-secondary">
                            {row.payroll_ref_no} ({lifecycleStatusLabel(row.payroll_lifecycle_status)})
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2">
                        <span className={`block text-[11px] font-bold ${row.has_payout_method ? 'text-on-surface' : 'text-error'}`}>
                          {row.payout_method_label ?? payoutMethodLabel(row.payout_method)}
                        </span>
                        {row.payout_detail && (
                          <span dir="ltr" className="block truncate font-mono text-[10px] text-on-surface-variant">{row.payout_detail}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums">
                        <div className="font-bold">{formatMoney(row.basic_salary)}</div>
                        <div className="text-[10px] text-on-surface-variant">يومي: {formatMoney(row.daily_rate)}</div>
                        {baseAllow > 0 && <div className="text-[10px] text-success">بدلات: +{formatMoney(baseAllow)}</div>}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-[11px] tabular-nums">
                        <span className="text-success">عمل {row.working_days}</span>
                        {' · '}
                        <span className="text-primary">إجازة {row.leave_days}</span>
                        <div className="text-[10px]">
                          <span className="text-error">غياب {row.absent_days}</span>
                          {(row.incomplete_days ?? 0) > 0 && <span className="mr-1 font-bold text-amber-700">· ناقص {row.incomplete_days}</span>}
                        </div>
                      </td>
                      <td className="px-2.5 py-2 tabular-nums">
                        {restPayout > 0 ? (
                          <div>
                            <div className="font-bold text-success">+{formatMoney(restPayout)}</div>
                            <div className="text-[10px] text-on-surface-variant">متبقي {row.unused_zero_leave_days ?? 0}/4 يوم</div>
                          </div>
                        ) : row.unused_zero_leave_requires_decision ? (
                          <span className="text-[10px] font-bold text-amber-700" title={row.unused_zero_leave_note ?? ''}>فترة جزئية — قرار مطلوب</span>
                        ) : (
                          <span className="text-outline">0</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums">
                        <div className={Number(row.bonus_total ?? 0) > 0 ? 'font-bold text-success' : 'text-outline'}>
                          {Number(row.bonus_total ?? 0) > 0 ? `+${formatMoney(row.bonus_total)}` : '—'}
                        </div>
                        {(row.excluded_items?.length ?? 0) > 0 && (
                          <span className="block truncate text-[10px] text-amber-700" title={row.excluded_items!.map((e) => `${e.description} (${e.amount}): ${e.reason_label}`).join(' | ')}>
                            مستبعد: {row.excluded_items!.length}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums">
                        {Number(row.loan_installment_total ?? 0) > 0 ? (
                          <span className="font-bold text-error">-{formatMoney(row.loan_installment_total)}</span>
                        ) : <span className="text-outline">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums text-[11px]">
                        {fixedDed > 0 || leaveDed > 0 ? (
                          <div className="font-bold text-error">
                            {fixedDed > 0 && <div>ثابت: -{formatMoney(fixedDed)}</div>}
                            {leaveDed > 0 && <div>إجازة ({row.leave_deduction_days}): -{formatMoney(leaveDed)}</div>}
                          </div>
                        ) : <span className="text-outline">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 tabular-nums">
                        {adjVal !== 0 ? (
                          <span className={`font-bold ${adjVal > 0 ? 'text-success' : 'text-error'}`}>
                            {adjVal > 0 ? `+${formatMoney(adjVal)}` : formatMoney(adjVal)}
                          </span>
                        ) : <span className="text-outline">—</span>}
                      </td>
                      <td className={`sticky left-[120px] z-10 border-r border-outline-variant/60 whitespace-nowrap px-2.5 py-2 text-sm font-black tabular-nums text-primary ${zebraBg}`}>
                        {formatMoney(row.final_total)}
                      </td>
                      <td className={`sticky left-0 z-10 border-r border-outline-variant/60 px-2.5 py-2 ${zebraBg}`}>
                        <div className="flex flex-col items-start gap-0.5 text-[11px]">
                          <button type="button" onClick={() => setAdjTarget(row)} className="font-medium text-primary hover:underline">
                            تسوية جزئية
                          </button>
                          {row.payroll_record_id ? (
                            <button type="button" onClick={() => setTab('records')} className="text-secondary hover:underline">
                              عرض السجل
                            </button>
                          ) : canManagePayroll ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedEmployeeIds([row.employee_id])
                                setBulkRunName(`رواتب ${periodLabel}`)
                                setBulkCreateGroup(false)
                                setBulkCreateOpen(true)
                              }}
                              className="text-on-surface-variant hover:underline"
                            >
                              إنشاء لقطة
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </HrmScrollTable>
      )}

      {/* ============ TAB 2: سجلات الموظفين (Snapshots & Lifecycle) ============ */}
      {activeTab === 'records' && (
        <HrmScrollTable
          scrollRef={recordsScrollRef}
          minWidthClass="min-w-[1160px]"
          footer={(
            <>
              <span className="tabular-nums">عرض {recordRows.length} من {recordsFirstPage?.total ?? 0} سجل</span>
              <div className="flex items-center gap-2">
                {recordsQuery.isFetchingNextPage && <span>جاري تحميل المزيد...</span>}
                {recordsQuery.isFetchNextPageError && (
                  <button type="button" onClick={() => void recordsQuery.fetchNextPage()} className="font-bold text-error hover:underline">
                    إعادة المحاولة
                  </button>
                )}
              </div>
            </>
          )}
        >
          <table className="w-full table-fixed border-collapse text-right text-xs">
            <colgroup>
              <col className="w-[110px]" />
              <col className="w-[165px]" />
              <col className="w-[155px]" />
              <col className="w-[95px]" />
              <col className="w-[155px]" />
              <col className="w-[140px]" />
              <col className="w-[100px]" />
              <col className="w-[105px]" />
              <col className="w-[135px]" />
            </colgroup>
            <thead className="sticky top-0 z-20 border-b border-outline-variant bg-surface-container-low text-[11px] font-bold text-on-surface-variant shadow-sm">
              <tr>
                <th className="px-3 py-2.5">المرجع</th>
                <th className="sticky right-0 z-30 border-l border-outline-variant/60 bg-surface-container-low px-3 py-2.5">الموظف</th>
                <th className="px-3 py-2.5">الفترة</th>
                <th className="px-3 py-2.5">الأساسي</th>
                <th className="px-3 py-2.5">بدلات / راحة / بونص</th>
                <th className="px-3 py-2.5">إجازة / خصم / سلفة</th>
                <th className="px-3 py-2.5">الحالة</th>
                <th className="sticky left-[135px] z-30 border-r border-outline-variant/60 bg-surface-container-low px-3 py-2.5">الصافي</th>
                <th className="sticky left-0 z-30 border-r border-outline-variant/60 bg-surface-container-low px-3 py-2.5">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {recordsQuery.isLoading ? (
                <tr><td colSpan={9} className="py-10 text-center text-on-surface-variant">جاري التحميل...</td></tr>
              ) : recordRows.length === 0 ? (
                <tr><td colSpan={9} className="py-10 text-center text-on-surface-variant">لا توجد سجلات رواتب لهذه الفترة — ابدأ من خطوة «حساب الشهر»</td></tr>
              ) : (
                recordRows.map((row, idx) => {
                  const stage = row.lifecycle_status || (row.payment_status === 'paid' ? 'paid' : 'draft')
                  const zebraBg = idx % 2 === 1 ? 'bg-surface-container-low/30' : 'bg-surface-container-lowest'
                  return (
                    <tr key={row.id} className={`${zebraBg} hover:bg-primary/5 transition-colors`}>
                      <td className="px-3 py-2 font-mono font-bold">
                        {row.ref_no || `#${row.id}`}
                        {row.is_legacy_snapshot && (
                          <span className="mt-0.5 block rounded bg-amber-500/15 px-1 py-0.5 font-sans text-[10px] text-amber-800">
                            قديم بلا لقطة
                          </span>
                        )}
                      </td>
                      <td className={`sticky right-0 z-10 border-l border-outline-variant/60 px-3 py-2 ${zebraBg}`}>
                        <div className="truncate font-bold">{row.employee?.name ?? '—'}</div>
                        <div className="text-[10px] text-on-surface-variant">{payoutMethodLabel(row.payout_method_snapshot || row.employee?.payout_method)}</div>
                      </td>
                      <td dir="ltr" className="whitespace-nowrap px-3 py-2 font-mono tabular-nums text-[11px]">
                        {row.period_start && row.period_end
                          ? `${String(row.period_start).slice(0, 10)} → ${String(row.period_end).slice(0, 10)}`
                          : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums">{formatMoney(row.basic_salary ?? row.gross_total)}</td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums text-[11px]">
                        <div>بدلات: {formatMoney(Math.max(0, Number(row.allowances_total ?? 0) - Number(row.unused_zero_leave_payout ?? 0)))}</div>
                        {Number(row.unused_zero_leave_payout ?? 0) > 0 && (
                          <div className="text-success">راحة ({row.unused_zero_leave_days ?? 0}): +{formatMoney(row.unused_zero_leave_payout)}</div>
                        )}
                        <div className="text-success">بونص: +{formatMoney(row.bonus_total)}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums text-[11px] text-error">
                        <div>إجازة: -{formatMoney(row.leave_deduction_total)}</div>
                        <div>خصم: -{formatMoney(row.deductions_total)}</div>
                        <div>سلفة: -{formatMoney(row.loan_installment_total)}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <StatusBadge
                          status={stage === 'paid' || stage === 'closed' ? 'paid' : stage === 'reversed' ? 'rejected' : 'pending'}
                          label={lifecycleStatusLabel(stage)}
                        />
                      </td>
                      <td className={`sticky left-[135px] z-10 border-r border-outline-variant/60 whitespace-nowrap px-3 py-2 text-sm font-black tabular-nums text-primary ${zebraBg}`}>
                        {formatMoney(row.final_total)}
                      </td>
                      <td className={`sticky left-0 z-10 border-r border-outline-variant/60 px-3 py-2 ${zebraBg}`}>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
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
          <div ref={recordsSentinelRef} className="h-4" />
        </HrmScrollTable>
      )}

      {/* ============ TAB 3: مسير الصرف (Payroll Runs) ============ */}
      {activeTab === 'run' && (
        <HrmScrollTable
          minWidthClass="min-w-[820px]"
          footer={<span>مسيرات الصرف ({groupsQuery.data?.length ?? 0})</span>}
        >
          <table className="w-full table-fixed border-collapse text-right text-xs">
            <thead className="sticky top-0 z-20 border-b border-outline-variant bg-surface-container-low text-[11px] font-bold text-on-surface-variant">
              <tr>
                <th className="px-3 py-2.5">اسم المسير</th>
                <th className="px-3 py-2.5">الفترة</th>
                <th className="px-3 py-2.5">عدد السجلات</th>
                <th className="px-3 py-2.5">الإجمالي</th>
                <th className="px-3 py-2.5">الحالة</th>
                <th className="px-3 py-2.5">الدفع</th>
                <th className="px-3 py-2.5">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {groupsQuery.isLoading ? (
                <tr><td colSpan={7} className="py-10 text-center text-on-surface-variant">جاري التحميل...</td></tr>
              ) : (groupsQuery.data ?? []).length === 0 ? (
                <tr><td colSpan={7} className="py-10 text-center text-on-surface-variant">لا توجد مسيرات صرف حالياً</td></tr>
              ) : (
                (groupsQuery.data ?? []).map((g, idx) => {
                  const recCount = g.payroll_records_count ?? g.payroll_records?.length ?? g.payrollRecords?.length ?? 0
                  const zebraBg = idx % 2 === 1 ? 'bg-surface-container-low/30' : 'bg-surface-container-lowest'
                  return (
                    <tr key={g.id} className={`${zebraBg} hover:bg-primary/5`}>
                      <td className="px-3 py-2.5 font-bold">{g.name}</td>
                      <td dir="ltr" className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] tabular-nums">
                        {g.period_start && g.period_end ? `${String(g.period_start).slice(0, 10)} → ${String(g.period_end).slice(0, 10)}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 font-bold tabular-nums">{recCount}</td>
                      <td className="px-3 py-2.5 font-black tabular-nums text-primary">{formatMoney(g.gross_total)} ج.م</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge
                          status={g.status === 'finalized' ? 'paid' : 'pending'}
                          label={payrollGroupStatusLabel(g.status)}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge
                          status={g.payment_status === 'paid' ? 'paid' : 'pending'}
                          label={paymentStatusLabel(g.payment_status)}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        {g.payment_status !== 'paid' && canManagePayroll ? (
                          <button
                            type="button"
                            onClick={() => openPayRunDialog(g)}
                            className="rounded-lg bg-secondary px-2.5 py-1 text-[11px] font-bold text-on-secondary"
                          >
                            مراجعة وصرف
                          </button>
                        ) : (
                          <span className="text-[11px] text-secondary font-bold">تم الصرف</span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </HrmScrollTable>
      )}

      {/* ============ TAB 4: دفتر اليومية (Attendance + Same-Day Movements) ============ */}
      {activeTab === 'daily' && (
        <HrmScrollTable
          minWidthClass="min-w-[980px]"
          footer={<span>تاريخ اليومية: {dailyDate}</span>}
        >
          <table className="w-full table-fixed border-collapse text-right text-xs">
            <thead className="sticky top-0 z-20 border-b border-outline-variant bg-surface-container-low text-[11px] font-bold text-on-surface-variant">
              <tr>
                <th className="sticky right-0 z-30 border-l border-outline-variant/60 bg-surface-container-low px-3 py-2.5">الموظف</th>
                <th className="px-3 py-2.5">الحالة</th>
                <th className="px-3 py-2.5">حضور / انصراف</th>
                <th className="px-3 py-2.5">سلفة اليوم</th>
                <th className="px-3 py-2.5">بونص اليوم</th>
                <th className="px-3 py-2.5">بدل اليوم</th>
                <th className="px-3 py-2.5">خصم اليوم والسبب</th>
                <th className="px-3 py-2.5">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60">
              {dailyQuery.isLoading ? (
                <tr><td colSpan={8} className="py-10 text-center text-on-surface-variant">جاري التحميل...</td></tr>
              ) : (dailyQuery.data ?? []).map((row, idx) => {
                const zebraBg = idx % 2 === 1 ? 'bg-surface-container-low/30' : 'bg-surface-container-lowest'
                return (
                  <tr key={row.employee_id} className={`${zebraBg} hover:bg-primary/5`}>
                    <td className={`sticky right-0 z-10 border-l border-outline-variant/60 px-3 py-2 ${zebraBg}`}>
                      <div className="truncate font-bold">{row.employee_name}</div>
                      <div dir="ltr" className="font-mono text-[10px] text-on-surface-variant">{row.employee_code ?? '—'}</div>
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        status={row.status === 'present' ? 'paid' : row.status === 'absent' ? 'overdue' : 'pending'}
                        label={
                          row.status === 'present' ? 'حاضر'
                            : row.status === 'absent' ? 'غائب'
                            : row.status === 'late' ? 'متأخر'
                            : row.status === 'incomplete' ? 'سجل ناقص'
                            : row.status === 'on_leave' || row.status === 'leave' ? (row.leave_type_name ? `إجازة (${row.leave_type_name})` : 'إجازة')
                            : row.status === 'out_of_service' ? 'خارج الخدمة'
                            : row.status
                        }
                      />
                    </td>
                    <td dir="ltr" className="px-3 py-2 font-mono text-[11px]">
                      <div>IN: {formatTime12AmPm(row.check_in)}</div>
                      <div>OUT: {formatTime12AmPm(row.check_out)}</div>
                    </td>
                    <td className="px-3 py-2 tabular-nums text-error">{Number(row.daily_loan) > 0 ? formatMoney(row.daily_loan) : '—'}</td>
                    <td className="px-3 py-2 tabular-nums text-success">{Number(row.daily_bonus) > 0 ? formatMoney(row.daily_bonus) : '—'}</td>
                    <td className="px-3 py-2 tabular-nums text-success">{Number(row.movement_allowance ?? 0) > 0 ? formatMoney(row.movement_allowance) : '—'}</td>
                    <td className="px-3 py-2 tabular-nums">
                      <div className={Number(row.daily_deduction) > 0 ? 'font-bold text-error' : 'text-outline'}>
                        {Number(row.daily_deduction) > 0 ? formatMoney(row.daily_deduction) : '—'}
                      </div>
                      {row.deduction_reason && <div className="truncate text-[10px] text-on-surface-variant">{row.deduction_reason}</div>}
                    </td>
                    <td className="px-3 py-2">
                      {canEditLedger && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditLedgerRow(row)
                            setLedgerForm({
                              status: row.status,
                              daily_loan: String(row.daily_loan || 0),
                              daily_bonus: String(row.daily_bonus || 0),
                              daily_deduction: String(row.daily_deduction || 0),
                              deduction_reason: row.deduction_reason ?? '',
                              notes: row.notes ?? '',
                            })
                          }}
                          className="font-bold text-primary hover:underline"
                        >
                          تعديل
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </HrmScrollTable>
      )}

      {/* ============ MODALS ============ */}

      {/* Bulk Snapshot Creation Modal */}
      <Modal open={bulkCreateOpen} onClose={() => setBulkCreateOpen(false)} title="إنشاء لقطات رواتب الشهر">
        <form onSubmit={(e) => { e.preventDefault(); bulkGenerateMutation.mutate() }} className="space-y-3 text-sm" dir="rtl">
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
            <p><strong>الفترة:</strong> {periodLabel} ({period.start} → {period.end})</p>
            <p><strong>المشمولون:</strong> {selectedEmployeeIds.length > 0 ? `${selectedEmployeeIds.length} موظف محدد` : `كل الموظفين النشطين (${allSheetRows.length})`}</p>
            <p className="mt-1 text-on-surface-variant">سيتم تخطي أي موظف لديه سجل غير معكوس لنفس الفترة لمنع التكرار.</p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={bulkCreateGroup} onChange={(e) => setBulkCreateGroup(e.target.checked)} />
            تجميع السجلات مباشرة في «مسير صرف» جديد
          </label>
          {bulkCreateGroup && (
            <TextInput mode="arabic" placeholder="اسم المسير" value={bulkRunName} onChange={(e) => setBulkRunName(e.target.value)} required className={modalInputClass} />
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={bulkGenerateMutation.isPending} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary">
              {bulkGenerateMutation.isPending ? 'جاري الإنشاء...' : 'تأكيد الإنشاء'}
            </button>
            <button type="button" onClick={() => setBulkCreateOpen(false)} className="rounded-lg border px-4 py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Single Payroll Record Modal (Auto-fills Basic Salary!) */}
      <Modal open={singleCreateOpen} onClose={() => setSingleCreateOpen(false)} title={`إنشاء سجل راتب فردي — ${periodLabel}`}>
        <form onSubmit={(e) => { e.preventDefault(); singleCreateMutation.mutate() }} className="space-y-3 text-sm" dir="rtl">
          <EmployeeSearchSelect
            employees={employeesQuery.data ?? []}
            value={singleForm.employee_id}
            onChange={(id, emp) => setSingleForm({ employee_id: id, rate: emp?.salary != null ? String(emp.salary) : '' })}
            placeholder="اختر الموظف (يملأ الراتب الأساسي تلقائيًا)..."
            ariaLabel="الموظف"
            required
          />
          <label className="block">
            <span className="mb-1 block text-xs font-bold">الراتب الأساسي (ج.م)</span>
            <NumericInput type="number" min="0" step="0.01" value={singleForm.rate} onChange={(e) => setSingleForm({ ...singleForm, rate: e.target.value })} required className={modalInputClass} dir="ltr" />
          </label>
          <p className="text-xs text-on-surface-variant">الفترة: {period.start} → {period.end} (مسودة — لا يُصرف قبل المراجعة والاعتماد وتأكيد الدفع).</p>
          <div className="flex gap-2">
            <button type="submit" disabled={singleCreateMutation.isPending} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary">حفظ مسودة</button>
            <button type="button" onClick={() => setSingleCreateOpen(false)} className="rounded-lg border px-4 py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Partial Adjustment Modal (Create & Delete!) */}
      <Modal open={adjTarget !== null} onClose={() => setAdjTarget(null)} title={`التسويات الجزئية — ${adjTarget?.employee_name ?? ''}`}>
        {adjTarget && (
          <div className="space-y-3 text-sm" dir="rtl">
            <p className="text-xs text-on-surface-variant">الفترة: {period.start} → {period.end}. القيمة الموجبة تُضاف والصافية السالبة تُخصم.</p>
            {(adjTarget.partial_adjustments ?? []).length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-outline-variant p-2 text-xs">
                {adjTarget.partial_adjustments!.map((adj) => (
                  <div key={adj.id} className="flex items-center justify-between gap-2 border-b border-outline-variant/50 pb-1 last:border-0 last:pb-0">
                    <div>
                      <span className={`font-bold tabular-nums ${adj.amount > 0 ? 'text-success' : 'text-error'}`}>
                        {adj.amount > 0 ? `+${formatMoney(adj.amount)}` : formatMoney(adj.amount)} ج.م
                      </span>
                      <span className="mr-2">{adj.description}</span>
                    </div>
                    <button type="button" onClick={() => deleteAdjMutation.mutate(adj.id)} className="text-error hover:underline">حذف</button>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); createAdjMutation.mutate() }} className="space-y-2">
              <NumericInput type="number" step="0.01" placeholder="المبلغ (+ للإضافة أو - للخصم)" value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} required className={modalInputClass} dir="ltr" />
              <TextInput mode="arabic" placeholder="سبب التسوية الجزئية (إلزامي)" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} required className={modalInputClass} />
              <div className="flex gap-2">
                <button type="submit" disabled={createAdjMutation.isPending} className="rounded-lg bg-primary px-4 py-2 text-xs font-bold text-on-primary">إضافة تسوية</button>
                <button type="button" onClick={() => setAdjTarget(null)} className="rounded-lg border px-4 py-2 text-xs">إغلاق</button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      {/* Single Record Pay Confirmation Modal (NO one-click pay!) */}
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
          className="space-y-3 text-sm"
        >
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
            <p><strong>الموظف:</strong> {payTarget?.employee?.name}</p>
            <p><strong>الفترة:</strong> {payTarget?.period_start ? `${String(payTarget.period_start).slice(0, 10)} → ${String(payTarget.period_end).slice(0, 10)}` : '—'}</p>
            <p className="mt-1 text-sm font-black text-primary">صافي الصرف: {formatMoney(payTarget?.final_total)} ج.م</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-bold">طريقة الدفع *</span>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} required className={modalInputClass}>
              <option value="">— اختر طريقة الدفع —</option>
              <option value="cash">نقدي</option>
              <option value="transfer">تحويل</option>
              <option value="whatsapp">واتساب / محفظة</option>
            </select>
          </label>
          {payMethod && payMethod !== 'cash' && (
            <label className="block">
              <span className="mb-1 block text-xs font-bold">رقم التحويل / الواتساب *</span>
              <input value={payNumber} onChange={(e) => setPayNumber(e.target.value)} required className={modalInputClass} dir="ltr" />
            </label>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={transitionMutation.isPending || !payMethod || (payMethod !== 'cash' && !payNumber.trim())}
              className="rounded-lg bg-secondary px-4 py-2 text-sm font-bold text-on-secondary disabled:opacity-50"
            >
              تأكيد الصرف
            </button>
            <button type="button" onClick={() => setPayTarget(null)} className="rounded-lg border px-4 py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Create Payroll Run Modal */}
      <Modal open={createRunOpen} onClose={() => setCreateRunOpen(false)} title="إنشاء مسير صرف جديد">
        <form onSubmit={(e) => { e.preventDefault(); createRunMutation.mutate() }} className="space-y-3 text-sm" dir="rtl">
          <TextInput mode="arabic" placeholder="اسم المسير" value={runName} onChange={(e) => setRunName(e.target.value)} required className={modalInputClass} />
          <div className="max-h-56 overflow-y-auto rounded-lg border border-outline-variant p-2 text-xs">
            {recordRows.filter((r) => !['paid', 'closed', 'reversed'].includes(String(r.lifecycle_status ?? ''))).map((rec) => (
              <label key={rec.id} className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 hover:bg-surface-container-low">
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={runRecordIds.includes(rec.id)}
                    onChange={() => setRunRecordIds((p) => (p.includes(rec.id) ? p.filter((x) => x !== rec.id) : [...p, rec.id]))}
                  />
                  <span>{rec.employee?.name ?? rec.ref_no} ({lifecycleStatusLabel(rec.lifecycle_status)})</span>
                </span>
                <span className="font-bold tabular-nums">{formatMoney(rec.final_total)} ج.م</span>
              </label>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={createRunMutation.isPending || runRecordIds.length === 0} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary disabled:opacity-50">
              إنشاء المسير ({runRecordIds.length})
            </button>
            <button type="button" onClick={() => setCreateRunOpen(false)} className="rounded-lg border px-4 py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Mark Run Paid Confirmation Modal (Mandatory Review of EVERY Employee!) */}
      <Modal open={payRunTarget !== null} onClose={() => setPayRunTarget(null)} title={`مراجعة وصرف المسير — ${payRunTarget?.name ?? ''}`}>
        {payRunTarget && (
          <form onSubmit={(e) => { e.preventDefault(); markRunPaidMutation.mutate() }} className="space-y-3 text-xs" dir="rtl">
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <p className="text-sm font-black text-primary">الإجمالي الكلي للمسير: {formatMoney(payRunTarget.gross_total)} ج.م ({payRunRecords.length} سجل)</p>
              <p className="mt-0.5 text-on-surface-variant">تأكد من طريقة ورقم الدفع لكل موظف قبل تأكيد الصرف.</p>
            </div>
            <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border border-outline-variant p-2">
              {payRunRecords.map((r) => {
                const ov = payRunOverrides[r.id] ?? { payout_method: '', payout_number: '' }
                return (
                  <div key={r.id} className="grid grid-cols-1 gap-1.5 border-b border-outline-variant/50 pb-2 last:border-0 sm:grid-cols-[1.2fr_0.9fr_1fr]">
                    <div>
                      <div className="font-bold">{r.employee?.name ?? r.ref_no}</div>
                      <div className="font-black text-primary tabular-nums">{formatMoney(r.final_total)} ج.م</div>
                    </div>
                    <select
                      value={ov.payout_method}
                      onChange={(e) => setPayRunOverrides((p) => ({ ...p, [r.id]: { ...ov, payout_method: e.target.value } }))}
                      className={inputClass}
                    >
                      <option value="">طريقة الدفع *</option>
                      <option value="cash">نقدي</option>
                      <option value="transfer">تحويل</option>
                      <option value="whatsapp">واتساب / محفظة</option>
                    </select>
                    {ov.payout_method && ov.payout_method !== 'cash' ? (
                      <input
                        placeholder="رقم التحويل / الواتساب *"
                        value={ov.payout_number}
                        onChange={(e) => setPayRunOverrides((p) => ({ ...p, [r.id]: { ...ov, payout_number: e.target.value } }))}
                        className={inputClass}
                        dir="ltr"
                      />
                    ) : <span className="self-center text-on-surface-variant">{ov.payout_method === 'cash' ? 'نقدي بالخزينة' : '—'}</span>}
                  </div>
                )
              })}
            </div>
            {payRunMissingAny && (
              <p className="rounded bg-error/10 px-2 py-1 font-bold text-error">يجب استكمال طريقة ورقم الدفع لكل الموظفين قبل الصرف.</p>
            )}
            <label className="flex cursor-pointer items-center gap-2 font-bold">
              <input type="checkbox" checked={payRunConfirmed} onChange={(e) => setPayRunConfirmed(e.target.checked)} />
              أؤكد مراجعة الإجمالي وبيانات الدفع وتنفيذ صرف المسير بالكامل.
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={markRunPaidMutation.isPending || payRunMissingAny || !payRunConfirmed}
                className="rounded-lg bg-secondary px-4 py-2 text-xs font-bold text-on-secondary disabled:opacity-50"
              >
                تأكيد وصرف المسير
              </button>
              <button type="button" onClick={() => setPayRunTarget(null)} className="rounded-lg border px-4 py-2 text-xs">إلغاء</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reversal Modal */}
      <Modal open={reverseTarget !== null} onClose={() => setReverseTarget(null)} title={`عكس سجل مرتب ${reverseTarget?.ref_no ?? ''}`}>
        <form onSubmit={(e) => { e.preventDefault(); if (reverseTarget) reverseMutation.mutate({ id: reverseTarget.id, reason: reverseReason }) }} className="space-y-3" dir="rtl">
          <p className="text-xs text-on-surface-variant">لن يُحذف السجل الأصلي؛ سيُوسم «معكوس» مع إعادة رصيد السلفة وفك استهلاك الحركات بتوثيق كامل.</p>
          <TextArea mode="arabic" placeholder="سبب العكس (إلزامي)" value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} required className={modalInputClass} rows={3} />
          <div className="flex gap-2">
            <button type="submit" disabled={reverseMutation.isPending} className="rounded-lg bg-error px-4 py-2 text-sm font-bold text-on-error">تأكيد العكس</button>
            <button type="button" onClick={() => setReverseTarget(null)} className="rounded-lg border px-4 py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      {/* Printable Payslip Modal */}
      <Modal open={payslipTarget !== null} onClose={() => setPayslipTarget(null)} title={`قسيمة مرتب — ${payslipTarget?.ref_no ?? ''}`}>
        {payslipTarget && (
          <div dir="rtl" className="space-y-3 text-sm">
            <div className="rounded-lg border border-outline-variant p-4">
              <div className="mb-2 flex items-center justify-between border-b border-outline-variant pb-2">
                <div>
                  <p className="font-bold">{payslipTarget.employee?.name}</p>
                  <p className="text-xs text-on-surface-variant">المرجع: {payslipTarget.ref_no}</p>
                </div>
                <div className="text-left text-xs">
                  <p dir="ltr">{payslipTarget.period_start ? `${String(payslipTarget.period_start).slice(0, 10)} → ${String(payslipTarget.period_end).slice(0, 10)}` : '—'}</p>
                  <p>{lifecycleStatusLabel(payslipTarget.lifecycle_status)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1 text-xs tabular-nums">
                <p>الراتب الأساسي: <strong>{formatMoney(payslipTarget.basic_salary ?? payslipTarget.gross_total)} ج.م</strong></p>
                <p>اليومية: <strong>{formatMoney(payslipTarget.daily_rate)} ج.م</strong></p>
                <p>بدل أيام راحة مدفوعة غير مستخدمة ({payslipTarget.unused_zero_leave_days ?? 0}): <strong>{formatMoney(payslipTarget.unused_zero_leave_payout)} ج.م</strong></p>
                <p>البونص: <strong>{formatMoney(payslipTarget.bonus_total)} ج.م</strong></p>
                <p>خصم الإجازات ({payslipTarget.leave_deduction_days ?? 0} يوم): <strong>{formatMoney(payslipTarget.leave_deduction_total)} ج.م</strong></p>
                <p>الخصومات: <strong>{formatMoney(payslipTarget.deductions_total)} ج.م</strong></p>
                <p>قسط السلفة: <strong>{formatMoney(payslipTarget.loan_installment_total)} ج.م</strong></p>
                <p>تسوية جزئية: <strong>{formatMoney(payslipTarget.partial_adjustment_total)} ج.م</strong></p>
                <p>طريقة الدفع: <strong>{payoutMethodLabel(payslipTarget.payout_method_snapshot || payslipTarget.employee?.payout_method)}</strong></p>
                <p>رقم الدفع: <strong dir="ltr">{payslipTarget.payout_number_snapshot || '—'}</strong></p>
              </div>
              <p className="mt-3 border-t border-outline-variant pt-2 text-base font-black text-primary">
                الصافي المستحق: {formatMoney(payslipTarget.final_total)} ج.م
              </p>
            </div>
            <div className="flex gap-2 no-print">
              <button type="button" onClick={() => window.print()} className="flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary">
                <Icon name="print" size={16} /> طباعة / حفظ PDF
              </button>
              <button type="button" onClick={() => setPayslipTarget(null)} className="rounded-lg border px-4 py-2 text-sm">إغلاق</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Daily Ledger Modal */}
      <Modal open={editLedgerRow !== null} onClose={() => setEditLedgerRow(null)} title={`تعديل حركة اليومية — ${editLedgerRow?.employee_name ?? ''}`}>
        <form onSubmit={(e) => { e.preventDefault(); upsertLedgerMutation.mutate() }} className="space-y-2.5 text-sm" dir="rtl">
          <select value={ledgerForm.status} onChange={(e) => setLedgerForm({ ...ledgerForm, status: e.target.value })} className={modalInputClass}>
            <option value="present">حاضر</option>
            <option value="absent">غائب</option>
            <option value="late">متأخر</option>
            <option value="leave">إجازة</option>
          </select>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs">سلفة<NumericInput type="number" min="0" value={ledgerForm.daily_loan} onChange={(e) => setLedgerForm({ ...ledgerForm, daily_loan: e.target.value })} className={modalInputClass} /></label>
            <label className="text-xs">بونص<NumericInput type="number" min="0" value={ledgerForm.daily_bonus} onChange={(e) => setLedgerForm({ ...ledgerForm, daily_bonus: e.target.value })} className={modalInputClass} /></label>
            <label className="text-xs">خصم<NumericInput type="number" min="0" value={ledgerForm.daily_deduction} onChange={(e) => setLedgerForm({ ...ledgerForm, daily_deduction: e.target.value })} className={modalInputClass} /></label>
          </div>
          <TextInput mode="arabic" placeholder="سبب الخصم" value={ledgerForm.deduction_reason} onChange={(e) => setLedgerForm({ ...ledgerForm, deduction_reason: e.target.value })} className={modalInputClass} />
          <TextInput mode="arabic" placeholder="ملاحظات" value={ledgerForm.notes} onChange={(e) => setLedgerForm({ ...ledgerForm, notes: e.target.value })} className={modalInputClass} />
          <div className="flex gap-2">
            <button type="submit" disabled={upsertLedgerMutation.isPending} className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary">حفظ</button>
            <button type="button" onClick={() => setEditLedgerRow(null)} className="rounded-lg border px-4 py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
