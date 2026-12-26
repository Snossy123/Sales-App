import { AppDatePicker } from '../../../components/AppDatePicker'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Employee, HrmAllowance, PaginatedResponse } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { ToastBanner } from '../../../components/ToastBanner'
import { EntityRowActions } from '../../../components/crud/EntityRowActions'
import { getEntityCrudConfig } from '../../../lib/crud/entityCrudRegistry'
import { NumericInput } from '../../../components/ui/NumericInput'
import { TextInput } from '../../../components/ui/TextInput'
import { EmployeeSearchSelect } from '../components/EmployeeSearchSelect'
import { filterEmployeesByQuery } from '../lib/employeeSearch'
import { movementStatusLabel } from '../lib/payrollLabels'
import { getPayrollPeriod } from '../lib/payrollPeriod'

interface HrmDebt {
  id: number
  employee_id: number
  amount: string | number
  remaining_balance: string | number
  payroll_deduction_amount: string | number
  disbursed_date?: string | null
  period_start?: string | null
  period_end?: string | null
  reason?: string | null
  status: string
  created_at?: string
  employee?: Employee
  creator?: { id: number; name: string }
}

interface HrmPartialAdjustment {
  id: number
  employee_id: number
  period_start: string
  period_end: string
  amount: string | number
  reason: string
  created_at?: string
  employee?: Employee
  creator?: { id: number; name: string }
}

type TabId = 'allowance' | 'deduction' | 'bonus' | 'advance' | 'adjustment'

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm focus:outline-none focus:border-primary bg-surface-container-lowest'

export function HrmAllowancesPage() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<TabId>('allowance')
  const [toast, setToast] = useState('')
  const crudConfig = getEntityCrudConfig('hrmAllowances')

  // State for Allowance/Deduction/Bonus
  const [allowanceModalOpen, setAllowanceModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<HrmAllowance | null>(null)
  const [form, setForm] = useState({
    description: '',
    reason: '',
    amount: '',
    amount_type: 'fixed',
    deduction_kind: 'fixed',
    applicable_date: '',
    employee_ids: [] as number[],
  })

  // State for Advance (Loan)
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false)
  const [advanceForm, setAdvanceForm] = useState({
    employee_id: '' as number | '',
    amount: '',
    payroll_deduction_amount: '',
    disbursed_date: '',
    deduction_start_date: '',
    reason: '',
  })

  const [empSearch, setEmpSearch] = useState('')
  const [confirmApplyAll, setConfirmApplyAll] = useState(false)

  // State for Partial Adjustments
  const [adjModalOpen, setAdjModalOpen] = useState(false)
  const [adjForm, setAdjForm] = useState(() => {
    const p = getPayrollPeriod(1)
    return { employee_id: '' as number | '', amount: '', reason: '', period_start: p.start, period_end: p.end }
  })

  // Queries
  const allowancesQuery = useQuery({
    queryKey: ['hrm', 'allowances'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<HrmAllowance>>('/hrm/allowances', {
        params: { per_page: 200, include: 'employees,creator,consumedInPayroll' },
      })
      return data.data
    },
  })

  const adjustmentsQuery = useQuery({
    queryKey: ['hrm', 'partial-adjustments'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<HrmPartialAdjustment>>('/hrm/partial-adjustments', {
        params: { per_page: 100, include: 'employee,creator' },
      })
      return data.data
    },
    enabled: tab === 'adjustment',
  })

  const debtsQuery = useQuery({
    queryKey: ['hrm', 'debts'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<HrmDebt>>('/hrm/debts', {
        params: { per_page: 100 },
      })
      return data.data
    },
    enabled: tab === 'advance',
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'allowances-page'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 200, 'filter[status]': 'active', include: 'branch' },
      })
      return data.data
    },
    enabled: allowanceModalOpen || advanceModalOpen || adjModalOpen,
  })

  // Mutations
  const saveAllowanceMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        description: form.description,
        reason: form.reason || undefined,
        type: tab !== 'advance' ? tab : 'allowance',
        amount: Number(form.amount || 0),
        amount_type: tab === 'deduction' && form.deduction_kind === 'percent' ? 'percent' : form.amount_type,
        deduction_kind: tab === 'deduction' ? form.deduction_kind : undefined,
        applicable_date: form.applicable_date || undefined,
        employee_ids: form.employee_ids,
      }

      if (editingItem) {
        const { data } = await api.put<HrmAllowance>(`/hrm/allowances/${editingItem.id}`, payload)
        return data
      } else {
        const { data } = await api.post<HrmAllowance>('/hrm/allowances', payload)
        return data
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setAllowanceModalOpen(false)
      setEditingItem(null)
      setConfirmApplyAll(false)
      resetAllowanceForm()
      setToast(editingItem ? 'تم تحديث البند بنجاح' : 'تم إضافة البند بنجاح')
    },
    onError: (err) => setToast(getErrorMessage(err)),
  })

  const saveAdjustmentMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/hrm/partial-adjustments', {
        employee_id: Number(adjForm.employee_id),
        period_start: adjForm.period_start,
        period_end: adjForm.period_end,
        amount: Number(adjForm.amount),
        reason: adjForm.reason,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setAdjModalOpen(false)
      const p = getPayrollPeriod(1)
      setAdjForm({ employee_id: '', amount: '', reason: '', period_start: p.start, period_end: p.end })
      setToast('تم تسجيل التسوية الجزئية بنجاح')
    },
    onError: (err) => setToast(getErrorMessage(err)),
  })

  const deleteAdjustmentMutation = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/hrm/partial-adjustments/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setToast('تم حذف التسوية الجزئية')
    },
    onError: (err) => setToast(getErrorMessage(err)),
  })

  const saveAdvanceMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<HrmDebt>('/hrm/debts', {
        employee_id: Number(advanceForm.employee_id),
        amount: Number(advanceForm.amount),
        payroll_deduction_amount: Number(advanceForm.payroll_deduction_amount),
        disbursed_date: advanceForm.disbursed_date || undefined,
        deduction_start_date: advanceForm.deduction_start_date || undefined,
        reason: advanceForm.reason || undefined,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setAdvanceModalOpen(false)
      setAdvanceForm({ employee_id: '', amount: '', payroll_deduction_amount: '', disbursed_date: '', deduction_start_date: '', reason: '' })
      setToast('تم تسجيل السلفة بنجاح')
    },
    onError: (err) => setToast(getErrorMessage(err)),
  })

  // Helpers
  const resetAllowanceForm = () => {
    setForm({
      description: '',
      reason: '',
      amount: '',
      amount_type: 'fixed',
      deduction_kind: 'fixed',
      applicable_date: '',
      employee_ids: [],
    })
    setEmpSearch('')
  }

  const openAddAllowance = () => {
    setEditingItem(null)
    setConfirmApplyAll(false)
    resetAllowanceForm()
    setAllowanceModalOpen(true)
  }

  const openEditAllowance = (row: HrmAllowance) => {
    setEditingItem(row)
    setConfirmApplyAll(false)
    setForm({
      description: row.description,
      reason: row.reason ?? '',
      amount: String(row.amount),
      amount_type: row.amount_type || 'fixed',
      deduction_kind: row.deduction_kind || 'fixed',
      applicable_date: row.applicable_date ? row.applicable_date.split('T')[0] : '',
      employee_ids: row.employees?.map((e) => e.id) ?? [],
    })
    setEmpSearch('')
    setAllowanceModalOpen(true)
  }

  const toggleEmployee = (id: number) => {
    setForm((prev) => ({
      ...prev,
      employee_ids: prev.employee_ids.includes(id)
        ? prev.employee_ids.filter((x) => x !== id)
        : [...prev.employee_ids, id],
    }))
  }

  const tabsConfig = [
    {
      id: 'allowance' as TabId,
      label: 'البدلات (Allowances)',
      icon: 'add_card',
      description: 'البدلات هي مستحقات شهرية تضاف لراتب الموظف مثل بدل انتقال، بدل اتصال، أو طبيعة عمل.',
    },
    {
      id: 'deduction' as TabId,
      label: 'الخصومات (Deductions)',
      icon: 'remove_moderator',
      description: 'الخصومات هي استقطاعات شهرية تقلل مستحقات الموظف مثل التأمينات، الضرائب، أو الخصم الإداري.',
    },
    {
      id: 'bonus' as TabId,
      label: 'البونص والمكافآت (Bonuses)',
      icon: 'workspace_premium',
      description: 'البونص هو مكافآت ترتبط بالأداء أو قرار الإدارة بخصوص تحقيق مبيعات أو تميز وظيفي.',
    },
    {
      id: 'advance' as TabId,
      label: 'السلف والمديونيات',
      icon: 'account_balance_wallet',
      description: 'السلف هي مبالغ يتم صرفها مقدماً للموظف من الخزينة ويتم تقسيطها شهرياً من راتبه عند الصرف فقط.',
    },
    {
      id: 'adjustment' as TabId,
      label: 'التسويات الجزئية',
      icon: 'tune',
      description: 'تسويات مالية موثقة (+ إضافة أو - خصم) لفترة مرتب محددة، مثل اعتماد إجازة متأخر أو فرق راتب.',
    },
  ]

  const currentTabConfig = tabsConfig.find((t) => t.id === tab)!

  const filteredEmployees = filterEmployeesByQuery(employeesQuery.data ?? [], empSearch)

  const hrmAllowancesData = (allowancesQuery.data ?? []).filter((item) => item.type === tab)

  return (
    <div className="space-y-md">
      <PageHeader
        title="البدلات والخصومات والسلف"
        subtitle="الإدارة المالية للموظفين: بدلات، خصومات، مكافآت، وسلف شهرية"
        actions={
          tab === 'advance' ? (
            <button
              type="button"
              onClick={() => setAdvanceModalOpen(true)}
              className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary shadow"
            >
              <Icon name="add" size={18} />
              سلفة جديدة
            </button>
          ) : tab === 'adjustment' ? (
            <button
              type="button"
              onClick={() => setAdjModalOpen(true)}
              className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary shadow"
            >
              <Icon name="add" size={18} />
              تسوية جزئية جديدة
            </button>
          ) : (
            <button
              type="button"
              onClick={openAddAllowance}
              className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary shadow"
            >
              <Icon name="add" size={18} />
              إضافة {tab === 'allowance' ? 'بدل' : tab === 'deduction' ? 'خصم' : 'بونص'}
            </button>
          )
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      {/* Tabs bar */}
      <div className="flex flex-wrap gap-xs border-b border-outline-variant pb-xs">
        {tabsConfig.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-xs rounded-lg px-md py-sm text-sm font-semibold transition ${
              tab === t.id
                ? 'bg-primary text-on-primary shadow-md'
                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            <Icon name={t.icon} size={18} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Description Info Card */}
      <div className="rounded-xl border border-primary/10 bg-primary-container/10 p-md flex gap-sm items-start">
        <Icon name="info" className="text-primary mt-0.5" size={20} />
        <div className="space-y-xs">
          <h4 className="font-bold text-sm text-on-surface">ملخص نوع البند</h4>
          <p className="text-xs text-on-surface-variant leading-relaxed">{currentTabConfig.description}</p>
        </div>
      </div>

      {/* Render tables based on active Tab */}
      {tab === 'adjustment' ? (
        <AsyncState isLoading={adjustmentsQuery.isLoading} isError={adjustmentsQuery.isError} error={adjustmentsQuery.error}>
          <DataTable<HrmPartialAdjustment & Record<string, unknown>>
            data={(adjustmentsQuery.data ?? []) as (HrmPartialAdjustment & Record<string, unknown>)[]}
            keyExtractor={(row) => row.id}
            pageSize={10}
            emptyMessage="لا توجد تسويات جزئية مسجلة"
            columns={[
              { key: 'employee', header: 'الموظف', render: (row) => row.employee?.name ?? '—' },
              {
                key: 'period_start',
                header: 'فترة المرتب',
                render: (row) => (
                  <span dir="ltr" className="font-mono text-xs tabular-nums">
                    {String(row.period_start ?? '').slice(0, 10)} → {String(row.period_end ?? '').slice(0, 10)}
                  </span>
                ),
              },
              {
                key: 'amount',
                header: 'القيمة',
                className: 'tabular-nums font-bold',
                render: (row) => {
                  const val = Number(row.amount ?? 0)
                  return (
                    <span className={val > 0 ? 'text-success' : 'text-error'}>
                      {val > 0 ? `+${val}` : val} ج.م
                    </span>
                  )
                },
              },
              { key: 'reason', header: 'السبب', render: (row) => row.reason || '—' },
              { key: 'creator', header: 'المنشئ', render: (row) => row.creator?.name ?? '—' },
              {
                key: 'actions',
                header: '',
                render: (row) => (
                  <button
                    type="button"
                    onClick={() => deleteAdjustmentMutation.mutate(row.id)}
                    className="text-xs font-medium text-error hover:underline"
                  >
                    حذف
                  </button>
                ),
              },
            ]}
          />
        </AsyncState>
      ) : tab !== 'advance' ? (
        <AsyncState
          isLoading={allowancesQuery.isLoading}
          isError={allowancesQuery.isError}
          error={allowancesQuery.error}
        >
          <DataTable<HrmAllowance & Record<string, unknown>>
            data={hrmAllowancesData as (HrmAllowance & Record<string, unknown>)[]}
            keyExtractor={(row) => row.id}
            pageSize={10}
            emptyMessage={`لا توجد سجلات حالياً`}
            columns={[
              { key: 'description', header: 'الوصف' },
              {
                key: 'amount',
                header: 'القيمة',
                className: 'tabular-nums font-semibold',
                render: (row) =>
                  row.amount_type === 'percent'
                    ? `${Number(row.amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })}%`
                    : `${Number(row.amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`,
              },
              {
                key: 'applicable_date',
                header: 'تاريخ الحركة',
                render: (row) => (
                  <span dir="ltr" className="font-mono text-xs tabular-nums">
                    {row.applicable_date ? String(row.applicable_date).slice(0, 10) : '—'}
                  </span>
                ),
              },
              {
                key: 'period_start',
                header: 'فترة المرتب',
                render: (row) => (
                  <span dir="ltr" className="font-mono text-xs tabular-nums">
                    {row.period_start && row.period_end
                      ? `${String(row.period_start).slice(0, 10)} → ${String(row.period_end).slice(0, 10)}`
                      : 'كل الفترات'}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'الحالة',
                render: (row) => {
                  const st = row.status ?? 'approved'
                  const label = movementStatusLabel(st, row.consumed_in_payroll?.ref_no ?? null)
                  const cls =
                    st === 'cancelled'
                      ? 'bg-error/10 text-error'
                      : st === 'consumed'
                        ? 'bg-secondary/10 text-secondary'
                        : st === 'draft'
                          ? 'bg-amber-500/15 text-amber-800'
                          : 'bg-primary/10 text-primary'
                  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>
                },
              },
              {
                key: 'employees',
                header: 'الموظفون المشمولون',
                render: (row) =>
                  row.employees && row.employees.length > 0 ? (
                    <div className="flex flex-wrap gap-xs">
                      {row.employees.map((emp) => (
                        <span
                          key={emp.id}
                          className="rounded-full bg-surface-container-high px-2 py-0.5 text-xs text-on-surface"
                        >
                          {emp.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs font-bold text-amber-700">كل الموظفين</span>
                  ),
              },
              {
                key: 'creator',
                header: 'المنشئ',
                render: (row) => <span className="text-xs text-on-surface-variant">{row.creator?.name ?? '—'}</span>,
              },
              {
                key: 'actions',
                header: '',
                render: (row) => (
                  <div className="flex items-center justify-end gap-sm">
                    <button
                      type="button"
                      onClick={() => openEditAllowance(row)}
                      className="inline-flex items-center gap-0.5 text-sm text-primary hover:underline"
                    >
                      <Icon name="edit" size={16} />
                      تعديل
                    </button>
                    <EntityRowActions
                      row={row as HrmAllowance}
                      config={crudConfig}
                      queryKeys={[['hrm']]}
                      showView={false}
                    />
                  </div>
                ),
              },
            ]}
          />
        </AsyncState>
      ) : (
        <AsyncState isLoading={debtsQuery.isLoading} isError={debtsQuery.isError} error={debtsQuery.error}>
          <DataTable<HrmDebt & Record<string, unknown>>
            data={(debtsQuery.data ?? []) as (HrmDebt & Record<string, unknown>)[]}
            keyExtractor={(row) => row.id}
            pageSize={10}
            emptyMessage="لا توجد سلف أو مديونيات مسجلة"
            columns={[
              {
                key: 'employee',
                header: 'الموظف',
                render: (row) => row.employee?.name ?? '—',
              },
              {
                key: 'amount',
                header: 'مبلغ السلفة الكلي',
                className: 'tabular-nums font-semibold text-primary',
                render: (row) => `${Number(row.amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`,
              },
              {
                key: 'payroll_deduction_amount',
                header: 'قيمة القسط الشهري',
                className: 'tabular-nums text-error',
                render: (row) => `${Number(row.payroll_deduction_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`,
              },
              {
                key: 'remaining_balance',
                header: 'المتبقي ليدفع',
                className: 'tabular-nums font-semibold',
                render: (row) => `${Number(row.remaining_balance).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`,
              },
              {
                key: 'status',
                header: 'الحالة',
                render: (row) => (
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-bold ${
                      row.status === 'settled'
                        ? 'bg-secondary-container text-on-secondary-container'
                        : 'bg-primary-container text-on-primary-container'
                    }`}
                  >
                    {row.status === 'settled' ? 'مسددة' : 'نشطة'}
                  </span>
                ),
              },
              {
                key: 'created_at',
                header: 'تاريخ الإنشاء',
                render: (row) => (row.created_at ? row.created_at.split('T')[0] : '—'),
              },
              {
                key: 'reason',
                header: 'السبب',
                render: (row) => row.reason || '—',
              },
            ]}
          />
        </AsyncState>
      )}

      {/* Modal for Allowance/Deduction/Bonus */}
      <Modal
        open={allowanceModalOpen}
        onClose={() => setAllowanceModalOpen(false)}
        title={
          editingItem
            ? `تعديل ${tab === 'allowance' ? 'البدل' : tab === 'deduction' ? 'الخصم' : 'البونص'}`
            : `إضافة ${tab === 'allowance' ? 'بدل' : tab === 'deduction' ? 'خصم' : 'بونص'} جديد`
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveAllowanceMutation.mutate()
          }}
          className="space-y-sm"
        >
          <label className="block text-sm">
            <span className="mb-xs block text-on-surface-variant font-medium">الوصف (الاسم)</span>
            <TextInput
              mode="arabic"
              placeholder="مثال: بدل انتقال فرع أكتوبر"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
              className={inputClass}
            />
          </label>

          <div className="grid grid-cols-2 gap-sm">
            {tab === 'deduction' && (
              <label className="col-span-2 block text-sm">
                <span className="mb-xs block text-on-surface-variant font-medium">نوع الخصم</span>
                <select
                  value={form.deduction_kind}
                  onChange={(e) => setForm({ ...form, deduction_kind: e.target.value })}
                  className={inputClass}
                >
                  <option value="fixed">مبلغ ثابت (ج.م)</option>
                  <option value="quarter_day">ربع يوم (0.25 × اليومية)</option>
                  <option value="half_day">نص يوم (0.5 × اليومية)</option>
                  <option value="full_day">يوم كامل (1 × اليومية)</option>
                  <option value="percent">نسبة مئوية (%)</option>
                  <option value="behavioral">خصم سلوكي (مبلغ ثابت)</option>
                </select>
              </label>
            )}
            <label className="block text-sm">
              <span className="mb-xs block text-on-surface-variant font-medium">المبلغ / القيمة</span>
              <NumericInput
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                required={!(tab === 'deduction' && ['quarter_day', 'half_day', 'full_day'].includes(form.deduction_kind))}
                disabled={tab === 'deduction' && ['quarter_day', 'half_day', 'full_day'].includes(form.deduction_kind)}
                className={inputClass}
                dir="ltr"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-xs block text-on-surface-variant font-medium">نوع القيمة</span>
              <select
                value={tab === 'deduction' && form.deduction_kind === 'percent' ? 'percent' : form.amount_type}
                onChange={(e) => setForm({ ...form, amount_type: e.target.value })}
                className={inputClass}
              >
                <option value="fixed">مبلغ ثابت (ج.م)</option>
                <option value="percent">نسبة مئوية (%)</option>
              </select>
            </label>
          </div>

          {tab === 'deduction' && (
            <label className="block text-sm">
              <span className="mb-xs block text-on-surface-variant font-medium">السبب (إلزامي للخصم)</span>
              <TextInput
                mode="arabic"
                placeholder="اذكر سبب الخصم"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                required
                className={inputClass}
              />
            </label>
          )}

          <label className="block text-sm">
            <span className="mb-xs block text-on-surface-variant font-medium">
              {tab === 'bonus' || tab === 'deduction' ? 'تاريخ الحركة (إلزامي)' : 'تاريخ البدء (اختياري)'}
            </span>
            <AppDatePicker
              value={form.applicable_date}
              onChange={(e) => setForm({ ...form, applicable_date: e })}
              required={tab === 'bonus' || tab === 'deduction'}
              className={inputClass}
            />
          </label>

          {/* Search and select employees */}
          <div className="space-y-xs pt-xs">
            <span className="mb-xs block text-sm font-medium text-on-surface-variant">ربط بالموظفين (اترك فارغاً للتطبيق على الكل)</span>
            <TextInput
              placeholder="ابحث باسم الموظف أو الكود..."
              value={empSearch}
              onChange={(e) => setEmpSearch(e.target.value)}
              className={inputClass}
            />
            <div className="max-h-40 overflow-y-auto rounded-lg border border-outline-variant p-sm space-y-xs bg-surface-container-lowest shadow-inner">
              {filteredEmployees.map((emp) => (
                <label
                  key={emp.id}
                  className="flex cursor-pointer items-center gap-xs py-1 px-sm text-sm hover:bg-surface-container-low rounded-md transition"
                >
                  <input
                    type="checkbox"
                    checked={form.employee_ids.includes(emp.id)}
                    onChange={() => toggleEmployee(emp.id)}
                    className="rounded border-outline-variant text-primary focus:ring-primary h-4 w-4"
                  />
                  <span>
                    {emp.name} <span className="text-xs text-on-surface-variant">({emp.employee_code})</span>
                  </span>
                </label>
              ))}
              {filteredEmployees.length === 0 && (
                <p className="text-xs text-on-surface-variant text-center py-sm">لا يوجد موظفون مطابقون</p>
              )}
            </div>
          </div>

          {form.employee_ids.length === 0 && (
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs font-medium text-amber-900">
              <input
                type="checkbox"
                checked={confirmApplyAll}
                onChange={(e) => setConfirmApplyAll(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                لم تحدد أي موظف — أؤكد تطبيق هذا البند على <strong>جميع الموظفين النشطين</strong>.
              </span>
            </label>
          )}

          {saveAllowanceMutation.isError && (
            <p className="text-xs text-error">{getErrorMessage(saveAllowanceMutation.error)}</p>
          )}

          <div className="flex gap-sm justify-end pt-sm border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setAllowanceModalOpen(false)}
              className="rounded-lg border px-md py-2 text-sm font-semibold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saveAllowanceMutation.isPending || (form.employee_ids.length === 0 && !confirmApplyAll)}
              className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary shadow disabled:opacity-50"
            >
              {editingItem ? 'حفظ التعديلات' : 'إضافة'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal for Partial Adjustment */}
      <Modal
        open={adjModalOpen}
        onClose={() => setAdjModalOpen(false)}
        title="تسجيل تسوية جزئية جديدة"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveAdjustmentMutation.mutate()
          }}
          className="space-y-sm"
        >
          <div className="block text-sm">
            <span className="mb-xs block font-medium text-on-surface-variant">الموظف</span>
            <EmployeeSearchSelect
              employees={employeesQuery.data ?? []}
              value={adjForm.employee_id}
              onChange={(id) => setAdjForm({ ...adjForm, employee_id: id })}
              placeholder="اختر الموظف..."
              ariaLabel="الموظف للتسوية الجزئية"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-sm">
            <label className="block text-sm">
              <span className="mb-xs block font-medium text-on-surface-variant">بداية الفترة</span>
              <AppDatePicker value={adjForm.period_start} onChange={(v) => setAdjForm({ ...adjForm, period_start: v })} className={inputClass} required />
            </label>
            <label className="block text-sm">
              <span className="mb-xs block font-medium text-on-surface-variant">نهاية الفترة</span>
              <AppDatePicker value={adjForm.period_end} min={adjForm.period_start || undefined} onChange={(v) => setAdjForm({ ...adjForm, period_end: v })} className={inputClass} required />
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-xs block font-medium text-on-surface-variant">المبلغ (+ إضافة / - خصم)</span>
            <NumericInput
              type="number"
              step="0.01"
              value={adjForm.amount}
              onChange={(e) => setAdjForm({ ...adjForm, amount: e.target.value })}
              required
              className={inputClass}
              dir="ltr"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-xs block font-medium text-on-surface-variant">السبب (إلزامي)</span>
            <TextInput
              mode="arabic"
              value={adjForm.reason}
              onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
              required
              className={inputClass}
            />
          </label>
          <div className="flex gap-sm justify-end pt-sm border-t border-outline-variant">
            <button type="button" onClick={() => setAdjModalOpen(false)} className="rounded-lg border px-md py-2 text-sm font-semibold">إلغاء</button>
            <button type="submit" disabled={saveAdjustmentMutation.isPending} className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary shadow">حفظ</button>
          </div>
        </form>
      </Modal>

      {/* Modal for Salary Advance */}
      <Modal
        open={advanceModalOpen}
        onClose={() => setAdvanceModalOpen(false)}
        title="تسجيل سلفة مالية جديدة"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveAdvanceMutation.mutate()
          }}
          className="space-y-sm"
        >
          <div className="block text-sm">
            <span className="mb-xs block text-on-surface-variant font-medium">الموظف المقترض</span>
            <EmployeeSearchSelect
              employees={employeesQuery.data ?? []}
              value={advanceForm.employee_id}
              onChange={(id) => setAdvanceForm({ ...advanceForm, employee_id: id })}
              placeholder="اختر الموظف (بحث بالاسم، الكود، الهاتف، الفرع)"
              ariaLabel="الموظف المقترض"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-sm">
            <label className="block text-sm">
              <span className="mb-xs block text-on-surface-variant font-medium">مبلغ السلفة الكلي (ج.م)</span>
              <NumericInput
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={advanceForm.amount}
                onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })}
                required
                className={inputClass}
                dir="ltr"
              />
            </label>

            <label className="block text-sm">
              <span className="mb-xs block text-on-surface-variant font-medium">قيمة الخصم الشهري (ج.م)</span>
              <NumericInput
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={advanceForm.payroll_deduction_amount}
                onChange={(e) => setAdvanceForm({ ...advanceForm, payroll_deduction_amount: e.target.value })}
                required
                className={inputClass}
                dir="ltr"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-sm">
            <label className="block text-sm">
              <span className="mb-xs block text-on-surface-variant font-medium">تاريخ الصرف</span>
              <AppDatePicker
                value={advanceForm.disbursed_date}
                onChange={(v) => setAdvanceForm({ ...advanceForm, disbursed_date: v })}
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-xs block text-on-surface-variant font-medium">تاريخ بدء الخصم</span>
              <AppDatePicker
                value={advanceForm.deduction_start_date}
                onChange={(v) => setAdvanceForm({ ...advanceForm, deduction_start_date: v })}
                className={inputClass}
              />
            </label>
          </div>

          <label className="block text-sm">
            <span className="mb-xs block text-on-surface-variant font-medium">سبب السلفة / ملاحظات</span>
            <TextInput
              mode="arabic"
              placeholder="مثال: سلفة شخصية للمرور بظروف طارئة"
              value={advanceForm.reason}
              onChange={(e) => setAdvanceForm({ ...advanceForm, reason: e.target.value })}
              className={inputClass}
            />
          </label>

          {saveAdvanceMutation.isError && (
            <p className="text-xs text-error">{getErrorMessage(saveAdvanceMutation.error)}</p>
          )}

          <div className="flex gap-sm justify-end pt-sm border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setAdvanceModalOpen(false)}
              className="rounded-lg border px-md py-2 text-sm font-semibold"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saveAdvanceMutation.isPending}
              className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary shadow"
            >
              تسجيل السلفة
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
