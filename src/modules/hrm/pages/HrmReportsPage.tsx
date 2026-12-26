import { AppDatePicker } from '../../../components/AppDatePicker'
import { useState, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Branch, PaginatedResponse } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { NumericInput } from '../../../components/ui/NumericInput'
import { DataTable, type Column } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { ToastBanner } from '../../../components/ToastBanner'
import { userCanPerform } from '../../../lib/access'
import { getPayrollPeriod, toLocalDateString } from '../lib/payrollPeriod'
import { formatTime12AmPm } from '../lib/shiftTime'
import { useAuthStore } from '../../../stores/authStore'

interface DailyLedgerRow {
  employee_id: number
  employee_name: string
  employee_code: string | null
  job_title: string | null
  payout_method: string
  payout_method_label?: string
  payout_detail: string | null
  payout_transfer_number?: string | null
  payout_whatsapp_number?: string | null
  attendance_id: number | null
  date: string
  status: string
  is_incomplete?: boolean
  out_of_service?: boolean
  check_in: string | null
  check_out: string | null
  daily_loan: number
  daily_bonus: number
  daily_deduction: number
  deduction_reason: string | null
  manual_correction_reason?: string | null
  notes: string | null
  leave_id?: number | null
  leave_type_name?: string | null
  leave_deduction_multiplier?: number | null
  leave_deduction_days?: number
}

interface MonthlySummaryRow {
  employee_id: number
  employee_name: string
  employee_code: string | null
  job_title: string | null
  payroll_record_id?: number | null
  payroll_ref_no?: string | null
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
  partial_adjustments?: Array<{ description: string; amount: number }>
  excluded_items?: Array<{ id: number; type: string; description: string; amount: number; reason_label: string }>
  final_total: number
  payout_method: string
  payout_method_label?: string
  payout_detail: string | null
  payout_transfer_number?: string | null
  payout_whatsapp_number?: string | null
}

const inputClass = 'w-full rounded-lg border border-outline-variant px-3 py-2 text-sm focus:outline-none focus:border-primary bg-surface-container-lowest text-right'

export function HrmReportsPage() {
  const user = useAuthStore((state) => state.user)
  const canEditLedger = userCanPerform(user, 'hrm.reports.manage')
  const canGeneratePayroll = userCanPerform(user, 'hrm.payroll.manage')
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly'>('daily')
  const [toast, setToast] = useState('')
  const [errorText, setErrorErrorText] = useState('')

  // Filter States
  const [branchFilter, setBranchFilter] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // Tab 1: Daily Ledger States
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateString(new Date()))

  // Tab 2: Monthly Summary States (local timezone 21 -> 20, NO UTC .toISOString shift!)
  const [startDate, setStartDate] = useState<string>(() => getPayrollPeriod(21).start)
  const [endDate, setEndDate] = useState<string>(() => getPayrollPeriod(21).end)

  // Modals
  const [editLedgerOpen, setEditLedgerOpen] = useState(false)
  const [generatePayrollOpen, setGeneratePayrollOpen] = useState(false)

  // Edit Ledger Form State
  const [ledgerForm, setLedgerForm] = useState({
    employee_id: 0,
    employee_name: '',
    date: '',
    status: 'present',
    check_in: '',
    check_out: '',
    daily_loan: '0',
    daily_bonus: '0',
    daily_deduction: '0',
    deduction_reason: '',
    notes: '',
    payout_method: 'cash',
    payout_detail: '',
  })

  // Generate Payroll Form State
  const [payrollForm, setPayrollForm] = useState({
    name: '',
    branch_id: '',
  })

  // Queries
  const branchesQuery = useQuery({
    queryKey: ['branches', 'reports-page'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 100 },
      })
      return data.data
    },
  })

  const dailyLedgerQuery = useQuery({
    queryKey: ['hrm', 'reports', 'daily-ledger', selectedDate, branchFilter],
    queryFn: async () => {
      const { data } = await api.get<DailyLedgerRow[]>('/hrm/reports/daily-ledger', {
        params: {
          date: selectedDate,
          branch_id: branchFilter || undefined,
        },
      })
      return data
    },
    enabled: activeTab === 'daily',
  })

  const monthlySummaryQuery = useQuery({
    queryKey: ['hrm', 'reports', 'monthly-summary', startDate, endDate, branchFilter],
    queryFn: async () => {
      const { data } = await api.get<{ data: MonthlySummaryRow[] }>('/hrm/reports/monthly-summary', {
        params: {
          start_date: startDate,
          end_date: endDate,
          branch_id: branchFilter || undefined,
        },
      })
      return data.data
    },
    enabled: activeTab === 'monthly',
  })

  // Mutations
  const upsertLedgerMutation = useMutation({
    mutationFn: async (payload: typeof ledgerForm) => {
      const { data } = await api.post('/hrm/reports/daily-ledger/upsert', {
        employee_id: payload.employee_id,
        date: payload.date,
        status: payload.status,
        check_in: payload.check_in || null,
        check_out: payload.check_out || null,
        daily_loan: Number(payload.daily_loan),
        daily_bonus: Number(payload.daily_bonus),
        daily_deduction: Number(payload.daily_deduction),
        deduction_reason: payload.deduction_reason || null,
        notes: payload.notes || null,
        payout_method: payload.payout_method,
        payout_detail: payload.payout_detail || null,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm', 'reports'] })
      setEditLedgerOpen(false)
      setToast('تم حفظ حركة الحضور والبيانات المالية بنجاح')
      setErrorErrorText('')
    },
    onError: (err) => {
      setErrorErrorText(getErrorMessage(err))
    },
  })

  const generatePayrollMutation = useMutation({
    mutationFn: async (payload: { name: string; start_date: string; end_date: string; branch_id?: number | null }) => {
      const { data } = await api.post('/hrm/reports/generate-payroll-group', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setGeneratePayrollOpen(false)
      setToast('تم توليد وحفظ مسير الرواتب المعتمد بنجاح')
      setErrorErrorText('')
      // Redirect to payroll groups
      window.location.hash = '#/hrm/payroll-groups'
    },
    onError: (err) => {
      setErrorErrorText(getErrorMessage(err))
    },
  })

  // Computations & Search filtering
  const filteredDailyLedger = useMemo(() => {
    const list = dailyLedgerQuery.data ?? []
    if (!searchQuery) return list
    return list.filter(
      (row) =>
        row.employee_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.employee_code?.toLowerCase().includes(searchQuery.toLowerCase())
    )
  }, [dailyLedgerQuery.data, searchQuery])

  const filteredMonthlySummary = useMemo(() => {
    const list = monthlySummaryQuery.data ?? []
    if (!searchQuery) return list
    return list.filter(
      (row) =>
        row.employee_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.employee_code?.toLowerCase().includes(searchQuery.toLowerCase())
    )
  }, [monthlySummaryQuery.data, searchQuery])

  // Daily Totals Summary
  const dailyTotals = useMemo(() => {
    const list = dailyLedgerQuery.data ?? []
    let present = 0
    let absent = 0
    let leave = 0
    let totalLoans = 0
    let totalBonuses = 0
    let totalDeductions = 0

    list.forEach((row) => {
      if (row.status === 'present' || row.status === 'late') present++
      else if (row.status === 'absent') absent++
      else if (row.status === 'leave') leave++

      totalLoans += Number(row.daily_loan || 0)
      totalBonuses += Number(row.daily_bonus || 0)
      totalDeductions += Number(row.daily_deduction || 0)
    })

    return { present, absent, leave, totalLoans, totalBonuses, totalDeductions }
  }, [dailyLedgerQuery.data])

  // Monthly Totals Summary (single-source fields — matches row sum exactly, zero double-counting!)
  const monthlyTotals = useMemo(() => {
    const list = monthlySummaryQuery.data ?? []
    let totalBasic = 0
    let totalBaseAllowances = 0
    let totalUnusedRest = 0
    let totalBonuses = 0
    let totalDeductions = 0
    let totalLeaveDeductions = 0
    let totalLoans = 0
    let totalPartialAdjustments = 0
    let totalNet = 0

    list.forEach((row) => {
      const restPayout = Number(row.unused_zero_leave_payout || 0)
      const baseAllow = row.base_allowances_total !== undefined
        ? Number(row.base_allowances_total)
        : Math.max(0, Number(row.allowances_total || 0) - restPayout)

      totalBasic += Number(row.basic_salary || 0)
      totalBaseAllowances += baseAllow
      totalUnusedRest += restPayout
      totalBonuses += Number(row.bonus_total ?? row.daily_bonus_total ?? 0)
      totalDeductions += Number(row.deductions_total ?? row.daily_deduction_total ?? 0)
      totalLeaveDeductions += Number(row.leave_deduction_total || 0)
      totalLoans += Number(row.loan_installment_total ?? row.daily_loan_total ?? 0)
      totalPartialAdjustments += Number(row.partial_adjustment_total || 0)
      totalNet += Number(row.final_total || 0)
    })

    return {
      totalBasic: Math.round(totalBasic * 100) / 100,
      totalBaseAllowances: Math.round(totalBaseAllowances * 100) / 100,
      totalUnusedRest: Math.round(totalUnusedRest * 100) / 100,
      totalBonuses: Math.round(totalBonuses * 100) / 100,
      totalDeductions: Math.round((totalDeductions + totalLeaveDeductions) * 100) / 100,
      totalLeaveDeductions: Math.round(totalLeaveDeductions * 100) / 100,
      totalFixedDeductions: Math.round(totalDeductions * 100) / 100,
      totalLoans: Math.round(totalLoans * 100) / 100,
      totalPartialAdjustments: Math.round(totalPartialAdjustments * 100) / 100,
      totalNet: Math.round(totalNet * 100) / 100,
    }
  }, [monthlySummaryQuery.data])

  // Export to CSV Function
  const handleExportCSV = () => {
    const list = monthlySummaryQuery.data ?? []
    if (list.length === 0) return

    const headers = [
      'كود الموظف',
      'اسم الموظف',
      'الوظيفة',
      'طريقة الدفع',
      'بيانات الدفع',
      'الراتب الأساسي',
      'أجر اليوم الافتراضي',
      'أيام الحضور',
      'أيام الإجازة',
      'أيام الغياب',
      'الراتب المستحق الفعلي',
      'البدلات',
      'البونص',
      'أيام خصم الإجازة',
      'قيمة خصم الإجازة',
      'الخصومات',
      'قسط السلف',
      'التسوية الجزئية',
      'الصافي المستحق',
    ]

    const csvRows = [
      '\uFEFF' + headers.join(','), // Include UTF-8 BOM
      ...list.map((row) => {
        const payoutMethodLabel =
          row.payout_method_label ||
          (row.payout_method === 'wallet' || row.payout_method === 'whatsapp'
            ? 'واتساب / محفظة'
            : row.payout_method === 'bank' || row.payout_method === 'bank_transfer' || row.payout_method === 'transfer'
              ? 'تحويل'
              : row.payout_method === 'cash'
                ? 'نقدي'
                : 'غير محدد')

        return [
          `"${row.employee_code || ''}"`,
          `"${row.employee_name}"`,
          `"${row.job_title || ''}"`,
          `"${payoutMethodLabel}"`,
          `"${row.payout_detail || ''}"`,
          row.basic_salary,
          row.daily_rate,
          row.working_days,
          row.leave_days,
          row.absent_days,
          row.earned_salary,
          Number(row.allowances_total ?? 0),
          Number(row.bonus_total ?? row.daily_bonus_total ?? 0),
          Number(row.leave_deduction_days ?? 0),
          Number(row.leave_deduction_total ?? 0),
          Number(row.deductions_total ?? row.daily_deduction_total ?? 0),
          Number(row.loan_installment_total ?? row.daily_loan_total ?? 0),
          Number(row.partial_adjustment_total ?? 0),
          row.final_total,
        ].join(',')
      }),
    ]

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `التقرير_المالي_للرواتب_${startDate}_إلى_${endDate}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Print PDF Function
  const handlePrint = () => {
    window.print()
  }

  const handleEditClick = (row: DailyLedgerRow) => {
    setLedgerForm({
      employee_id: row.employee_id,
      employee_name: row.employee_name,
      date: row.date,
      status: row.status,
      check_in: row.check_in || '',
      check_out: row.check_out || '',
      daily_loan: String(row.daily_loan || 0),
      daily_bonus: String(row.daily_bonus || 0),
      daily_deduction: String(row.daily_deduction || 0),
      deduction_reason: row.deduction_reason || '',
      notes: row.notes || '',
      payout_method: row.payout_method || 'cash',
      payout_detail: row.payout_detail || '',
    })
    setEditLedgerOpen(true)
  }

  // DataTable typed columns for Daily Ledger
  const dailyColumns: Column<DailyLedgerRow>[] = [
    {
      key: 'employee_code',
      header: 'كود الموظف',
      render: (row) => <span className="font-mono text-xs">{row.employee_code || '—'}</span>,
    },
    {
      key: 'employee_name',
      header: 'الاسم',
      render: (row) => <span className="font-bold text-sm">{row.employee_name}</span>,
    },
    {
      key: 'job_title',
      header: 'الوظيفة',
      render: (row) => <span className="text-xs text-on-surface-variant">{row.job_title || '—'}</span>,
    },
    {
      key: 'payout_method',
      header: 'طريقة الدفع والبيانات',
      render: (row) => (
        <div className="flex flex-col gap-0.5 text-xs text-right">
          <span className="font-medium text-primary">
            {row.payout_method === 'wallet'
              ? 'محفظة إلكترونية'
              : row.payout_method === 'bank'
              ? 'تحويل بنكي'
              : row.payout_method === 'cash'
              ? 'كاش'
              : 'أخرى'}
          </span>
          {row.payout_detail && (
            <span className="text-on-surface-variant font-mono">{row.payout_detail}</span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (row) => {
        const labels: Record<string, string> = {
          present: 'حاضر',
          absent: 'غائب',
          leave: 'إجازة',
          on_leave: 'إجازة معتمدة',
          incomplete: 'سجل ناقص',
          out_of_service: 'خارج الخدمة',
          late: 'متأخر',
        }
        const classes: Record<string, string> = {
          present: 'bg-success-container text-on-success-container',
          absent: 'bg-error-container text-on-error-container',
          leave: 'bg-primary-container text-on-primary-container',
          on_leave: 'bg-primary-container text-on-primary-container',
          incomplete: 'bg-warning-container text-on-warning-container',
          out_of_service: 'bg-surface-container text-on-surface-variant',
          late: 'bg-warning-container text-on-warning-container',
        }
        return (
          <div className="flex flex-col items-start gap-0.5">
            <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${classes[row.status] || 'bg-surface-container text-on-surface'}`}>
              {labels[row.status] || row.status}
            </span>
            {row.leave_type_name && (
              <span className="text-[11px] text-on-surface-variant">
                {row.leave_type_name}
                {row.leave_deduction_multiplier !== undefined && row.leave_deduction_multiplier !== null
                  ? ` (×${row.leave_deduction_multiplier})`
                  : ''}
              </span>
            )}
          </div>
        )
      },
    },
    {
      key: 'check_in',
      header: 'الحضور / الانصراف',
      render: (row) => (
        <div className="flex flex-col text-xs font-mono text-on-surface-variant" dir="ltr">
          <span>IN: {formatTime12AmPm(row.check_in)}</span>
          <span>OUT: {formatTime12AmPm(row.check_out)}</span>
        </div>
      ),
    },
    {
      key: 'daily_loan',
      header: 'السلفة اليومية',
      render: (row) =>
        row.daily_loan > 0 ? (
          <span className="font-bold text-error text-sm">{row.daily_loan} ج.م</span>
        ) : (
          <span className="text-xs text-outline">—</span>
        ),
    },
    {
      key: 'daily_bonus',
      header: 'البونص اليومي',
      render: (row) =>
        row.daily_bonus > 0 ? (
          <span className="font-bold text-success text-sm">{row.daily_bonus} ج.م</span>
        ) : (
          <span className="text-xs text-outline">—</span>
        ),
    },
    {
      key: 'daily_deduction',
      header: 'الخصم اليومي والسبب',
      render: (row) => (
        <div className="flex flex-col">
          {row.daily_deduction > 0 ? (
            <span className="font-bold text-error text-sm">{row.daily_deduction} ج.م</span>
          ) : (
            <span className="text-xs text-outline">—</span>
          )}
          {row.deduction_reason && (
            <span className="text-[10px] text-on-surface-variant mt-0.5 max-w-[120px] truncate" title={row.deduction_reason}>
              {row.deduction_reason}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'notes',
      header: 'ملاحظات',
      render: (row) => <span className="text-xs text-on-surface-variant max-w-[100px] truncate block text-right" title={row.notes || ''}>{row.notes || '—'}</span>,
    },
    ...(canEditLedger ? [{
      key: 'employee_id',
      header: 'الإجراءات',
      render: (row) => (
        <button
          onClick={() => handleEditClick(row)}
          className="flex items-center gap-1 text-primary hover:bg-primary/5 px-2 py-1 rounded border border-primary text-xs font-bold transition-all ml-auto"
        >
          <Icon name="edit" size={14} />
          <span>تسجيل / تعديل</span>
        </button>
      ),
    } satisfies Column<DailyLedgerRow>] : []),
  ]

  // DataTable typed columns for Monthly Summary
  const monthlyColumns: Column<MonthlySummaryRow>[] = [
    {
      key: 'employee_code',
      header: 'كود الموظف',
      render: (row) => <span className="font-mono text-xs">{row.employee_code || '—'}</span>,
    },
    {
      key: 'employee_name',
      header: 'الاسم والوظيفة',
      render: (row) => (
        <div className="flex flex-col text-right">
          <span className="font-bold text-sm">{row.employee_name}</span>
          <span className="text-[10px] text-on-surface-variant">{row.job_title || '—'}</span>
        </div>
      ),
    },
    {
      key: 'payout_method',
      header: 'طريقة الدفع ورقمه',
      render: (row) => (
        <div className="flex flex-col text-xs text-right">
          <span className="font-medium text-primary">
            {row.payout_method_label || (row.payout_method === 'wallet' || row.payout_method === 'whatsapp'
              ? 'واتساب / محفظة'
              : row.payout_method === 'bank' || row.payout_method === 'bank_transfer' || row.payout_method === 'transfer'
                ? 'تحويل'
                : row.payout_method === 'cash'
                  ? 'نقدي'
                  : 'غير محدد')}
          </span>
          {row.payout_detail && (
            <span className="text-on-surface-variant font-mono text-[11px]" dir="ltr">{row.payout_detail}</span>
          )}
        </div>
      ),
    },
    {
      key: 'basic_salary',
      header: 'الأساسي / اليومي',
      render: (row) => (
        <div className="flex flex-col text-xs font-mono text-right">
          <span>أساسي: {row.basic_salary}</span>
          <span className="text-on-surface-variant text-[11px]">يومي: {row.daily_rate}</span>
        </div>
      ),
    },
    {
      key: 'working_days',
      header: 'أيام عمل / إجازة',
      render: (row) => (
        <div className="flex flex-col text-xs font-medium text-center">
          <span className="text-success">عمل: {row.working_days}</span>
          <span className="text-primary">إجازة فعلية: {row.leave_days}</span>
          {Number(row.leave_deduction_days ?? 0) > 0 && (
            <span className="text-error">خصم بالمعامل: {row.leave_deduction_days} ي ({row.leave_deduction_total ?? 0} ج.م)</span>
          )}
          <span className="text-error">غياب: {row.absent_days}</span>
          {Number(row.incomplete_days ?? 0) > 0 && (
            <span className="text-amber-700">ناقص: {row.incomplete_days}</span>
          )}
        </div>
      ),
    },
    {
      key: 'earned_salary',
      header: 'البدلات / بدل الراحة / البونص',
      render: (row) => {
        const restPayout = Number(row.unused_zero_leave_payout ?? 0)
        const baseAllow = row.base_allowances_total !== undefined
          ? Number(row.base_allowances_total)
          : Math.max(0, Number(row.allowances_total ?? 0) - restPayout)
        return (
          <div className="flex flex-col gap-0.5 text-xs tabular-nums">
            <span>بدلات: {baseAllow} ج.م</span>
            {restPayout > 0 && (
              <span className="text-success font-medium">
                بدل أيام راحة مدفوعة غير مستخدمة: {restPayout} ج.م
                <span className="block text-[10px] text-on-surface-variant">
                  استحقاق 4 · مستخدم {row.approved_zero_leave_days ?? 0} · متبقي {row.unused_zero_leave_days ?? 0} × {row.daily_rate}
                </span>
              </span>
            )}
            {row.unused_zero_leave_requires_decision && (
              <span className="text-amber-700" title={row.unused_zero_leave_note || ''}>
                فترة جزئية: قرار مطلوب
              </span>
            )}
            <span className="font-bold text-success">بونص: {Number(row.bonus_total ?? row.daily_bonus_total ?? 0)} ج.م</span>
            {(row.excluded_items ?? []).length > 0 && (
              <div className="mt-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-800 dark:text-amber-200">
                مستبعد ({row.excluded_items!.length}):{' '}
                {row.excluded_items!.map((ex) => `${ex.description} (${ex.amount}) — ${ex.reason_label}`).join(' | ')}
              </div>
            )}
          </div>
        )
      },
    },
    {
      key: 'daily_loan_total',
      header: 'قسط السلف',
      render: (row) => {
        const val = Number(row.loan_installment_total ?? row.daily_loan_total ?? 0)
        return val > 0 ? (
          <span className="font-bold text-error text-sm tabular-nums">{val} ج.م</span>
        ) : (
          <span className="text-xs text-outline">—</span>
        )
      },
    },
    {
      key: 'daily_bonus_total',
      header: 'التسوية الجزئية',
      render: (row) => {
        const val = Number(row.partial_adjustment_total ?? 0)
        return val !== 0 ? (
          <span className={`font-bold text-sm tabular-nums ${val > 0 ? 'text-success' : 'text-error'}`}>
            {val > 0 ? `+${val}` : val} ج.م
          </span>
        ) : (
          <span className="text-xs text-outline">—</span>
        )
      },
    },
    {
      key: 'daily_deduction_total',
      header: 'الخصومات',
      render: (row) => {
        const fixedDed = Number(row.deductions_total ?? row.daily_deduction_total ?? 0)
        const leaveDed = Number(row.leave_deduction_total ?? 0)
        return fixedDed > 0 || leaveDed > 0 ? (
          <div className="flex flex-col text-xs tabular-nums font-bold text-error">
            {fixedDed > 0 && <span>خصم: {fixedDed} ج.م</span>}
            {leaveDed > 0 && <span>إجازة: {leaveDed} ج.م</span>}
          </div>
        ) : (
          <span className="text-xs text-outline">—</span>
        )
      },
    },
    {
      key: 'final_total',
      header: 'الصافي المستحق',
      render: (row) => <span className="font-black text-sm text-success">{row.final_total} ج.م</span>,
    },
  ]

  return (
    <div className="p-4 space-y-4">
      <PageHeader
        title="كشف المرتبات"
        subtitle="تجهيز الحركات، مراجعة كشف المرتبات الشهري (21 → 20)، وسجلات الصرف وحالتها"
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}
      {errorText && (
        <div className="bg-error-container text-on-error-container p-3 rounded-lg flex justify-between items-center text-sm">
          <span>{errorText}</span>
          <button onClick={() => setErrorErrorText('')} className="font-bold">✕</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-outline-variant no-print">
        <button
          onClick={() => {
            setActiveTab('daily')
            setErrorErrorText('')
          }}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-all ${
            activeTab === 'daily'
              ? 'border-primary text-primary font-bold'
              : 'border-transparent text-on-surface-variant'
          }`}
        >
          تقرير الحركة والمالية اليومي (دفتر اليومية)
        </button>
        <button
          onClick={() => {
            setActiveTab('monthly')
            setErrorErrorText('')
          }}
          className={`px-4 py-2 font-medium text-sm border-b-2 transition-all ${
            activeTab === 'monthly'
              ? 'border-primary text-primary font-bold'
              : 'border-transparent text-on-surface-variant'
          }`}
        >
          التقرير المالي الشهري للرواتب (مسير الخلاصة)
        </button>
      </div>

      {/* Main Filter Bar */}
      <div className="bg-surface-container p-4 rounded-xl flex flex-wrap gap-4 items-center justify-between no-print">
        <div className="flex flex-wrap gap-3 items-center">
          {/* Branch Filter */}
          <div className="flex flex-col gap-1 text-right">
            <span className="text-xs text-on-surface-variant font-medium">الفرع</span>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-lg border border-outline-variant px-3 py-1.5 text-sm bg-surface-container-lowest focus:outline-none"
            >
              <option value="">كل الفروع</option>
              {branchesQuery.data?.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name_ar || branch.name}
                </option>
              ))}
            </select>
          </div>

          {/* Search Input */}
          <div className="flex flex-col gap-1 text-right">
            <span className="text-xs text-on-surface-variant font-medium">بحث باسم أو كود الموظف</span>
            <div className="relative">
              <input
                type="text"
                placeholder="ابحث هنا..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="rounded-lg border border-outline-variant pl-8 pr-3 py-1.5 text-sm bg-surface-container-lowest focus:outline-none w-64 text-right"
              />
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant">
                <Icon name="search" size={16} />
              </span>
            </div>
          </div>

          {/* Date Picker Tab 1 */}
          {activeTab === 'daily' && (
            <div className="flex flex-col gap-1 text-right">
              <span className="text-xs text-on-surface-variant font-medium">التاريخ اليومي</span>
              <AppDatePicker
                value={selectedDate}
                onChange={(e) => setSelectedDate(e)}
                className="rounded-lg border border-outline-variant px-3 py-1.5 text-sm bg-surface-container-lowest focus:outline-none text-right"
              />
            </div>
          )}

          {/* Date Range Picker Tab 2 */}
          {activeTab === 'monthly' && (
            <>
              <div className="flex flex-col gap-1 text-right">
                <span className="text-xs text-on-surface-variant font-medium">من تاريخ</span>
                <AppDatePicker
                  value={startDate}
                  onChange={(e) => setStartDate(e)}
                  className="rounded-lg border border-outline-variant px-3 py-1.5 text-sm bg-surface-container-lowest focus:outline-none text-right"
                />
              </div>
              <div className="flex flex-col gap-1 text-right">
                <span className="text-xs text-on-surface-variant font-medium">إلى تاريخ</span>
                <AppDatePicker
                  value={endDate}
                  onChange={(e) => setEndDate(e)}
                  className="rounded-lg border border-outline-variant px-3 py-1.5 text-sm bg-surface-container-lowest focus:outline-none text-right"
                />
              </div>
            </>
          )}
        </div>

        {/* Action Buttons Tab 2 */}
        {activeTab === 'monthly' && (
          <div className="flex gap-2">
            <button
              onClick={handleExportCSV}
              disabled={filteredMonthlySummary.length === 0}
              className="flex items-center gap-1 bg-secondary text-on-secondary px-3 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition-all disabled:opacity-50"
            >
              <Icon name="download" size={16} />
              <span>تصدير إكسيل</span>
            </button>
            <button
              onClick={handlePrint}
              disabled={filteredMonthlySummary.length === 0}
              className="flex items-center gap-1 bg-outline-variant text-on-surface px-3 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition-all disabled:opacity-50"
            >
              <Icon name="print" size={16} />
              <span>طباعة التقرير</span>
            </button>
            {canGeneratePayroll && <button
              onClick={() => {
                setPayrollForm({
                  name: `مسير رواتب الموظفين من ${startDate} إلى ${endDate}`,
                  branch_id: branchFilter || '',
                })
                setGeneratePayrollOpen(true)
              }}
              disabled={filteredMonthlySummary.length === 0}
              className="flex items-center gap-1 bg-primary text-on-primary px-3 py-2 rounded-lg text-sm font-medium hover:opacity-95 transition-all disabled:opacity-50"
            >
              <Icon name="folder_shared" size={16} />
              <span>توليد مسير رواتب معتمد</span>
            </button>}
          </div>
        )}
      </div>

      {/* Tab 1 content: Daily Ledger */}
      {activeTab === 'daily' && (
        <div className="space-y-4">
          {/* Daily Summary Stats Card */}
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3 no-print">
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">المتواجدون اليوم</span>
              <span className="text-xl font-bold text-success mt-1">{dailyTotals.present}</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">الغائبون</span>
              <span className="text-xl font-bold text-error mt-1">{dailyTotals.absent}</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">الإجازات</span>
              <span className="text-xl font-bold text-primary mt-1">{dailyTotals.leave}</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">إجمالي السلف اليومية</span>
              <span className="text-xl font-bold text-error mt-1">{dailyTotals.totalLoans.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">إجمالي البونص</span>
              <span className="text-xl font-bold text-success mt-1">{dailyTotals.totalBonuses.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">إجمالي الخصومات اليومية</span>
              <span className="text-xl font-bold text-error mt-1">{dailyTotals.totalDeductions.toLocaleString()} ج.م</span>
            </div>
          </div>

          <AsyncState
            isLoading={dailyLedgerQuery.isLoading}
            isError={dailyLedgerQuery.isError}
            error={dailyLedgerQuery.error}
          >
            <DataTable<DailyLedgerRow>
              columns={dailyColumns}
              data={filteredDailyLedger}
              keyExtractor={(row) => row.employee_id}
              emptyMessage="لا يوجد حركات مسجلة لهذا التاريخ اليومي"
            />
          </AsyncState>
        </div>
      )}

      {/* Tab 2 content: Monthly Summary */}
      {activeTab === 'monthly' && (
        <div className="space-y-4">
          {/* Print Only Header (hidden in screen) */}
          <div className="only-print text-center space-y-2 pb-4 border-b border-outline-variant">
            <h1 className="text-2xl font-bold">تقرير الرواتب ومسير المستحقات الشهرية</h1>
            <p className="text-sm text-on-surface-variant">
              الفترة من: {startDate} إلى: {endDate}
            </p>
          </div>

          {/* Monthly Summary Stats Card — matches rows exactly, zero legacy zeroed sums */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">الرواتب الأساسية</span>
              <span className="text-base font-bold text-on-surface mt-1 tabular-nums">{monthlyTotals.totalBasic.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">إجمالي البدلات</span>
              <span className="text-base font-bold text-primary mt-1 tabular-nums">{monthlyTotals.totalBaseAllowances.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">بدل راحة غير مستخدمة</span>
              <span className="text-base font-bold text-success mt-1 tabular-nums">{monthlyTotals.totalUnusedRest.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">إجمالي البونص</span>
              <span className="text-base font-bold text-success mt-1 tabular-nums">{monthlyTotals.totalBonuses.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">إجمالي الخصومات</span>
              <span className="text-base font-bold text-error mt-1 tabular-nums">{monthlyTotals.totalDeductions.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">إجمالي السلف</span>
              <span className="text-base font-bold text-error mt-1 tabular-nums">{monthlyTotals.totalLoans.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right">
              <span className="text-xs text-on-surface-variant font-medium">التسوية الجزئية</span>
              <span className="text-base font-bold text-on-surface mt-1 tabular-nums">{monthlyTotals.totalPartialAdjustments.toLocaleString()} ج.م</span>
            </div>
            <div className="bg-surface-container p-3 rounded-xl flex flex-col justify-center text-right border-2 border-primary">
              <span className="text-xs text-primary font-bold">صافي المستحق للمسير</span>
              <span className="text-lg font-black text-primary mt-1 tabular-nums">{monthlyTotals.totalNet.toLocaleString()} ج.م</span>
            </div>
          </div>

          <AsyncState
            isLoading={monthlySummaryQuery.isLoading}
            isError={monthlySummaryQuery.isError}
            error={monthlySummaryQuery.error}
          >
            <DataTable<MonthlySummaryRow>
              columns={monthlyColumns}
              data={filteredMonthlySummary}
              keyExtractor={(row) => row.employee_id}
              emptyMessage="لا يوجد حركات مجمعة لمسير الرواتب في هذه الفترة"
            />
          </AsyncState>
        </div>
      )}

      {/* Modal 1: Edit Daily Attendance Ledger & Financials */}
      <Modal
        open={canEditLedger && editLedgerOpen}
        onClose={() => setEditLedgerOpen(false)}
        title={`تسجيل اليومية والحركات المالية لـ: ${ledgerForm.employee_name}`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            upsertLedgerMutation.mutate(ledgerForm)
          }}
          className="space-y-4 text-right"
        >
          {/* Payout Details */}
          <div className="bg-primary-container/10 p-3 rounded-xl space-y-3">
            <h4 className="text-xs font-bold text-primary">تفاصيل التحويل والدفع للموظف (ثابتة في ملفه)</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-on-surface-variant mb-1">طريقة الدفع</label>
                <select
                  value={ledgerForm.payout_method}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, payout_method: e.target.value })}
                  className={inputClass}
                >
                  <option value="cash">كاش</option>
                  <option value="wallet">محفظة إلكترونية (فودافون كاش، إلخ)</option>
                  <option value="bank">تحويل بنكي</option>
                  <option value="other">أخرى</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-on-surface-variant mb-1">رقم المحفظة / حساب التحويل</label>
                <input
                  type="text"
                  placeholder="مثال: 01012345678"
                  value={ledgerForm.payout_detail}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, payout_detail: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Attendance Status */}
            <div>
              <label className="block text-xs font-medium text-on-surface mb-1">حالة الحضور</label>
              <select
                value={ledgerForm.status}
                onChange={(e) => setLedgerForm({ ...ledgerForm, status: e.target.value })}
                className={inputClass}
              >
                <option value="present">حاضر</option>
                <option value="absent">غائب</option>
                <option value="leave">إجازة</option>
                <option value="late">متأخر</option>
              </select>
            </div>

            {/* Check-in check-out */}
            <div>
              <label className="block text-xs font-medium text-on-surface mb-1">وقت الحضور</label>
              <input
                type="time"
                value={ledgerForm.check_in}
                onChange={(e) => setLedgerForm({ ...ledgerForm, check_in: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface mb-1">وقت الانصراف</label>
              <input
                type="time"
                value={ledgerForm.check_out}
                onChange={(e) => setLedgerForm({ ...ledgerForm, check_out: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {/* Daily Financial Adjustments */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-on-surface mb-1">السلفة اليومية (ج.م)</label>
              <NumericInput
                type="number"
                min="0"
                step="0.01"
                value={ledgerForm.daily_loan}
                onChange={(e) => setLedgerForm({ ...ledgerForm, daily_loan: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface mb-1">البونص اليومي (ج.م)</label>
              <NumericInput
                type="number"
                min="0"
                step="0.01"
                value={ledgerForm.daily_bonus}
                onChange={(e) => setLedgerForm({ ...ledgerForm, daily_bonus: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-on-surface mb-1">الخصم اليومي (ج.م)</label>
              <NumericInput
                type="number"
                min="0"
                step="0.01"
                value={ledgerForm.daily_deduction}
                onChange={(e) => setLedgerForm({ ...ledgerForm, daily_deduction: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface mb-1">سبب الخصم اليومي</label>
            <input
              type="text"
              placeholder="مثال: خصم التأخر، عدم إكمال المهمة، إلخ"
              value={ledgerForm.deduction_reason}
              onChange={(e) => setLedgerForm({ ...ledgerForm, deduction_reason: e.target.value })}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface mb-1">ملاحظات عامة</label>
            <textarea
              rows={2}
              placeholder="أي ملاحظات إضافية على حضور الموظف اليوم"
              value={ledgerForm.notes}
              onChange={(e) => setLedgerForm({ ...ledgerForm, notes: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="flex gap-2 justify-start pt-3 border-t border-outline-variant">
            <button
              type="submit"
              disabled={upsertLedgerMutation.isPending}
              className="bg-primary text-on-primary px-4 py-2 rounded-lg text-sm font-bold hover:opacity-95 transition-all disabled:opacity-50"
            >
              {upsertLedgerMutation.isPending ? 'جاري الحفظ...' : 'حفظ التعديلات'}
            </button>
            <button
              type="button"
              onClick={() => setEditLedgerOpen(false)}
              className="bg-surface-container-highest text-on-surface px-4 py-2 rounded-lg text-sm font-bold hover:opacity-90 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Generate Official Payroll Group */}
      <Modal
        open={canGeneratePayroll && generatePayrollOpen}
        onClose={() => setGeneratePayrollOpen(false)}
        title="توليد مسير رواتب معتمد"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            generatePayrollMutation.mutate({
              name: payrollForm.name,
              start_date: startDate,
              end_date: endDate,
              branch_id: payrollForm.branch_id ? Number(payrollForm.branch_id) : null,
            })
          }}
          className="space-y-4 text-right"
        >
          <div className="bg-primary-container/10 p-4 rounded-xl text-sm leading-relaxed text-on-surface space-y-2">
            <p className="font-bold text-primary">تنبيه تأكيد المسير المالي:</p>
            <p>
              سيقوم النظام بترحيل وتوليد قيود <span className="font-bold">سجل الرواتب (Payroll Records)</span> لكل موظف نشط تلقائياً للفترة من <span className="font-bold">{startDate}</span> إلى <span className="font-bold">{endDate}</span>.
            </p>
            <p>
              جميع السلف والخصومات والبونص المسجلة في حركة الحضور اليومية سيتم دمجها وخصمها بالكامل وإغلاق المسير في مسير رواتب مجمع ومغلق (HrmPayrollGroup) بحالة <span className="font-bold text-primary">مسودة (Draft)</span>.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface mb-1">اسم مسير الرواتب</label>
            <input
              type="text"
              required
              value={payrollForm.name}
              onChange={(e) => setPayrollForm({ ...payrollForm, name: e.target.value })}
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-on-surface mb-1">الفرع المعتمد للمسير</label>
            <select
              value={payrollForm.branch_id}
              onChange={(e) => setPayrollForm({ ...payrollForm, branch_id: e.target.value })}
              className={inputClass}
            >
              <option value="">كل الفروع</option>
              {branchesQuery.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name_ar || b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 justify-start pt-3 border-t border-outline-variant">
            <button
              type="submit"
              disabled={generatePayrollMutation.isPending}
              className="bg-primary text-on-primary px-4 py-2 rounded-lg text-sm font-bold hover:opacity-95 transition-all disabled:opacity-50"
            >
              {generatePayrollMutation.isPending ? 'جاري التوليد والترحيل...' : 'توليد وترحيل المسير'}
            </button>
            <button
              type="button"
              onClick={() => setGeneratePayrollOpen(false)}
              className="bg-surface-container-highest text-on-surface px-4 py-2 rounded-lg text-sm font-bold hover:opacity-90 transition-all"
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>

      {/* Print custom stylesheet (only injected during active document) */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .only-print, .only-print * {
            visibility: visible;
          }
          .only-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .no-print {
            display: none !important;
          }
          table {
            border-collapse: collapse;
            width: 100%;
          }
          th, td {
            border: 1px solid #ddd;
            padding: 8px;
            text-align: right;
          }
        }
      `}</style>
    </div>
  )
}
