import { AppDatePicker } from '../../../components/AppDatePicker'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Employee, HrmLeave, HrmLeaveType, PaginatedResponse } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { FilterBar } from '../../../components/FilterBar'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { TextArea } from '../../../components/ui/TextArea'
import { EmployeeSearchSelect } from '../components/EmployeeSearchSelect'
import {
  calculateDeductionDays,
  calculateInclusiveLeaveDays,
  hrmLeaveStatusLabel,
  hrmLeaveTypeLabel,
} from '../lib/labels'
import { userCanPerform } from '../../../lib/access'
import { useAuthStore } from '../../../stores/authStore'

type LeaveRow = HrmLeave & Record<string, unknown>

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'

function resolveUserSummary(
  relation?: { id: number; name: string } | null,
  field?: number | { id: number; name: string } | null,
): { id: number; name: string } | null {
  if (relation && typeof relation === 'object' && relation.name) return relation
  if (field && typeof field === 'object' && field.name) return field
  return null
}

function formatAuditTime(value?: string | null): string {
  if (!value) return ''
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return value
  }
}

export function HrmLeavesPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canApproveLeave = userCanPerform(user, 'hrm.leave.approve')
  const canCancelLeave = userCanPerform(user, 'hrm.leave.cancel')
  const [statusFilter, setStatusFilter] = useState('pending')
  const [successToast, setSuccessToast] = useState('')
  const [actionError, setActionError] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [rejectTarget, setRejectTarget] = useState<HrmLeave | null>(null)
  const [rejectNote, setRejectNote] = useState('')
  const [cancelTarget, setCancelTarget] = useState<HrmLeave | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [form, setForm] = useState({
    employee_id: '' as number | '',
    hrm_leave_type_id: '' as number | '',
    start_date: '',
    end_date: '',
    reason: '',
  })

  const query = useQuery({
    queryKey: ['hrm', 'leaves', statusFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 50,
        include: 'employee,leaveType,changedBy,cancelledBy,creator',
      }
      if (statusFilter) params['filter[status]'] = statusFilter
      const { data } = await api.get<PaginatedResponse<HrmLeave>>('/hrm/leaves', { params })
      return data.data
    },
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'leaves'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', { params: { per_page: 200, include: 'branch' } })
      return data.data
    },
    enabled: createOpen,
  })

  const leaveTypesQuery = useQuery({
    queryKey: ['hrm', 'leave-types', 'leaves-form-active'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<HrmLeaveType>>('/hrm/leave-types', {
        params: { per_page: 50, 'filter[is_active]': 1 },
      })
      return data.data.filter((t) => t.is_active !== false)
    },
    enabled: createOpen,
  })

  const actionMutation = useMutation({
    mutationFn: async ({
      id,
      action,
      note,
    }: {
      id: number
      action: 'approve' | 'reject' | 'cancel'
      note?: string
    }) => {
      const payload = action === 'cancel'
        ? { cancellation_reason: note || undefined }
        : { status_note: note || undefined }
      const { data } = await api.post<HrmLeave>(`/hrm/leaves/${id}/${action}`, payload)
      return data
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setActionError('')
      setRejectTarget(null)
      setRejectNote('')
      setCancelTarget(null)
      setCancelReason('')
      setSuccessToast(
        vars.action === 'approve'
          ? 'تم اعتماد الإجازة وتطبيق أيام الخصم'
          : vars.action === 'reject'
            ? 'تم رفض طلب الإجازة'
            : 'تم إلغاء الإجازة المعتمدة وعكس الخصم',
      )
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const createMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<HrmLeave>('/hrm/leaves', {
        employee_id: Number(form.employee_id),
        hrm_leave_type_id: Number(form.hrm_leave_type_id),
        start_date: form.start_date,
        end_date: form.end_date,
        reason: form.reason || undefined,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setCreateOpen(false)
      setActionError('')
      setForm({ employee_id: '', hrm_leave_type_id: '', start_date: '', end_date: '', reason: '' })
      setSuccessToast('تم تقديم طلب الإجازة بانتظار الموافقة')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const rows = query.data ?? []

  const selectedType = (leaveTypesQuery.data ?? []).find((t) => t.id === Number(form.hrm_leave_type_id))
  const previewDays = calculateInclusiveLeaveDays(form.start_date, form.end_date)
  const previewMultiplier = selectedType ? Number(selectedType.deduction_multiplier ?? 0) : null
  const previewDeductionDays =
    previewMultiplier !== null ? calculateDeductionDays(previewDays, previewMultiplier) : null

  const isZeroMultiplierSelected = previewMultiplier !== null && Math.abs(previewMultiplier) < 0.0001
  const quotaQuery = useQuery({
    queryKey: ['hrm', 'zero-multiplier-quota', form.employee_id, form.start_date, form.end_date],
    enabled: createOpen && Boolean(form.employee_id) && isZeroMultiplierSelected,
    queryFn: async () => {
      const params: Record<string, string> = {}
      if (form.start_date && form.end_date) {
        params.start_date = form.start_date
        params.end_date = form.end_date
      }
      const { data } = await api.get<{
        limit: number
        period_definition: string
        periods: Array<{
          period_start: string
          period_end: string
          used: number
          remaining: number
          requested: number
          would_exceed: boolean
        }>
      }>(`/hrm/employees/${form.employee_id}/zero-multiplier-quota`, { params })
      return data
    },
  })

  return (
    <div>
      <PageHeader
        title="الإجازات"
        subtitle="مراجعة طلبات الإجازة واعتمادها أو رفضها"
        actions={
          <button
            type="button"
            data-tour="leaves-create-btn"
            onClick={() => setCreateOpen(true)}
            className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
          >
            <Icon name="add" size={18} /> طلب إجازة
          </button>
        }
      />

      {successToast && <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />}
      {actionError && <p className="mb-md text-sm text-error">{actionError}</p>}

      <div data-tour="leaves-filters">
      <FilterBar
        selects={[
          {
            id: 'status',
            label: 'الحالة',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: '', label: 'الكل' },
              { value: 'pending', label: 'بانتظار الموافقة' },
              { value: 'approved', label: 'معتمدة' },
              { value: 'rejected', label: 'مرفوضة' },
              { value: 'cancelled', label: 'ملغاة' },
            ],
          },
        ]}
        showClear={Boolean(statusFilter)}
        onClear={() => setStatusFilter('')}
      />
      </div>

      <div data-tour="leaves-table">
      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<LeaveRow>
          data={rows as LeaveRow[]}
          keyExtractor={(row) => row.id}
          pageSize={10}
          emptyMessage="لا توجد طلبات إجازة"
          columns={[
            { key: 'ref_no', header: 'المرجع', render: (row) => row.ref_no || `#${row.id}` },
            {
              key: 'employee',
              header: 'الموظف',
              render: (row) => (row.employee as Employee | undefined)?.name ?? '—',
            },
            {
              key: 'leaveType',
              header: 'النوع',
              render: (row) => hrmLeaveTypeLabel(row.leaveType, row.leave_type_name_snapshot),
            },
            { key: 'start_date', header: 'من', render: (row) => String(row.start_date).slice(0, 10) },
            { key: 'end_date', header: 'إلى', render: (row) => String(row.end_date).slice(0, 10) },
            {
              key: 'days',
              header: 'الأيام',
              className: 'tabular-nums',
              render: (row) => row.leave_days ?? calculateInclusiveLeaveDays(row.start_date, row.end_date),
            },
            {
              key: 'multiplier',
              header: 'المعامل',
              className: 'tabular-nums',
              render: (row) => {
                const m = row.deduction_multiplier_snapshot ?? row.leaveType?.deduction_multiplier
                return m !== undefined && m !== null ? `${Number(m)}` : '—'
              },
            },
            {
              key: 'deduction_days',
              header: 'أيام الخصم',
              className: 'tabular-nums',
              render: (row) => {
                if (row.status === 'approved') {
                  return <span className="font-bold text-error">{Number(row.deduction_days ?? 0)}</span>
                }
                if (row.status === 'pending') {
                  const expected = row.expected_deduction_days ?? calculateDeductionDays(
                    row.leave_days ?? calculateInclusiveLeaveDays(row.start_date, row.end_date),
                    Number(row.deduction_multiplier_snapshot ?? row.leaveType?.deduction_multiplier ?? 0),
                  )
                  return (
                    <span className="text-xs text-on-surface-variant" title="يُطبق بعد الاعتماد فقط">
                      0 (عند الاعتماد: {Number(expected)})
                    </span>
                  )
                }
                return <span className="text-xs text-on-surface-variant">0</span>
              },
            },
            {
              key: 'status',
              header: 'الحالة',
              render: (row) => {
                const actor = resolveUserSummary(row.changedBy, row.changed_by)
                const canceller = resolveUserSummary(row.cancelledBy, row.cancelled_by)
                return (
                  <div className="flex flex-col gap-0.5">
                    <StatusBadge
                      status={String(row.status)}
                      label={hrmLeaveStatusLabel(String(row.status))}
                    />
                    {row.status === 'approved' && actor && (
                      <span className="text-[11px] text-on-surface-variant">
                        {actor.name}{row.changed_at ? ` · ${formatAuditTime(row.changed_at)}` : ''}
                      </span>
                    )}
                    {row.status === 'rejected' && actor && (
                      <span className="text-[11px] text-on-surface-variant">
                        {actor.name}{row.changed_at ? ` · ${formatAuditTime(row.changed_at)}` : ''}
                        {row.status_note ? ` — ${row.status_note}` : ''}
                      </span>
                    )}
                    {row.status === 'cancelled' && canceller && (
                      <span className="text-[11px] text-on-surface-variant">
                        {canceller.name}{row.cancelled_at ? ` · ${formatAuditTime(row.cancelled_at)}` : ''}
                        {row.cancellation_reason ? ` — ${row.cancellation_reason}` : ''}
                      </span>
                    )}
                  </div>
                )
              },
            },
            {
              key: 'actions',
              header: 'إجراءات',
              render: (row) => {
                const emp = row.employee as Employee | undefined
                const isOwnRequest = emp?.user_id !== undefined && emp?.user_id !== null && user?.id !== undefined && Number(emp.user_id) === Number(user.id)

                if (row.status === 'pending') {
                  if (!canApproveLeave) return '—'
                  if (isOwnRequest) {
                    return <span className="text-xs text-on-surface-variant">طلبك (يتطلب اعتماد آخر)</span>
                  }
                  return (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actionMutation.isPending}
                        onClick={() => actionMutation.mutate({ id: row.id, action: 'approve' })}
                        className="text-sm font-medium text-secondary hover:underline disabled:opacity-50"
                      >
                        اعتماد
                      </button>
                      <button
                        type="button"
                        disabled={actionMutation.isPending}
                        onClick={() => { setRejectTarget(row); setRejectNote('') }}
                        className="text-sm font-medium text-error hover:underline disabled:opacity-50"
                      >
                        رفض
                      </button>
                    </div>
                  )
                }

                if (row.status === 'approved' && canCancelLeave) {
                  return (
                    <button
                      type="button"
                      disabled={actionMutation.isPending}
                      onClick={() => { setCancelTarget(row); setCancelReason('') }}
                      className="text-sm font-medium text-error hover:underline disabled:opacity-50"
                    >
                      إلغاء
                    </button>
                  )
                }

                return '—'
              },
            },
          ]}
        />
      </AsyncState>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="طلب إجازة جديد">
        <form onSubmit={(e) => { e.preventDefault(); createMutation.mutate() }} className="space-y-sm">
          <EmployeeSearchSelect
            employees={employeesQuery.data ?? []}
            value={form.employee_id}
            onChange={(id) => setForm({ ...form, employee_id: id })}
            placeholder="اختر الموظف (بحث بالاسم، الكود، الهاتف، الفرع)"
            ariaLabel="الموظف"
            required
          />
          <select
            value={form.hrm_leave_type_id}
            onChange={(e) => setForm({ ...form, hrm_leave_type_id: Number(e.target.value) })}
            required
            className={inputClass}
          >
            <option value="">نوع الإجازة</option>
            {(leaveTypesQuery.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.leave_type} (معامل {t.deduction_multiplier})
              </option>
            ))}
          </select>
          <AppDatePicker
            value={form.start_date}
            onChange={(e) => setForm({ ...form, start_date: e, end_date: form.end_date || e })}
            required
            className={inputClass}
          />
          <AppDatePicker
            min={form.start_date || undefined}
            value={form.end_date}
            onChange={(e) => setForm({ ...form, end_date: e })}
            required
            className={inputClass}
          />

          {previewDays > 0 && previewMultiplier !== null && previewDeductionDays !== null && (
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-outline-variant bg-surface-container-low p-sm text-center text-xs">
              <div>
                <p className="text-on-surface-variant">عدد الأيام</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-on-surface">{previewDays}</p>
              </div>
              <div>
                <p className="text-on-surface-variant">المعامل</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-on-surface">{previewMultiplier}</p>
              </div>
              <div>
                <p className="text-on-surface-variant">أيام الخصم</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-error">{previewDeductionDays}</p>
              </div>
            </div>
          )}

          {isZeroMultiplierSelected && quotaQuery.data && (
            <div className="space-y-1 rounded-lg border border-outline-variant bg-surface-container-lowest p-sm text-xs">
              <p className="font-bold text-on-surface">
                حد إجازات المعامل 0 ({quotaQuery.data.limit} أيام لكل فترة مرتب)
              </p>
              {quotaQuery.data.periods.map((p) => (
                <div
                  key={`${p.period_start}-${p.period_end}`}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded px-2 py-1 ${
                    p.would_exceed ? 'bg-error/10 text-error font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  <span dir="ltr">{p.period_start} → {p.period_end}</span>
                  <span>
                    مستخدم/محجوز: {p.used} · متبقي: {p.remaining}
                    {p.requested > 0 ? ` · مطلوب: ${p.requested}` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}

          <TextArea
            mode="arabic"
            placeholder="السبب"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            className={inputClass}
            rows={2}
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary disabled:opacity-50"
          >
            تقديم
          </button>
        </form>
      </Modal>

      <Modal open={rejectTarget !== null} onClose={() => setRejectTarget(null)} title="رفض طلب الإجازة">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (rejectTarget) actionMutation.mutate({ id: rejectTarget.id, action: 'reject', note: rejectNote })
          }}
          className="space-y-sm"
        >
          <p className="text-sm text-on-surface-variant">
            لن يُطبق أي خصم عند رفض هذا الطلب.
          </p>
          <TextArea
            mode="arabic"
            placeholder="سبب الرفض (اختياري)"
            value={rejectNote}
            onChange={(e) => setRejectNote(e.target.value)}
            className={inputClass}
            rows={2}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={actionMutation.isPending}
              className="rounded-lg bg-error px-md py-2 text-sm font-bold text-on-error disabled:opacity-50"
            >
              تأكيد الرفض
            </button>
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-outline-variant px-md py-2 text-sm font-medium"
            >
              رجوع
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={cancelTarget !== null} onClose={() => setCancelTarget(null)} title="إلغاء طلب إجازة معتمد">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (cancelTarget) actionMutation.mutate({ id: cancelTarget.id, action: 'cancel', note: cancelReason })
          }}
          className="space-y-sm"
        >
          <p className="text-sm text-on-surface-variant">
            سيتم إلغاء الطلب وعكس أيام الخصم المطبقة ({Number(cancelTarget?.deduction_days ?? 0)} يوم) في سجل التدقيق.
          </p>
          <TextArea
            mode="arabic"
            placeholder="سبب الإلغاء (اختياري)"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className={inputClass}
            rows={2}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={actionMutation.isPending}
              className="rounded-lg bg-error px-md py-2 text-sm font-bold text-on-error disabled:opacity-50"
            >
              تأكيد الإلغاء
            </button>
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="rounded-lg border border-outline-variant px-md py-2 text-sm font-medium"
            >
              رجوع
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
