import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Employee, PaginatedResponse, SupportTask, SupportTaskStatus } from '../../../api/types'
import { userCanPerform, userHasPermission } from '../../../lib/access'
import { useAuthStore } from '../../../stores/authStore'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { PageHeader } from '../../../components/PageHeader'
import { StatusBadge } from '../../../components/StatusBadge'
import { formatDate } from '../../../lib/accounting'
import { formatDatetime12hDisplay } from '../../../lib/datetime12h'
import {
  SUPPORT_STATUS_LABELS,
  SUPPORT_STATUS_TRANSITIONS,
  addSupportTaskComment,
  assignSupportTask,
  installationDevicesFromTask,
  listSupportTaskComments,
  isInstallationTask,
  listSupportTasks,
  updateSupportTaskStatus,
} from '../api'
import { CompleteTaskModal } from '../components/CompleteTaskModal'

const STATUS_OPTIONS = Object.entries(SUPPORT_STATUS_LABELS) as [SupportTaskStatus, string][]

export function SupportTasksAdminPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canAssign = userHasPermission(user, 'support.assign_tasks')
  const canManageCases = userCanPerform(user, 'contract_cases.manage')
  const [statusFilter, setStatusFilter] = useState<SupportTaskStatus | ''>('')
  const [employeeFilter, setEmployeeFilter] = useState<number | ''>('')
  const [completeTask, setCompleteTask] = useState<SupportTask | null>(null)
  const [issueNotice, setIssueNotice] = useState('')
  const [commissionTask, setCommissionTask] = useState<SupportTask | null>(null)
  const [commissionReason, setCommissionReason] = useState('')
  const [commentTaskId, setCommentTaskId] = useState<number | null>(null)
  const [commentBody, setCommentBody] = useState('')

  const queryKey = ['support-tasks', 'admin', statusFilter, employeeFilter] as const

  const query = useQuery({
    queryKey,
    queryFn: () => listSupportTasks({ status: statusFilter, employee_id: employeeFilter }),
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'support'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 100, 'filter[status]': 'active' },
      })
      return data.data
    },
  })

  const commentsQuery = useQuery({
    queryKey: ['support-task-comments', commentTaskId],
    enabled: commentTaskId != null,
    queryFn: () => listSupportTaskComments(commentTaskId!),
  })

  const commentMutation = useMutation({
    mutationFn: () => addSupportTaskComment(commentTaskId!, commentBody.trim()),
    onSuccess: () => {
      setCommentBody('')
      void queryClient.invalidateQueries({ queryKey: ['support-task-comments', commentTaskId] })
    },
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['support-tasks', 'admin'] })

  const commissionMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      api.post(`/support/tasks/${id}/reverse-installation-commission`, { reason }),
    onSuccess: () => {
      setCommissionTask(null)
      setCommissionReason('')
      setIssueNotice('تم تسجيل عكس عمولة التركيب.')
      void invalidate()
      void queryClient.invalidateQueries({ queryKey: ['installments'] })
    },
  })

  const assignMutation = useMutation({
    mutationFn: ({ id, employeeId }: { id: number; employeeId: number }) =>
      assignSupportTask(id, employeeId),
    onSuccess: invalidate,
  })

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      executedAt,
      payload,
    }: {
      id: number
      status: SupportTaskStatus
      executedAt?: string
      payload?: { customerReceived?: boolean; items?: Array<{ product_unit_id: number; customer_received: boolean }>; resolutionNote?: string }
    }) => updateSupportTaskStatus(id, status, executedAt, payload),
    onSuccess: (task) => {
      invalidate()
      setCompleteTask(null)
      if (task.issuance_voucher) {
        setIssueNotice(
          `تم إنشاء إذن صرف ${task.issuance_voucher.voucher_number ?? ''} — ${formatDatetime12hDisplay(task.issuance_voucher.created_at)}`,
        )
      }
    },
  })

  const handleStatusClick = (task: SupportTask, status: SupportTaskStatus) => {
    if (status === 'completed') {
      setCompleteTask(task)
      return
    }
    statusMutation.mutate({ id: task.id, status })
  }

  const employees = employeesQuery.data ?? []
  const rows = query.data?.data ?? []
  const mutationError = assignMutation.error ?? statusMutation.error

  return (
    <div>
      <PageHeader title="إدارة مهام الدعم" subtitle="إسناد ومتابعة مهام تركيب أجهزة التتبع" />

      <div className="mb-md flex flex-wrap gap-sm">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as SupportTaskStatus | '')}
          className="rounded border border-outline-variant px-sm py-2 text-sm"
        >
          <option value="">كل الحالات</option>
          {STATUS_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          value={employeeFilter}
          onChange={(e) => setEmployeeFilter(e.target.value ? Number(e.target.value) : '')}
          className="rounded border border-outline-variant px-sm py-2 text-sm"
        >
          <option value="">كل الفنيين</option>
          {employees.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.name}
            </option>
          ))}
        </select>
      </div>

      {issueNotice && <p role="status" className="mb-sm text-sm text-secondary">{issueNotice}</p>}

      {commissionTask && (
        <form className="mb-md flex flex-col gap-sm rounded-lg border border-outline-variant p-sm" onSubmit={(event) => {
          event.preventDefault()
          if (commissionReason.trim()) commissionMutation.mutate({ id: commissionTask.id, reason: commissionReason.trim() })
        }}>
          <label className="flex flex-col gap-2 text-sm">
            سبب عكس عمولة تركيب العقد {commissionTask.invoice_number ?? '—'}
            <input className="rounded border border-outline-variant px-sm py-2" required maxLength={255} value={commissionReason} onChange={(event) => setCommissionReason(event.target.value)} />
          </label>
          {commissionMutation.error && <p role="alert" className="text-sm text-error">{getErrorMessage(commissionMutation.error)}</p>}
          <div className="flex gap-sm">
            <button type="submit" disabled={commissionMutation.isPending || !commissionReason.trim()} className="rounded bg-error px-sm py-2 text-sm text-on-error disabled:opacity-50">
              {commissionMutation.isPending ? 'جارٍ تسجيل العكس…' : 'تأكيد عكس العمولة'}
            </button>
            <button type="button" disabled={commissionMutation.isPending} onClick={() => setCommissionTask(null)} className="rounded border border-outline-variant px-sm py-2 text-sm">إغلاق</button>
          </div>
        </form>
      )}

      {mutationError && <p className="mb-sm text-sm text-error">{getErrorMessage(mutationError)}</p>}

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<SupportTask & Record<string, unknown>>
          data={rows as (SupportTask & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          pageSize={15}
          columns={[
            {
              key: 'invoice_number',
              header: 'العقد',
              render: (row) =>
                row.sales_invoice_id ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      to={`/contracts/${row.sales_invoice_id}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {row.invoice_number ?? `#${row.sales_invoice_id}`}
                    </Link>
                    {canManageCases && (
                      <Link
                        to={`/contracts/${row.sales_invoice_id}?tab=problems`}
                        className="rounded border border-outline-variant px-1.5 py-0.5 text-[11px] text-on-surface hover:bg-surface-container"
                      >
                        المشكلة / الاستبدال
                      </Link>
                    )}
                  </div>
                ) : (
                  row.invoice_number ?? '—'
                ),
            },
            { key: 'customer_name', header: 'العميل', render: (row) => row.customer_name ?? '—' },
            { key: 'serial_number', header: 'السيريال', render: (row) => row.serial_number ?? '—' },
            { key: 'vehicle_info', header: 'المركبة', render: (row) => row.vehicle_info ?? row.vehicle_type ?? '—' },
            {
              key: 'executed_at',
              header: 'تاريخ التنفيذ',
              render: (row) => (row.executed_at ? formatDate(row.executed_at) : '—'),
            },
            {
              key: 'status',
              header: 'الحالة',
              render: (row) => <StatusBadge status={row.status} label={SUPPORT_STATUS_LABELS[row.status]} />,
            },
            {
              key: 'employee_id',
              header: 'الفني',
              render: (row) => {
                const lockedContract =
                  row.sales_invoice?.contract_status === 'returned' ||
                  row.sales_invoice?.contract_status === 'cancelled'
                return (
                  <select
                    value={row.employee_id ?? ''}
                    onChange={(e) =>
                      e.target.value && assignMutation.mutate({ id: row.id, employeeId: Number(e.target.value) })
                    }
                    disabled={assignMutation.isPending || !canAssign || row.status === 'cancelled' || lockedContract}
                    className="rounded border border-outline-variant px-sm py-1.5 text-sm disabled:opacity-50"
                  >
                    <option value="">— إسناد —</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                )
              },
            },
            {
              key: 'actions',
              header: 'تغيير الحالة',
              render: (row) => {
                if (row.has_active_installation_commission) {
                  return <button type="button" className="rounded-lg border border-outline-variant px-sm py-1.5 text-sm" onClick={() => {
                    commissionMutation.reset()
                    setCommissionReason('')
                    setCommissionTask(row)
                  }}>عكس عمولة التركيب</button>
                }
                const lockedContract =
                  row.sales_invoice?.contract_status === 'returned' ||
                  row.sales_invoice?.contract_status === 'cancelled'
                const next =
                  row.status === 'cancelled' && lockedContract
                    ? []
                    : SUPPORT_STATUS_TRANSITIONS[row.status]
                return (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="rounded-lg border border-outline-variant px-sm py-1.5 text-sm hover:bg-surface-container"
                      onClick={() => setCommentTaskId(row.id)}
                    >
                      تعليقات
                    </button>
                    {next.map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => handleStatusClick(row, status)}
                        disabled={statusMutation.isPending}
                        className="rounded-lg border border-outline-variant px-sm py-1.5 text-sm hover:bg-surface-container"
                      >
                        {SUPPORT_STATUS_LABELS[status]}
                      </button>
                    ))}
                  </div>
                )
              },
            },
          ]}
        />
      </AsyncState>

      {commentTaskId != null && (
        <form
          className="mt-md rounded-lg border border-outline-variant p-sm"
          onSubmit={(event) => {
            event.preventDefault()
            if (commentBody.trim()) commentMutation.mutate()
          }}
        >
          <h3 className="mb-sm text-sm font-bold">تعليقات المهمة #{commentTaskId}</h3>
          <ul className="mb-sm space-y-1 text-sm">
            {(commentsQuery.data ?? []).map((comment) => (
              <li key={comment.id}>
                <span className="font-medium">{comment.author?.name ?? '—'}</span>: {comment.body}
              </li>
            ))}
            {commentsQuery.data?.length === 0 && <li className="text-on-surface-variant">لا تعليقات بعد</li>}
          </ul>
          <div className="flex flex-wrap gap-sm">
            <input
              className="min-w-[12rem] flex-1 rounded border border-outline-variant px-sm py-2 text-sm"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="أضف تعليقاً"
              maxLength={2000}
            />
            <button type="submit" disabled={commentMutation.isPending || !commentBody.trim()} className="rounded bg-primary px-sm py-2 text-sm text-on-primary disabled:opacity-50">
              إرسال
            </button>
            <button type="button" className="rounded border px-sm py-2 text-sm" onClick={() => { setCommentTaskId(null); setCommentBody('') }}>
              إغلاق
            </button>
          </div>
        </form>
      )}

      <CompleteTaskModal
        open={completeTask !== null}
        onClose={() => setCompleteTask(null)}
        isPending={statusMutation.isPending}
        askCustomerReceived={isInstallationTask(completeTask)}
        devices={installationDevicesFromTask(completeTask)}
        onConfirm={(executedAt, payload) => {
          if (!completeTask) return
          statusMutation.mutate({
            id: completeTask.id,
            status: 'completed',
            executedAt,
            payload,
          })
        }}
      />
    </div>
  )
}
