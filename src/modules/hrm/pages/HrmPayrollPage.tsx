import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Employee, HrmPayrollRecord, PaginatedResponse } from '../../../api/types'
import { AppDatePicker } from '../../../components/AppDatePicker'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { FilterBar } from '../../../components/FilterBar'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { SearchableSelect } from '../../../components/SearchableSelect'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { getListScopeQueryKey, mergeScopedListParams } from '../../../lib/dataScope'
import { useAuthStore } from '../../../stores/authStore'
import { NumericInput } from '../../../components/ui/NumericInput'
import { getPayrollPeriod } from '../lib/payrollPeriod'

type PayrollRow = HrmPayrollRecord & Record<string, unknown>
type Panel = 'create' | null

const fmt = (n?: string | number | null) =>
  Number(n ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'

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
  const [panel, setPanel] = useState<Panel>(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [form, setForm] = useState(buildEmptyForm)
  const [employeeSearch, setEmployeeSearch] = useState('')
  const [successToast, setSuccessToast] = useState('')

  const payrollQuery = useQuery({
    queryKey: ['hrm', 'payroll', statusFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 50,
        include: 'employee,branch',
      }
      if (statusFilter) params['filter[payment_status]'] = statusFilter

      const { data } = await api.get<PaginatedResponse<HrmPayrollRecord>>('/hrm/payroll', { params })
      return data.data
    },
  })

  const previewQuery = useQuery({
    queryKey: ['hrm', 'payroll', 'preview', form.employee_id, form.period_start, form.period_end, form.duration, form.rate],
    enabled: panel === 'create' && form.employee_id !== '',
    queryFn: async () => {
      const { data } = await api.get<{
        period_start?: string
        period_end?: string
        basic_salary: number
        daily_rate: number
        gross_total: number
        final_total: number
        allowances_total: number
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
        working_days?: number
        leave_days?: number
        absent_days?: number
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
      const params = mergeScopedListParams(user, { per_page: 100 })
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', { params })
      return data.data
    },
    enabled: panel === 'create',
  })

  const closePanel = () => {
    setPanel(null)
    setForm(buildEmptyForm())
    setEmployeeSearch('')
  }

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
        payment_status: form.payment_status,
      }
      const { data } = await api.post<HrmPayrollRecord>('/hrm/payroll', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm', 'payroll'] })
      closePanel()
      setSuccessToast('تم إنشاء كشف الراتب')
    },
  })

  const markPaidMutation = useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.put<HrmPayrollRecord>(`/hrm/payroll/${id}`, { payment_status: 'paid' })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setSuccessToast('تم تأكيد صرف الراتب وإغلاق الفترة')
    },
  })

  const rows = payrollQuery.data ?? []

  return (
    <div>
      <PageHeader
        title="الرواتب"
        subtitle="عرض وإنشاء سجلات الرواتب بنفس مصدر الحساب المعتمد"
        actions={
          <button
            type="button"
            onClick={() => { setForm(buildEmptyForm()); setPanel('create') }}
            className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
          >
            <Icon name="add" size={18} />
            إنشاء راتب
          </button>
        }
      />

      {successToast && (
        <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />
      )}

      <FilterBar
        selects={[
          {
            id: 'payment_status',
            label: 'حالة الدفع',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: '', label: 'الكل' },
              { value: 'due', label: 'مستحق' },
              { value: 'paid', label: 'مدفوع' },
            ],
          },
        ]}
        showClear={Boolean(statusFilter)}
        onClear={() => setStatusFilter('')}
      />

      <AsyncState
        isLoading={payrollQuery.isLoading}
        isError={payrollQuery.isError}
        error={payrollQuery.error}
      >
        <DataTable<PayrollRow>
          data={rows as PayrollRow[]}
          keyExtractor={(row) => row.id}
          pageSize={10}
          emptyMessage="لا توجد سجلات رواتب"
          columns={[
            { key: 'ref_no', header: 'المرجع', render: (row) => row.ref_no || `#${row.id}` },
            {
              key: 'employee',
              header: 'الموظف',
              render: (row) => row.employee?.name ?? '—',
            },
            {
              key: 'period',
              header: 'الفترة',
              className: 'whitespace-nowrap text-xs tabular-nums',
              render: (row) =>
                row.period_start && row.period_end
                  ? `${String(row.period_start).slice(0, 10)} → ${String(row.period_end).slice(0, 10)}`
                  : '—',
            },
            {
              key: 'basic_salary',
              header: 'الأساسي',
              className: 'tabular-nums',
              render: (row) => fmt(row.basic_salary ?? row.gross_total),
            },
            {
              key: 'allowances_bonus',
              header: 'بدلات / بونص',
              className: 'tabular-nums text-xs',
              render: (row) => (
                <div className="flex flex-col">
                  <span>بدلات: {fmt(row.allowances_total)}</span>
                  {Number(row.unused_zero_leave_payout ?? 0) > 0 && (
                    <span className="text-success">راحة غير مستخدمة ({row.unused_zero_leave_days ?? 0} ي): {fmt(row.unused_zero_leave_payout)}</span>
                  )}
                  {row.unused_zero_leave_requires_decision && (
                    <span className="text-amber-700">فترة جزئية: قرار مطلوب</span>
                  )}
                  <span className="text-success">بونص: {fmt(row.bonus_total)}</span>
                </div>
              ),
            },
            {
              key: 'deductions_breakdown',
              header: 'إجازة / خصم / سلفة',
              className: 'tabular-nums text-xs text-error',
              render: (row) => (
                <div className="flex flex-col">
                  <span>إجازة: {fmt(row.leave_deduction_total)}</span>
                  <span>خصم: {fmt(row.deductions_total)}</span>
                  <span>سلفة: {fmt(row.loan_installment_total)}</span>
                </div>
              ),
            },
            {
              key: 'partial_adjustment_total',
              header: 'تسوية جزئية',
              className: 'tabular-nums',
              render: (row) => fmt(row.partial_adjustment_total),
            },
            {
              key: 'final_total',
              header: 'الصافي',
              className: 'tabular-nums font-bold',
              render: (row) => fmt(row.final_total),
            },
            {
              key: 'payment_status',
              header: 'الدفع',
              render: (row) => (
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={String(row.payment_status)}
                    label={row.payment_status === 'paid' ? 'مدفوع' : 'مستحق'}
                  />
                  {row.payment_status !== 'paid' && (
                    <button
                      type="button"
                      disabled={markPaidMutation.isPending}
                      onClick={() => markPaidMutation.mutate(row.id)}
                      className="text-xs font-bold text-secondary hover:underline disabled:opacity-50"
                    >
                      صرف
                    </button>
                  )}
                </div>
              ),
            },
          ]}
        />
      </AsyncState>

      <Modal open={panel === 'create'} onClose={closePanel} title="إنشاء راتب">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            createMutation.mutate()
          }}
          className="grid gap-sm sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <SearchableSelect
              aria-label="الموظف"
              options={(employeesQuery.data ?? []).filter((emp) =>
                `${emp.name} ${emp.employee_code ?? ''}`.toLocaleLowerCase()
                  .includes(employeeSearch.trim().toLocaleLowerCase()),
              )}
              value={employeesQuery.data?.find((emp) => emp.id === form.employee_id) ?? null}
              onChange={(emp) => {
                setForm((current) => ({
                  ...current,
                  employee_id: emp?.id ?? '',
                  rate: emp?.salary != null ? String(emp.salary) : current.rate,
                }))
                if (emp) setEmployeeSearch('')
              }}
              onSearchChange={setEmployeeSearch}
              getOptionValue={(emp) => emp.id}
              getOptionLabel={(emp) => `${emp.name} (${emp.employee_code})`}
              placeholder="ابحث باسم الموظف أو الكود..."
              loading={employeesQuery.isFetching}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-on-surface-variant">بداية الفترة</label>
            <AppDatePicker
              value={form.period_start}
              onChange={(v) => setForm({ ...form, period_start: v })}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-on-surface-variant">نهاية الفترة</label>
            <AppDatePicker
              min={form.period_start || undefined}
              value={form.period_end}
              onChange={(v) => setForm({ ...form, period_end: v })}
              required
              className={inputClass}
            />
          </div>
          <NumericInput
            type="number"
            min="0"
            step="0.01"
            placeholder="المعدل / الراتب الأساسي"
            value={form.rate}
            onChange={(e) => setForm({ ...form, rate: e.target.value })}
            className={inputClass}
            dir="ltr"
          />
          <select
            value={form.payment_status}
            onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
            className={inputClass}
          >
            <option value="due">مستحق</option>
            <option value="paid">مدفوع</option>
          </select>
          {previewQuery.data && (
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-outline-variant bg-surface-container-low p-sm text-xs sm:col-span-2">
              <p className="col-span-2 font-bold text-sm">معاينة قبل الحفظ ({previewQuery.data.period_start} → {previewQuery.data.period_end})</p>
              <p>الراتب الأساسي: <strong>{fmt(previewQuery.data.basic_salary)}</strong></p>
              <p>اليومية: <strong>{fmt(previewQuery.data.daily_rate)}</strong></p>
              <p>البدلات: <strong>{fmt(previewQuery.data.allowances_total)}</strong></p>
              <p className="text-success">البونص: <strong>{fmt(previewQuery.data.bonus_total)}</strong></p>
              <p className="text-success">
                بدل راحة غير مستخدمة ({previewQuery.data.unused_zero_leave_days} ي):{' '}
                <strong>{fmt(previewQuery.data.unused_zero_leave_payout)}</strong>
              </p>
              {previewQuery.data.unused_zero_leave_requires_decision && (
                <p className="col-span-2 rounded bg-amber-500/10 px-2 py-1 text-amber-800 dark:text-amber-200">
                  {previewQuery.data.unused_zero_leave_note || 'فترة جزئية — يتطلب قرارًا يدويًا لبدل الراحة غير المستخدمة'}
                </p>
              )}
              <p className="text-error">خصم الإجازات ({previewQuery.data.leave_deduction_days} ي): <strong>{fmt(previewQuery.data.leave_deduction_total)}</strong></p>
              <p className="text-error">الخصومات: <strong>{fmt(previewQuery.data.deductions_total)}</strong></p>
              <p className="text-error">قسط السلف: <strong>{fmt(previewQuery.data.loan_installment_total)}</strong></p>
              <p>التسوية الجزئية: <strong>{fmt(previewQuery.data.partial_adjustment_total)}</strong></p>
              <p className="col-span-2 mt-1 border-t border-outline-variant pt-1 text-sm font-black text-primary">
                الصافي المستحق: {fmt(previewQuery.data.final_total)} ج.م
              </p>
            </div>
          )}
          {createMutation.isError && (
            <p className="text-sm text-error sm:col-span-2">{getErrorMessage(createMutation.error)}</p>
          )}
          <div className="flex gap-sm sm:col-span-2">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary"
            >
              إنشاء
            </button>
            <button type="button" onClick={closePanel} className="rounded-lg border px-md py-2 text-sm">
              إلغاء
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
