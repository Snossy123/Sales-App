import { useEffect, useMemo, useState } from 'react'
import { useProcedureDraft } from '../../hooks/useProcedureDraft'
import {
  PROCEDURE_DRAFT_IDS,
  readProcedureDraft,
  useProcedureDraftStore,
} from '../../stores/procedureDraftStore'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { Branch, Customer, CustomerReferralRewards, Distributor, Employee, PaginatedResponse } from '../../api/types'
import { Modal } from '../Modal'
import { NumericInput } from '../ui/NumericInput'
import { TextArea } from '../ui/TextArea'
import { useAuthStore } from '../../stores/authStore'

const EXPENSE_TYPES = [
  { value: 'petty_cash', label: 'مصروفات نثرية' },
  { value: 'employee_payout', label: 'صرف عمولة الموظف / نسبة تركيب خارجي' },
  { value: 'employee_advance', label: 'سلفة موظف' },
  { value: 'customer_reward_payout', label: 'صرف عمولة عميل' },
];

export interface EditableExpenseRequest {
  id: number
  branch_id: number
  expense_type: string
  amount: string | number
  notes?: string | null
  distributor_id?: number | null
  employee_id?: number | null
  payroll_deduction_amount?: string | number | null
  contract_ids?: number[]
}

interface ExpenseRequestFormProps {
  open: boolean
  onClose: () => void
  onSuccess?: () => void
  expense?: EditableExpenseRequest
  initialBranchId?: number
  initialAmount?: string
}

type ExpenseContract = {
  id: number
  invoice_number: string
  invoice_date: string
  customer?: { name: string } | null
}

type ExpenseDraft = {
  expenseType: string
  amount: string
  notes: string
  branchId: number | ''
  distributorId: number | ''
  employeeId: number | ''
  customerId: number | ''
  drawFromBalance: boolean
  contractIds: number[]
}

function distributorLabel(distributor: Distributor) {
  return distributor.customer?.name || distributor.name_ar || distributor.name
}

export function ExpenseRequestForm({ open, onClose, onSuccess, expense, initialBranchId, initialAmount }: ExpenseRequestFormProps) {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const activeBranchId = useAuthStore((s) => s.branchId)
  const userId = user?.id ?? null
  const saved: ExpenseDraft | null = expense ? {
    expenseType: expense.expense_type, amount: String(expense.amount), notes: expense.notes ?? '',
    branchId: expense.branch_id, distributorId: expense.distributor_id ?? '', employeeId: expense.employee_id ?? '',
    customerId: '', drawFromBalance: false,
    contractIds: expense.contract_ids ?? [],
  } : readProcedureDraft<ExpenseDraft>(PROCEDURE_DRAFT_IDS.expense, userId)
  const [expenseType, setExpenseType] = useState(() =>
    saved?.expenseType === 'operating' || saved?.expenseType === 'distributor_payout'
      ? (expense ? 'distributor_payout' : 'customer_reward_payout')
      : saved?.expenseType === 'employee_debt' ? 'employee_advance'
      : (saved?.expenseType ?? 'petty_cash'),
  )
  const expenseTypeOptions = expense && (expense.expense_type === 'operating' || expense.expense_type === 'distributor_payout')
    ? [...EXPENSE_TYPES, { value: 'distributor_payout', label: 'صرف عمولة الموزع' }]
    : EXPENSE_TYPES
  const [amount, setAmount] = useState(() => initialAmount ?? saved?.amount ?? '')
  const [notes, setNotes] = useState(() => saved?.notes ?? '')
  const [branchId, setBranchId] = useState<number | ''>(
    () => initialBranchId ?? saved?.branchId ?? activeBranchId ?? user?.branch_id ?? '',
  )
  const [distributorId, setDistributorId] = useState<number | ''>(() => saved?.distributorId ?? '')
  const [employeeId, setEmployeeId] = useState<number | ''>(() => saved?.employeeId ?? '')
  const [customerId, setCustomerId] = useState<number | ''>(() => saved?.customerId ?? '')
  const [customerSearch, setCustomerSearch] = useState('')
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false)
  const [drawFromBalance, setDrawFromBalance] = useState(() => saved?.drawFromBalance ?? false)

  const [contractIds, setContractIds] = useState<number[]>(() => saved?.contractIds ?? [])

  const expenseDraftSnapshot = useMemo<ExpenseDraft>(
    () => ({ expenseType, amount, notes, branchId, distributorId, employeeId, customerId, drawFromBalance, contractIds }),
    [expenseType, amount, notes, branchId, distributorId, employeeId, customerId, drawFromBalance, contractIds],
  )

  useEffect(() => {
    if (open && !branchId && activeBranchId) {
      setBranchId(activeBranchId)
    }
  }, [open, branchId, activeBranchId])

  useProcedureDraft({
    id: PROCEDURE_DRAFT_IDS.expense,
    userId,
    titleAr: 'طلب مصروف',
    resumePath: '/expenses/new',
    snapshot: expenseDraftSnapshot,
    isMeaningful: Boolean(
      amount.trim() ||
        notes.trim() ||
        distributorId ||
        employeeId ||
        customerId ||
        contractIds.length > 0 ||
        expenseType !== 'petty_cash',
    ),
    enabled: open && !expense,
  })

  const editOptionsQuery = useQuery({
    queryKey: ['expense-edit-options', expense?.id, branchId, expenseType],
    queryFn: async () => {
      const { data } = await api.get<{
        branches: Branch[]; distributors: Distributor[]; employees: Employee[];
        contracts: ExpenseContract[]; blocked_contract_ids: number[];
      }>(`/review/expenses/${expense!.id}/edit-options`, { params: { branch_id: branchId || expense?.branch_id, expense_type: expenseType } })
      return data
    },
    enabled: open && Boolean(expense),
  })

  const branchesQuery = useQuery({
    queryKey: ['branches', 'expense-form'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', { params: { per_page: 100 } })
      return data.data ?? []
    },
    enabled: open && !expense,
  })

  const distributorsQuery = useQuery({
    queryKey: ['distributors', 'expense-form', branchId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Distributor>>('/distributors', {
        params: { per_page: 100, 'filter[branch_id]': branchId },
      })
      return data.data ?? []
    },
    enabled: open && !expense && expenseType === 'distributor_payout' && Boolean(branchId),
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'expense-form', branchId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 100, 'filter[branch_id]': branchId },
      })
      return data.data ?? []
    },
    enabled: open && !expense && (expenseType === 'employee_payout' || expenseType === 'employee_advance') && Boolean(branchId),
  })

  const contractsQuery = useQuery({
    queryKey: ['sales-invoices', 'expense-form', branchId],
    queryFn: async () => {
      const contracts: ExpenseContract[] = []
      let page = 1
      let lastPage: number
      do {
        const { data } = await api.get<PaginatedResponse<ExpenseContract>>('/sales-invoices', {
          params: { per_page: 100, page, 'filter[action_branch_id]': branchId },
        })
        contracts.push(...data.data)
        lastPage = data.last_page
        page += 1
      } while (page <= lastPage)
      return contracts
    },
    enabled: open && !expense && Boolean(branchId) && expenseType !== 'employee_advance',
  })

  const needsCustomer = expenseType === 'customer_reward_payout'
  const customersQuery = useQuery({
    queryKey: ['customers', 'expense-form', customerSearch],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Customer>>('/customers', {
        params: { per_page: 20, 'filter[name]': customerSearch || undefined },
      })
      return data.data ?? []
    },
    enabled: open && needsCustomer,
  })
  const rewardBalanceQuery = useQuery({
    queryKey: ['customers', customerId, 'referral-rewards'],
    queryFn: async () => (await api.get<CustomerReferralRewards>(`/customers/${customerId}/referral-rewards`)).data,
    enabled: open && needsCustomer && Boolean(customerId),
  })

  const commissionType = expenseType === 'distributor_payout' || expenseType === 'employee_payout'
  const commissionAvailability = useQuery({
    queryKey: ['expense-contract-commissions', branchId, expenseType],
    queryFn: async () => {
      const { data } = await api.get<{ blocked_contract_ids: number[] }>('/expense-requests/contract-commissions', {
        params: { branch_id: branchId, expense_type: expenseType },
      })
      return data.blocked_contract_ids
    },
    enabled: open && !expense && Boolean(branchId) && commissionType,
  })
  const availabilityReady = expense ? editOptionsQuery.isSuccess : commissionAvailability.isSuccess
  const contractRows = expense ? editOptionsQuery.data?.contracts : contractsQuery.data
  const contractLoading = expense ? editOptionsQuery.isPending : contractsQuery.isPending
  const contractError = expense ? editOptionsQuery.error : contractsQuery.error
  const blockedContractIds = new Set(commissionType ? (expense ? editOptionsQuery.data?.blocked_contract_ids : commissionAvailability.data) ?? [] : [])
  const hasBlockedSelection = contractIds.some((id) => blockedContractIds.has(id))

  const submitMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        branch_id: branchId,
        expense_type: expenseType,
        amount: Number(amount),
        notes: notes || null,
        distributor_id: expenseType === 'distributor_payout' ? distributorId || null : null,
        employee_id: expenseType === 'employee_payout' || expenseType === 'employee_advance' ? employeeId || null : null,
        customer_id: expenseType === 'customer_reward_payout' ? customerId || null : null,
        draw_from_customer_balance: expenseType === 'customer_reward_payout' && drawFromBalance,
        contract_ids: needsCustomer || expenseType === 'employee_advance' ? [] : contractIds,
      }
      const { data } = expense
        ? await api.put(`/review/expenses/${expense.id}`, payload)
        : await api.post('/expense-requests', payload)
      return data
    },
    onError: () => { if (expense) void editOptionsQuery.refetch(); else if (commissionType) void commissionAvailability.refetch() },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['expense-contract-commissions'] })
      void queryClient.invalidateQueries({ queryKey: ['review-expenses'] })
      if (expenseType === 'distributor_payout') {
        void queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
        void queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
        void queryClient.invalidateQueries({ queryKey: ['distributors'] })
        void queryClient.invalidateQueries({ queryKey: ['distributor'] })
      }
      void queryClient.invalidateQueries({ queryKey: ['expense-edit-options'] })
      void queryClient.invalidateQueries({ queryKey: ['my-expense-requests-today'] })
      void queryClient.invalidateQueries({ queryKey: ['daily-branch-reports'] })
      if (expenseType === 'employee_advance') {
        void queryClient.invalidateQueries({ queryKey: ['hrm', 'debts'] })
      }
      if (expense) void queryClient.invalidateQueries({ queryKey: ['review-expense', String(expense.id)] })
      if (!expense) useProcedureDraftStore.getState().clearDraft(PROCEDURE_DRAFT_IDS.expense, userId)
      setExpenseType('petty_cash')
      setAmount('')
      setNotes('')
      setDistributorId('')
      setEmployeeId('')
      setCustomerId('')
      setCustomerSearch('')
      setCustomerMenuOpen(false)
      setDrawFromBalance(false)
      setContractIds([])
      onSuccess?.()
    },
  })

  const needsDistributor = expenseType === 'distributor_payout'
  const needsEmployee = expenseType === 'employee_payout' || expenseType === 'employee_advance'
  const needsAdvance = expenseType === 'employee_advance'
  const needsContracts = !needsAdvance
  const availableReward = rewardBalanceQuery.data?.available_balance ?? 0
  const canSubmit =
    Boolean(branchId && amount) &&
    (!needsDistributor || Boolean(distributorId)) &&
    (!needsEmployee || Boolean(employeeId)) &&
    (!needsAdvance || Boolean(notes.trim())) &&
    (!needsCustomer || Boolean(customerId)) &&
    (!needsCustomer || !drawFromBalance || Number(amount) <= availableReward + 0.009) &&
    !hasBlockedSelection &&
    (!expense || editOptionsQuery.isSuccess) &&
    (!commissionType || availabilityReady) &&
    !submitMutation.isPending

  return (
    <Modal open={open} onClose={onClose} title={expense ? 'تعديل المصروف' : 'تسجيل مصروف'}>
      <div className="flex max-h-[calc(100dvh-10rem)] flex-col">
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pe-1">
          {expense && editOptionsQuery.isError && <p role="alert" className="text-sm text-error">{getErrorMessage(editOptionsQuery.error)} <button type="button" className="underline" onClick={() => void editOptionsQuery.refetch()}>إعادة المحاولة</button></p>}
          {expense && <p className="text-sm text-on-surface-variant">حفظ التعديلات يعيد المصروف للمراجعة.</p>}
          <div>
            <label className="mb-1 block text-sm">نوع المصروف</label>
            <select
              className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm"
              value={expenseType}
              onChange={(e) => {
                setExpenseType(e.target.value)
                setContractIds([])
                setDistributorId('')
                setEmployeeId('')
                setCustomerId('')
                setCustomerSearch('')
                setCustomerMenuOpen(false)
                setDrawFromBalance(false)
              }}
            >
              {expenseTypeOptions.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm">الفرع</label>
            <select
              className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value ? Number(e.target.value) : '')
                setContractIds([])
                setDistributorId('')
                setEmployeeId('')
              }}
            >
              <option value="">اختر الفرع</option>
              {(expense ? editOptionsQuery.data?.branches ?? [] : branchesQuery.data ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name_ar ?? b.name}
                </option>
              ))}
            </select>
          </div>
          {needsDistributor && (
            <div>
              <label className="mb-1 block text-sm">الموزع</label>
              <select
                className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm"
                value={distributorId}
                onChange={(e) => setDistributorId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">اختر الموزع</option>
                {(expense ? editOptionsQuery.data?.distributors ?? [] : distributorsQuery.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {distributorLabel(d)}
                  </option>
                ))}
              </select>
            </div>
          )}
          {needsCustomer && (
            <div className="space-y-2">
              <label htmlFor="expense-customer-search" className="mb-1 block text-sm">العميل</label>
              <div
                className="relative"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setCustomerMenuOpen(false)
                  }
                }}
              >
                <input
                  id="expense-customer-search"
                  role="combobox"
                  aria-expanded={customerMenuOpen}
                  aria-controls="expense-customer-options"
                  aria-autocomplete="list"
                  autoComplete="off"
                  className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm"
                  placeholder="ابحث باسم العميل"
                  value={customerSearch}
                  onFocus={() => setCustomerMenuOpen(true)}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value)
                    setCustomerId('')
                    setCustomerMenuOpen(true)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') setCustomerMenuOpen(false)
                  }}
                />
                {customerMenuOpen && (
                  <ul
                    id="expense-customer-options"
                    role="listbox"
                    className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-outline-variant bg-surface py-1 shadow-lg"
                  >
                    {customersQuery.isFetching && (
                      <li className="px-3 py-2 text-sm text-on-surface-variant">جاري البحث...</li>
                    )}
                    {!customersQuery.isFetching && (customersQuery.data ?? []).length === 0 && (
                      <li className="px-3 py-2 text-sm text-on-surface-variant">لا يوجد عميل مطابق</li>
                    )}
                    {(customersQuery.data ?? []).map((customer) => (
                      <li key={customer.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={customerId === customer.id}
                          className="w-full px-3 py-2 text-start text-sm hover:bg-surface-container"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setCustomerId(customer.id)
                            setCustomerSearch(customer.name)
                            setCustomerMenuOpen(false)
                          }}
                        >
                          {customer.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="text-sm text-on-surface-variant">
                الرصيد الصالح: {availableReward.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={drawFromBalance} onChange={(e) => setDrawFromBalance(e.target.checked)} />
                السحب من رصيد العميل؟
              </label>
            </div>
          )}
          {needsEmployee && (
            <div>
              <label className="mb-1 block text-sm">الموظف</label>
              <select
                className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value ? Number(e.target.value) : '')}
              >
                <option value="">اختر الموظف</option>
                {(expense ? editOptionsQuery.data?.employees ?? [] : employeesQuery.data ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {needsAdvance && (
            <p className="text-sm text-on-surface-variant">
              المبلغ يُخصم بالكامل من راتب الموظف آخر الشهر.
            </p>
          )}
          <div>
            <label className="mb-1 block text-sm">المبلغ</label>
            <NumericInput
              min={0}
              className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          {needsDistributor && (
            <p className="text-sm text-on-surface-variant">
              اختر العقود المستحق عنها العمولة. سيتم تسجيل مصدرها باسم الموزع المختار وتسجيل الصرف كمصروف دون تغيير رصيده.
            </p>
          )}
          {needsContracts && (
          <div>
            <details className="rounded-lg border border-outline-variant">
              <summary className="cursor-pointer px-3 py-2 text-sm">
                العقود المرتبطة بالمصروف ({contractIds.length})
              </summary>
              <div className="max-h-60 space-y-2 overflow-y-auto px-3 pb-3">
                {contractLoading && branchId && <p className="text-sm">جارٍ تحميل العقود...</p>}
                {contractError && (
                  <p role="alert" className="text-sm text-error">{getErrorMessage(contractError)}</p>
                )}
                {!branchId && <p className="text-sm">اختر الفرع أولاً</p>}
                {contractRows && contractRows.length === 0 && (
                  <p className="text-sm">لا توجد عقود لهذا الفرع</p>
                )}
                {commissionType && (expense ? editOptionsQuery.isFetching : commissionAvailability.isFetching) && <p className="text-sm">جارٍ التحقق من العمولات السابقة...</p>}
                {commissionType && (expense ? editOptionsQuery.isError : commissionAvailability.isError) && <p role="alert" className="text-sm text-error">{getErrorMessage(expense ? editOptionsQuery.error : commissionAvailability.error)}</p>}
                {hasBlockedSelection && <p role="alert" className="text-sm text-error">يوجد عقد مختار تم صرف عمولته. أزل اختياره قبل الحفظ.</p>}
                {(contractRows ?? []).map((contract) => (
                  <label key={contract.id} className={`flex items-center gap-2 text-sm ${blockedContractIds.has(contract.id) ? 'text-on-surface-variant' : ''}`}>
                    <input
                      type="checkbox"
                      checked={contractIds.includes(contract.id)}
                      disabled={!contractIds.includes(contract.id) && commissionType && (!availabilityReady || blockedContractIds.has(contract.id))}
                      onChange={(event) => setContractIds((ids) => event.target.checked
                        ? [...ids, contract.id]
                        : ids.filter((id) => id !== contract.id))}
                    />
                    <span>{contract.invoice_number} - {contract.customer?.name ?? 'بدون عميل'} - {contract.invoice_date?.slice(0, 10)}{blockedContractIds.has(contract.id) ? ' — سبق تسجيل عمولة من نفس النوع' : ''}</span>
                  </label>
                ))}
              </div>
            </details>
          </div>
          )}
          <div>
            <label className="mb-1 block text-sm">ملاحظات / السبب</label>
            <TextArea
              mode="arabic"
              className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {submitMutation.isError && (
            <p className="text-sm text-error">{getErrorMessage(submitMutation.error)}</p>
          )}
        </div>
        <div className="mt-3 flex shrink-0 justify-end gap-2 border-t border-outline-variant pt-3">
          <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={onClose}>
            إلغاء
          </button>
          <button
            type="button"
            className="rounded-lg bg-primary px-4 py-2 text-sm text-on-primary disabled:opacity-50"
            disabled={!canSubmit}
            onClick={() => submitMutation.mutate()}
          >
            {expense ? 'حفظ التعديلات' : 'تسجيل المصروف'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
