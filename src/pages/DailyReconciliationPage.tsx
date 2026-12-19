import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import { AsyncState } from '../components/AsyncState'
import { AppDatePicker } from '../components/AppDatePicker'
import { SalesPageShell } from '../components/SalesPageShell'
import { StatusBadge } from '../components/StatusBadge'
import { useBranchFilterOptions } from '../hooks/useBranchFilterOptions'
import { userHasPermission } from '../lib/access'
import { formatMoney } from '../lib/theme'
import { useAuthStore } from '../stores/authStore'

type Status = 'pending' | 'shortage' | 'surplus' | 'unbalanced' | 'balanced' | 'closed' | 'reopened'
interface Account { key: string; label: string; expected: string; actual: string | null; difference: string | null }
interface Payment { id: number; transaction_number: string; amount: string; payment_method: string; payment_source: string; paid_at: string; status: string; customer?: { name: string }; user?: { name: string }; sales_invoice?: { id: number; invoice_number: string } }
interface Expense { id: number; reference_number: string; expense_type: string; amount: string; paid_at: string; notes?: string; creator?: { name: string } }
interface Adjustment { id: number; employee_id: number; amount: string; reason: string; status: string }
interface Transfer { id: number; amount: string; type: 'debit' | 'credit'; account?: { name: string }; mapping?: { ref_no: string } }
interface Day {
  id: number | null; branch_id: number; financial_date: string; status: Status; balance_status: Status
  total_payments: string; total_expenses: string; approved_settlements: string
  expected_net: string; actual_net: string | null; difference: string | null
  accounts: Account[]; closed_at: string | null; closer?: { name: string } | null
  notes?: string | null; branch?: { name: string; name_ar?: string }
  pending_settlements: boolean; payments?: Payment[]; expenses?: Expense[]; adjustments?: Adjustment[]; transfers?: Transfer[]
}
interface ListResult { data: Day[]; summary: { total: number; pending: number; closed: number; shortages: string; surpluses: string } }

const labels: Record<Status, string> = { pending: 'بانتظار الإدخال', shortage: 'يوجد عجز', surplus: 'يوجد زيادة', unbalanced: 'حسابات غير متطابقة', balanced: 'جاهزة للإقفال', closed: 'مغلقة', reopened: 'أُعيد فتحها' }
const statusTone = (status: Status) => status === 'closed' || status === 'balanced' ? 'success' : status === 'shortage' ? 'error' : 'warning'
const money = (value: string | null) => value === null ? '—' : formatMoney(Number(value))
const expenseTypeLabels: Record<string, string> = {
  operating: 'تشغيل', petty_cash: 'نثرية', distributor_payout: 'صرف عمولة',
  employee_payout: 'صرف عمولة الموظف / نسبة تركيب خارجي', employee_advance: 'سلفة موظف',
  customer_reward_payout: 'صرف عمولة عميل',
}
const today = () => new Date().toLocaleDateString('en-CA')
const dayPath = (branchId: number, date: string) => `/review/daily-reconciliation/${branchId}/${date}`
const filterClass = 'w-full min-h-11 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-on-surface focus-visible:outline-2 focus-visible:outline-primary'

export function DailyReconciliationPage() {
  const branches = useBranchFilterOptions()
  const [branchId, setBranchId] = useState('')
  const [from, setFrom] = useState(() => { const date = new Date(); date.setDate(date.getDate() - 6); return date.toLocaleDateString('en-CA') })
  const [to, setTo] = useState(today)
  const [status, setStatus] = useState('')
  const rangeDays = from && to ? (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 : NaN
  const rangeError = !from || !to ? 'اختر تاريخ البداية والنهاية.'
    : rangeDays < 0 ? 'تاريخ البداية يجب أن يسبق تاريخ النهاية.'
    : rangeDays > 31 ? 'يمكن عرض فترة تصل إلى 32 يومًا. اختر فترة أقصر.' : ''
  const query = useQuery({
    queryKey: ['daily-reconciliations', branchId, from, to, status],
    enabled: !rangeError,
    queryFn: async () => (await api.get<ListResult>('/review/daily-reconciliations', { params: { branch_id: branchId || undefined, date_from: from, date_to: to, status: status || undefined } })).data,
  })
  const summary = query.data?.summary
  return <SalesPageShell title="مراجعة وإقفال اليومية المالية" subtitle="مطابقة المدفوعات والمصروفات لكل فرع وحساب">
    <div className="mb-md rounded-xl border border-outline-variant bg-surface-container-low p-md">
      <div className="mb-sm text-sm font-semibold text-on-surface">تصفية اليوميات</div>
      <div className="grid gap-md sm:grid-cols-2 xl:grid-cols-4">
        <label className="block text-sm font-medium text-on-surface-variant">من تاريخ<AppDatePicker value={from} onChange={setFrom} aria-label="من تاريخ" className={`${filterClass} mt-2`} /></label>
        <label className="block text-sm font-medium text-on-surface-variant">إلى تاريخ<AppDatePicker value={to} onChange={setTo} aria-label="إلى تاريخ" className={`${filterClass} mt-2`} /></label>
        <label className="block text-sm font-medium text-on-surface-variant">الفرع<select value={branchId} onChange={e => setBranchId(e.target.value)} className={`${filterClass} mt-2`}>{branches.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}</select></label>
        <label className="block text-sm font-medium text-on-surface-variant">الحالة<select value={status} onChange={e => setStatus(e.target.value)} className={`${filterClass} mt-2`}><option value="">كل الحالات</option>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      </div>
      {rangeError && <p role="alert" className="mt-sm text-sm text-error">{rangeError}</p>}
    </div>
    {!rangeError && <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
      {summary && <div className="mb-md grid gap-sm sm:grid-cols-2 xl:grid-cols-5">{[
        ['الأيام', summary.total], ['بانتظار المطابقة', summary.pending], ['مغلقة', summary.closed], ['العجز القائم', money(summary.shortages)], ['الزيادة القائمة', money(summary.surpluses)],
      ].map(([label, value]) => <div key={label} className="rounded-xl border border-outline-variant bg-surface p-md"><div className="text-sm text-on-surface-variant">{label}</div><div className="mt-1 text-xl font-bold">{value}</div></div>)}</div>}
      <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface shadow-sm">
        <table className="w-full min-w-[900px] text-right text-sm"><thead className="bg-surface-container-low"><tr>{['التاريخ', 'الفرع', 'المدفوعات', 'المصروفات', 'المتوقع', 'الفعلي', 'الفرق', 'الحالة', 'المراجع', 'الإقفال', ''].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>
          {query.data?.data.map(row => <tr key={`${row.branch_id}-${row.financial_date}`} className="border-t border-outline-variant hover:bg-surface-container-low"><td className="p-3 tabular-nums" dir="ltr">{row.financial_date}</td><td className="p-3 font-medium">{row.branch?.name_ar || row.branch?.name}</td><td className="p-3">{money(row.total_payments)}</td><td className="p-3">{money(row.total_expenses)}</td><td className="p-3">{money(row.expected_net)}</td><td className="p-3">{money(row.actual_net)}</td><td className="p-3">{money(row.difference)}</td><td className="p-3"><StatusBadge status={statusTone(row.status)} label={labels[row.status]} /></td><td className="p-3">{row.closer?.name || '—'}</td><td className="p-3">{row.closed_at ? new Date(row.closed_at).toLocaleString('ar-EG') : '—'}</td><td className="p-3"><Link className="font-semibold text-primary underline underline-offset-2" to={dayPath(row.branch_id, row.financial_date)}>التفاصيل</Link></td></tr>)}
          {!query.data?.data.length && <tr><td colSpan={11} className="p-xl text-center text-on-surface-variant">لا توجد يوميات ضمن الفلاتر</td></tr>}
        </tbody></table>
      </div>
    </AsyncState>}
  </SalesPageShell>
}

export function DailyReconciliationDetailPage() {
  const { branchId, date } = useParams<{ branchId: string; date: string }>()
  const client = useQueryClient()
  const user = useAuthStore(s => s.user)
  const endpoint = `/review/daily-reconciliations/${branchId}/${date}`
  const query = useQuery({ queryKey: ['daily-reconciliation', branchId, date], enabled: Boolean(branchId && date), queryFn: async () => (await api.get<Day>(endpoint)).data })
  const [balances, setBalances] = useState<Record<string, string>>({})
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('')
  const [employeeId, setEmployeeId] = useState('')
  const [adjustmentAmount, setAdjustmentAmount] = useState('')
  const [error, setError] = useState('')
  const [balancesDirty, setBalancesDirty] = useState(false)
  useEffect(() => {
    setBalancesDirty(false)
  }, [branchId, date])
  useEffect(() => {
    if (query.data && !balancesDirty) {
      setBalances(Object.fromEntries(query.data.accounts.map(a => [a.key, a.actual ?? ''])))
      setNotes(query.data.notes ?? '')
    }
  }, [query.data, balancesDirty])
  const refresh = () => { void client.invalidateQueries({ queryKey: ['daily-reconciliation', branchId, date] }); void client.invalidateQueries({ queryKey: ['daily-reconciliation-logs', branchId, date] }); void client.invalidateQueries({ queryKey: ['daily-reconciliations'] }) }
  const save = useMutation({ mutationFn: () => api.put(`${endpoint}/balances`, { balances: Object.entries(balances).map(([key, actual]) => ({ key, actual: actual === '' ? null : actual })) }), onSuccess: () => { setBalancesDirty(false); refresh() }, onError: e => setError(getErrorMessage(e)) })
  const close = useMutation({ mutationFn: () => api.post(`${endpoint}/close`, { notes }), onSuccess: refresh, onError: e => setError(getErrorMessage(e)) })
  const reopen = useMutation({ mutationFn: () => api.post(`${endpoint}/reopen`, { reason }), onSuccess: refresh, onError: e => setError(getErrorMessage(e)) })
  const addAdjustment = useMutation({ mutationFn: () => api.post(`${endpoint}/adjustments`, { employee_id: Number(employeeId), amount: adjustmentAmount, reason }), onSuccess: () => { setReason(''); setAdjustmentAmount(''); refresh() }, onError: e => setError(getErrorMessage(e)) })
  const approve = useMutation({ mutationFn: (id: number) => api.post(`/review/daily-reconciliation-adjustments/${id}/approve`), onSuccess: refresh, onError: e => setError(getErrorMessage(e)) })
  const employees = useQuery({ queryKey: ['daily-reconciliation-employees', branchId], enabled: Boolean(branchId && userHasPermission(user, 'review.daily_reconciliation.settle')), queryFn: async () => (await api.get<{ data: Array<{ id: number; name: string }> }>('/employees', { params: { 'filter[branch_id]': branchId, per_page: 100 } })).data.data })
  const logs = useQuery({ queryKey: ['daily-reconciliation-logs', branchId, date], enabled: Boolean(branchId && date && userHasPermission(user, 'review.daily_reconciliation.audit')), queryFn: async () => (await api.get<Array<{ id: number; action: string; created_at: string; reason?: string; user?: { name: string } }>>(`${endpoint}/logs`)).data })
  const day = query.data
  const returnUrl = dayPath(Number(branchId), date || '')
  const context = new URLSearchParams({ reconciliation_id: String(day?.id ?? ''), branch_id: branchId || '', financial_date: date || '', difference: String(Math.abs(Number(day?.difference ?? 0))), return_url: returnUrl })
  return <SalesPageShell title="تفاصيل اليومية المالية" subtitle={`${date || ''} · فرع #${branchId || ''}`} actions={<Link to="/review/daily-reconciliation" className="text-primary underline">عودة للقائمة</Link>}>
    <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
      {day && <div className="space-y-md">
        {error && <div role="alert" className="rounded-lg bg-error-container p-3 text-error">{error}</div>}
        <div className="flex items-center gap-3"><StatusBadge status={statusTone(day.status)} label={labels[day.status]} />{day.status === 'reopened' && <span>{labels[day.balance_status]}</span>}{day.closed_at && <span>أقفلها {day.closer?.name || '—'} في {new Date(day.closed_at).toLocaleString('ar-EG')}</span>}</div>
        <div className="grid gap-sm sm:grid-cols-2 xl:grid-cols-4">{[['إجمالي المدفوعات', day.total_payments], ['إجمالي المصروفات', day.total_expenses], ['صافي اليومية المتوقع', day.expected_net], ['صافي اليومية الفعلي', day.actual_net]].map(([label, value]) => <div key={label} className="rounded-xl border border-outline-variant bg-surface p-md"><div className="text-sm text-on-surface-variant">{label}</div><div className="mt-1 text-xl font-bold">{money(value)}</div></div>)}</div>
        <div className="rounded-xl border border-outline-variant bg-surface p-md"><h2 className="mb-sm font-bold">مطابقة الحسابات · الفرق {money(day.difference)}</h2><div className="space-y-sm">{day.accounts.map(account => <div key={account.key} className="grid items-center gap-sm border-t border-outline-variant pt-sm sm:grid-cols-4"><strong>{account.label}</strong><span>المتوقع: {money(account.expected)}</span><label>الفعلي<input type="number" step="0.01" value={balances[account.key] ?? ''} disabled={day.status === 'closed' || !userHasPermission(user, 'review.daily_reconciliation.enter_balances')} onChange={e => { setBalances({ ...balances, [account.key]: e.target.value }); setBalancesDirty(true) }} className="ms-2 w-32 rounded border p-2" /></label><span>الفرق: {money(account.difference)}</span></div>)}</div>{day.status !== 'closed' && userHasPermission(user, 'review.daily_reconciliation.enter_balances') && <button type="button" disabled={save.isPending || !balancesDirty} onClick={() => { setError(''); save.mutate() }} className="mt-md rounded-lg bg-primary px-4 py-2 text-on-primary">حفظ الأرصدة الفعلية</button>}</div>
        {day.status !== 'closed' && day.balance_status === 'shortage' && <div className="rounded-xl border border-error/40 bg-error-container/20 p-md"><h2 className="font-bold">يوجد عجز في اليومية</h2><p>العجز: {money(String(Math.abs(Number(day.difference))))}</p>{date === today() && userHasPermission(user, 'expenses.submit') && <Link to={`/expenses/new?${context}`} className="text-primary underline">إضافة مصروف</Link>}{date !== today() && <p className="text-sm">إضافة مصروف جديد تُسجّل بتاريخ اليوم الحالي؛ راجع الحركات التاريخية مع المسؤول المالي.</p>}{userHasPermission(user, 'review.daily_reconciliation.settle') && <div className="mt-sm flex flex-wrap gap-sm"><select value={employeeId} onChange={e => setEmployeeId(e.target.value)} className="rounded border p-2"><option value="">اختر الموظف</option>{employees.data?.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select><input type="number" step="0.01" min="0.01" placeholder="مبلغ التسوية" value={adjustmentAmount} onChange={e => setAdjustmentAmount(e.target.value)} className="rounded border p-2" /><input placeholder="سبب التسوية" value={reason} onChange={e => setReason(e.target.value)} className="rounded border p-2" /><button type="button" disabled={!employeeId || !adjustmentAmount || !reason || addAdjustment.isPending} onClick={() => addAdjustment.mutate()} className="rounded bg-primary px-3 py-2 text-on-primary">تحميل العجز على موظف</button></div>}</div>}
        {day.status !== 'closed' && day.balance_status === 'surplus' && <div className="rounded-xl border border-orange-400 bg-orange-50 p-md"><h2 className="font-bold">يوجد زيادة في اليومية</h2><p>الزيادة: {money(day.difference)}</p>{date === today() ? <div className="mt-sm flex flex-wrap gap-md">{[['تعاقد جديد', '/pos', 'sales.pos.new'], ['تجديد اشتراك', '/pos?contract_kind=subscription_renewal', 'sales.pos.new'], ['نقل ملكية', '/pos?contract_kind=ownership_transfer', 'sales.pos.new'], ['خدمات مجمعة', '/pos/services', 'sales.pos.services'], ['تحصيل قسط', '/installments', 'installments.collect']].filter(([, , permission]) => userHasPermission(user, permission)).map(([label, path]) => <Link key={label} to={`${path}${path.includes('?') ? '&' : '?'}${context}`} className="text-primary underline">{label}</Link>)}</div> : <p className="text-sm">عمليات البيع والتحصيل الجديدة تُسجّل بتاريخ اليوم الحالي؛ راجع الحركات التاريخية مع المسؤول المالي.</p>}</div>}
        {!!day.adjustments?.length && <div className="rounded-xl border border-outline-variant bg-surface p-md"><h2 className="font-bold">تسويات الموظفين</h2>{day.adjustments.map(item => <div key={item.id} className="flex flex-wrap items-center gap-sm border-b p-2"><span>موظف #{item.employee_id} · {money(item.amount)} · {item.reason} · {item.status === 'approved' ? 'معتمدة' : 'بانتظار الاعتماد'}</span>{item.status === 'pending' && userHasPermission(user, 'review.daily_reconciliation.approve_settlement') && <button type="button" onClick={() => approve.mutate(item.id)} className="text-primary underline">اعتماد</button>}</div>)}</div>}
        {day.status !== 'closed' && day.balance_status === 'balanced' && userHasPermission(user, 'review.daily_reconciliation.close') && <div className="rounded-xl border border-green-400 bg-green-50 p-md"><h2 className="font-bold">اليومية متطابقة وجاهزة للإقفال</h2><textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="ملاحظات المراجعة" className="my-sm block w-full rounded border p-2" /><button type="button" disabled={close.isPending} onClick={() => { if (window.confirm('تأكيد إقفال اليومية المالية؟')) close.mutate() }} className="rounded bg-primary px-4 py-2 text-on-primary">تأكيد وإقفال اليومية</button></div>}
        {day.status === 'closed' && userHasPermission(user, 'review.daily_reconciliation.reopen') && <div className="rounded-xl border p-md"><input value={reason} onChange={e => setReason(e.target.value)} placeholder="سبب إعادة الفتح" className="rounded border p-2" /><button type="button" disabled={!reason || reopen.isPending} onClick={() => { if (window.confirm('إعادة فتح اليومية؟')) reopen.mutate() }} className="ms-2 text-primary underline">إعادة الفتح</button></div>}
        <details className="rounded-xl border p-md"><summary className="cursor-pointer font-bold">المدفوعات ({day.payments?.length ?? 0})</summary><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-right text-sm"><thead><tr>{['المرجع', 'العقد', 'العميل', 'المصدر', 'المبلغ', 'الطريقة', 'الموظف', 'التاريخ'].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{day.payments?.map(p => <tr key={p.id} className="border-t"><td className="p-2"><Link to={`/payments/${p.id}/receipt`} className="text-primary underline">{p.transaction_number}</Link></td><td className="p-2">{p.sales_invoice && <Link to={`/invoices/${p.sales_invoice.id}`} className="text-primary underline">{p.sales_invoice.invoice_number}</Link>}</td><td className="p-2">{p.customer?.name}</td><td className="p-2">{p.payment_source}</td><td className="p-2">{money(p.amount)}</td><td className="p-2">{p.payment_method}</td><td className="p-2">{p.user?.name}</td><td className="p-2">{new Date(p.paid_at).toLocaleString('ar-EG')}</td></tr>)}</tbody></table></div></details>
        <details className="rounded-xl border p-md"><summary className="cursor-pointer font-bold">المصروفات ({day.expenses?.length ?? 0})</summary><div className="overflow-x-auto"><table className="w-full min-w-[550px] text-right text-sm"><thead><tr>{['المرجع', 'النوع', 'المبلغ', 'الموظف', 'التاريخ', 'ملاحظات'].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{day.expenses?.map(e => <tr key={e.id} className="border-t"><td className="p-2"><Link to={`/review/expenses/${e.id}`} className="text-primary underline">{e.reference_number || `#${e.id}`}</Link></td><td className="p-2">{expenseTypeLabels[e.expense_type] ?? e.expense_type}</td><td className="p-2">{money(e.amount)}</td><td className="p-2">{e.creator?.name}</td><td className="p-2">{new Date(e.paid_at).toLocaleString('ar-EG')}</td><td className="p-2">{e.notes}</td></tr>)}</tbody></table></div></details>
        {!!day.transfers?.length && <details className="rounded-xl border p-md"><summary className="cursor-pointer font-bold">التحويلات بين الحسابات ({day.transfers.length})</summary>{day.transfers.map(t => <div key={t.id} className="border-b p-2">{t.mapping?.ref_no || `#${t.id}`} · {t.account?.name} · {t.type === 'debit' ? 'وارد' : 'صادر'} · {money(t.amount)}</div>)}</details>}
        {logs.data && <details className="rounded-xl border p-md"><summary className="cursor-pointer font-bold">سجل التدقيق</summary>{logs.data.map(log => <div key={log.id} className="border-b p-2">{log.action} · {log.user?.name || '—'} · {new Date(log.created_at).toLocaleString('ar-EG')} · {log.reason}</div>)}</details>}
      </div>}
    </AsyncState>
  </SalesPageShell>
}
