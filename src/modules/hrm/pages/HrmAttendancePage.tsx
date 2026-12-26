import { AppDatePicker } from '../../../components/AppDatePicker'
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Employee, HrmAttendance, PaginatedResponse } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { FilterBar } from '../../../components/FilterBar'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { formatDate, formatTime24 } from '../../../lib/format'
import { toTime24 } from '../lib/shiftTime'

type AttendanceRow = HrmAttendance & Record<string, unknown>

interface AttendanceContextResponse {
  timezone: string
  server_now_utc: string
  server_now_local: string // YYYY-MM-DDTHH:mm in Africa/Cairo
  employee: {
    id: number
    name: string
    employee_code: string
    branch_id: number | null
    branch_name: string | null
  } | null
  evaluation: {
    can_clock_in: boolean
    valid_shift_id: number | null
    valid_shift_name: string | null
    reason: string
    local_time: string
    date: string
    timezone: string
    assigned_shifts: Array<{
      id: number
      shift_id: number
      name: string
      type: string
      start_time: string | null
      end_time: string | null
      holidays: string[]
      is_allowed_auto_clockout: boolean
      auto_clockout_time: string | null
      start_date: string
      end_date: string | null
      is_active_on_date: boolean
    }>
  } | null
  open_session: {
    id: number
    date: string | null
    clock_in_time: string | null
    clock_in_local: string | null
    shift_name: string | null
    branch_name: string | null
  } | null
}

const WEEKDAY_LABELS: Record<string, string> = {
  saturday: 'السبت',
  sunday: 'الأحد',
  monday: 'الاثنين',
  tuesday: 'الثلاثاء',
  wednesday: 'الأربعاء',
  thursday: 'الخميس',
  friday: 'الجمعة',
}

const ALL_WEEKDAYS = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday']

function workingDaysSummary(holidays: string[]): string {
  const work = ALL_WEEKDAYS.filter((d) => !holidays.includes(d))
  if (work.length === 7) return 'كل الأيام'
  return work.map((d) => WEEKDAY_LABELS[d] ?? d).join('، ')
}

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm bg-surface-container-lowest'

function attendanceSource(row: HrmAttendance): string {
  const note = row.clock_in_note ?? ''
  if (note.startsWith('zk')) return 'بصمة ZK'
  return 'يدوي'
}

/** Convert ISO UTC timestamp to Africa/Cairo wall-clock YYYY-MM-DDTHH:mm (zero double shift). */
function utcIsoToCairoLocalInput(value?: string | null): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? '00'
  const hour = get('hour') === '24' ? '00' : get('hour')
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`
}

/** Format wall-clock YYYY-MM-DDTHH:mm as "YYYY-MM-DD HH:mm" (sent naive so backend interprets as Cairo ONCE). */
function toCairoWallClockPayload(value: string): string | undefined {
  if (!value) return undefined
  const [datePart = '', timePart = ''] = value.split('T')
  const normalizedTime = toTime24(timePart)
  if (!datePart || !normalizedTime || !/^\d{2}:\d{2}$/.test(normalizedTime)) return undefined
  return `${datePart} ${normalizedTime}`
}

export function HrmAttendancePage() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | ''>('')
  const [chosenDateTime, setChosenDateTime] = useState('') // YYYY-MM-DDTHH:mm (Africa/Cairo)
  const [serverDefaultDateTime, setServerDefaultDateTime] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [successToast, setSuccessToast] = useState('')
  const [actionError, setActionError] = useState('')
  const [editRow, setEditRow] = useState<HrmAttendance | null>(null)
  const [editForm, setEditForm] = useState({ clock_in_time: '', clock_out_time: '', manual_correction_reason: '' })
  const [editError, setEditError] = useState('')

  const employeesQuery = useQuery({
    queryKey: ['employees', 'hrm-attendance'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 100, 'filter[status]': 'active' },
      })
      return data.data
    },
  })

  // Fresh server Africa/Cairo time & live shift evaluation preview
  const contextQuery = useQuery({
    queryKey: ['hrm', 'attendance', 'context', selectedEmployeeId, chosenDateTime],
    queryFn: async () => {
      const params: Record<string, string | number> = {}
      if (selectedEmployeeId) params.employee_id = selectedEmployeeId
      const wallAt = toCairoWallClockPayload(chosenDateTime)
      if (wallAt) params.at = wallAt
      const { data } = await api.get<AttendanceContextResponse>('/hrm/attendance/context', { params })
      // Initialize default time from fresh server Cairo time only when empty
      if (!chosenDateTime && data.server_now_local) {
        setChosenDateTime(data.server_now_local)
        setServerDefaultDateTime(data.server_now_local)
      }
      return data
    },
    staleTime: 0,
  })

  const query = useQuery({
    queryKey: ['hrm', 'attendance', statusFilter, employeeFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 50,
        include: 'employee,shift,clockInBranch,clockOutBranch',
      }
      if (statusFilter) params['filter[status]'] = statusFilter
      if (employeeFilter) params['filter[employee_id]'] = employeeFilter

      const { data } = await api.get<PaginatedResponse<HrmAttendance>>('/hrm/attendance', { params })
      return data.data
    },
  })

  const handleEmployeeSelect = async (nextId: number | '') => {
    setSelectedEmployeeId(nextId)
    setActionError('')
    setOverrideReason('')
    // Always fetch fresh server Africa/Cairo time when choosing an employee!
    try {
      const params: Record<string, string | number> = {}
      if (nextId) params.employee_id = nextId
      const { data } = await api.get<AttendanceContextResponse>('/hrm/attendance/context', { params })
      setChosenDateTime(data.server_now_local)
      setServerDefaultDateTime(data.server_now_local)
    } catch {
      // Keep existing value if context refresh fails
    }
  }

  const chosenDatePart = chosenDateTime.split('T')[0] ?? ''
  const chosenTimePart = chosenDateTime.split('T')[1] ?? ''
  const isTimeOverridden = Boolean(
    serverDefaultDateTime && chosenDateTime && chosenDateTime !== serverDefaultDateTime,
  )

  const selectedOpenSession = useMemo(() => {
    if (contextQuery.data?.open_session) return contextQuery.data.open_session
    if (!selectedEmployeeId) return null
    const row = (query.data ?? []).find(
      (r) => r.employee_id === selectedEmployeeId && r.clock_in_time && !r.clock_out_time,
    )
    return row
      ? {
          id: row.id,
          date: row.date,
          clock_in_time: row.clock_in_time ?? null,
          clock_in_local: utcIsoToCairoLocalInput(row.clock_in_time),
          shift_name: row.shift?.name ?? null,
          branch_name: row.clock_in_branch?.name_ar ?? row.clock_in_branch?.name ?? null,
        }
      : null
  }, [contextQuery.data?.open_session, query.data, selectedEmployeeId])

  const clockMutation = useMutation({
    mutationFn: async ({
      type,
      employeeId,
    }: {
      type: 'clock_in' | 'clock_out'
      employeeId: number
    }) => {
      const wallTime = toCairoWallClockPayload(chosenDateTime)
      if (!wallTime) {
        throw new Error('الرجاء إدخال تاريخ ووقت صالحين بصيغة 24 ساعة (مثل 19:45).')
      }
      const payload: Record<string, unknown> = {
        type,
        employee_id: employeeId,
        manual_time_override: isTimeOverridden,
        manual_correction_reason: isTimeOverridden ? (overrideReason || 'تعديل يدوي لوقت التسجيل') : undefined,
      }
      if (type === 'clock_in') payload.clock_in_time = wallTime
      else payload.clock_out_time = wallTime

      const { data } = await api.post<HrmAttendance>('/hrm/clock-in-out', payload)
      return data
    },
    onSuccess: (_, { type }) => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setActionError('')
      setOverrideReason('')
      setSuccessToast(type === 'clock_in' ? 'تم تسجيل الحضور بتوقيت القاهرة بنجاح' : 'تم تسجيل الانصراف بتوقيت القاهرة بنجاح')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const clockOutRowMutation = useMutation({
    mutationFn: async (row: HrmAttendance) => {
      const { data } = await api.post<HrmAttendance>('/hrm/clock-in-out', {
        type: 'clock_out',
        employee_id: row.employee_id,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setActionError('')
      setSuccessToast('تم تسجيل الانصراف')
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  })

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!editRow) throw new Error('No row selected')
      const { data } = await api.put<HrmAttendance>(`/hrm/attendance/${editRow.id}`, {
        clock_in_time: toCairoWallClockPayload(editForm.clock_in_time) ?? null,
        clock_out_time: editForm.clock_out_time
          ? (toCairoWallClockPayload(editForm.clock_out_time) ?? null)
          : null,
        manual_correction_reason: editForm.manual_correction_reason || undefined,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setEditRow(null)
      setEditError('')
      setActionError('')
      setSuccessToast('تم تحديث سجل الحضور')
    },
    onError: (err) => setEditError(getErrorMessage(err)),
  })

  const openEdit = (row: HrmAttendance) => {
    setEditRow(row)
    setEditError('')
    setEditForm({
      clock_in_time: utcIsoToCairoLocalInput(row.clock_in_time),
      clock_out_time: utcIsoToCairoLocalInput(row.clock_out_time),
      manual_correction_reason: row.manual_correction_reason ?? '',
    })
  }

  const rows = query.data ?? []
  const employees = employeesQuery.data ?? []
  const evaluation = contextQuery.data?.evaluation
  const ctxEmployee = contextQuery.data?.employee

  return (
    <div>
      <PageHeader
        title="الحضور والانصراف"
        subtitle="تسجيل حضور/انصراف الموظفين بتوقيت القاهرة (Africa/Cairo) أو تعديل السجلات يدويًا"
      />

      {successToast && (
        <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />
      )}

      {actionError && (
        <div className="mb-md rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm text-error">
          {actionError}
        </div>
      )}

      <div className="mb-md space-y-sm rounded-lg border border-outline-variant bg-surface-container-lowest p-md" dir="rtl">
        <p className="text-sm font-bold text-on-surface">تسجيل حضور / انصراف</p>

        <div className="grid gap-sm md:grid-cols-[1.2fr_1fr_auto_auto] md:items-end">
          <label className="text-sm">
            <span className="mb-xs block text-xs font-bold text-on-surface-variant">الموظف</span>
            <select
              value={selectedEmployeeId}
              onChange={(e) => void handleEmployeeSelect(e.target.value ? Number(e.target.value) : '')}
              className={inputClass}
            >
              <option value="">اختر موظفًا</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.employee_code})
                </option>
              ))}
            </select>
          </label>

          {/* Inline visible RTL Date & 24h Time field BEFORE the two buttons! */}
          <div className="text-sm">
            <span className="mb-xs flex items-center justify-between text-xs font-bold text-on-surface-variant">
              <span>التاريخ والوقت (القاهرة 24 ساعة)</span>
              {serverDefaultDateTime && (
                <button
                  type="button"
                  onClick={() => {
                    setChosenDateTime(serverDefaultDateTime)
                    setOverrideReason('')
                  }}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  الآن
                </button>
              )}
            </span>
            <div className="grid grid-cols-[1.2fr_0.8fr] gap-2">
              <AppDatePicker
                value={chosenDatePart}
                onChange={(nextDate) => {
                  const t = chosenTimePart || '09:00'
                  setChosenDateTime(nextDate ? `${nextDate}T${t}` : '')
                }}
                className={inputClass}
              />
              <input
                type="text"
                inputMode="numeric"
                aria-label="الوقت (24 ساعة)"
                placeholder="HH:mm"
                value={chosenTimePart}
                onChange={(e) => {
                  const d = chosenDatePart || serverDefaultDateTime.split('T')[0] || ''
                  setChosenDateTime(d ? `${d}T${e.target.value}` : e.target.value)
                }}
                onBlur={() => {
                  const normalized = toTime24(chosenTimePart)
                  if (chosenDatePart && normalized) {
                    setChosenDateTime(`${chosenDatePart}T${normalized}`)
                  }
                }}
                className={`${inputClass} text-center font-mono tabular-nums`}
                dir="ltr"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={
              clockMutation.isPending ||
              !selectedEmployeeId ||
              Boolean(selectedOpenSession)
            }
            onClick={() =>
              clockMutation.mutate({
                type: 'clock_in',
                employeeId: Number(selectedEmployeeId),
              })
            }
            className="flex h-[38px] items-center justify-center gap-xs rounded-lg bg-primary px-md text-sm font-bold text-on-primary disabled:opacity-50"
          >
            <Icon name="login" size={18} />
            تسجيل حضور
          </button>

          <button
            type="button"
            disabled={
              clockMutation.isPending ||
              !selectedEmployeeId ||
              !selectedOpenSession
            }
            onClick={() =>
              clockMutation.mutate({
                type: 'clock_out',
                employeeId: Number(selectedEmployeeId),
              })
            }
            className="flex h-[38px] items-center justify-center gap-xs rounded-lg bg-secondary px-md text-sm font-bold text-on-secondary disabled:opacity-50"
          >
            <Icon name="logout" size={18} />
            تسجيل انصراف
          </button>
        </div>

        {isTimeOverridden && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-sm">
            <label className="block text-xs">
              <span className="mb-1 block font-bold text-amber-800 dark:text-amber-200">
                سبب تعديل الوقت يدويًا (سيُسجّل في سجل التدقيق)
              </span>
              <input
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="مثال: تصحيح وقت بصمة متأخرة أو نسيان تسجيل الدخول"
                className={inputClass}
              />
            </label>
          </div>
        )}

        {/* Live Shift / Branch / Validity Preview */}
        {selectedEmployeeId && evaluation && (
          <div
            className={`rounded-lg border p-sm text-xs ${
              evaluation.can_clock_in
                ? 'border-secondary/40 bg-secondary/5'
                : 'border-error/30 bg-error/5'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-on-surface">
                {ctxEmployee?.name} — الفرع: {ctxEmployee?.branch_name || 'غير محدد'}
              </span>
              <span className={evaluation.can_clock_in ? 'font-bold text-secondary' : 'font-bold text-error'}>
                {evaluation.reason}
              </span>
            </div>

            {evaluation.assigned_shifts.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-outline-variant/50 pt-2 text-on-surface-variant">
                {evaluation.assigned_shifts.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span className="font-bold text-on-surface">{s.name}</span>
                    <span>({s.type === 'flexible_shift' ? 'مرنة' : 'ثابتة'})</span>
                    <span dir="ltr" className="font-mono tabular-nums">
                      {s.start_time ?? '—'}–{s.end_time ?? '—'}
                    </span>
                    <span>أيام العمل: {workingDaysSummary(s.holidays ?? [])}</span>
                    <span dir="ltr" className="font-mono tabular-nums">
                      {s.start_date} → {s.end_date ?? 'مفتوحة'}
                    </span>
                    {s.is_allowed_auto_clockout && (
                      <span>
                        انصراف تلقائي: <span dir="ltr" className="font-mono">{s.auto_clockout_time ?? '—'}</span>
                      </span>
                    )}
                    <span className={s.is_active_on_date ? 'font-bold text-secondary' : 'text-error'}>
                      {s.is_active_on_date ? 'سارية' : 'غير سارية بهذا التاريخ'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {selectedOpenSession && (
          <p className="text-xs text-secondary">
            جلسة حضور مفتوحة منذ <span dir="ltr" className="font-mono">{formatTime24(selectedOpenSession.clock_in_time)}</span>
            {selectedOpenSession.shift_name ? ` — ${selectedOpenSession.shift_name}` : ''}
            {selectedOpenSession.branch_name ? ` (${selectedOpenSession.branch_name})` : ''}
          </p>
        )}
      </div>

      <FilterBar
        selects={[
          {
            id: 'employee',
            label: 'الموظف',
            value: employeeFilter,
            onChange: setEmployeeFilter,
            options: [
              { value: '', label: 'الكل' },
              ...employees.map((emp) => ({
                value: String(emp.id),
                label: emp.name,
              })),
            ],
          },
          {
            id: 'status',
            label: 'الحالة',
            value: statusFilter,
            onChange: setStatusFilter,
            options: [
              { value: '', label: 'الكل' },
              { value: 'present', label: 'حاضر' },
              { value: 'absent', label: 'غائب' },
              { value: 'late', label: 'متأخر' },
            ],
          },
        ]}
        showClear={Boolean(statusFilter || employeeFilter)}
        onClear={() => {
          setStatusFilter('')
          setEmployeeFilter('')
        }}
      />

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<AttendanceRow>
          data={rows as AttendanceRow[]}
          keyExtractor={(row) => row.id}
          pageSize={10}
          emptyMessage="لا توجد سجلات حضور"
          columns={[
            {
              key: 'date',
              header: 'التاريخ',
              render: (row) => formatDate(row.date),
            },
            {
              key: 'source',
              header: 'المصدر',
              render: (row) => attendanceSource(row),
            },
            {
              key: 'employee',
              header: 'الموظف',
              render: (row) => row.employee?.name ?? '—',
            },
            {
              key: 'shift',
              header: 'الوردية',
              render: (row) => row.shift?.name ?? '—',
            },
            {
              key: 'clock_in_time',
              header: 'دخول (القاهرة 24س)',
              render: (row) => (
                <div>
                  <div dir="ltr" className="font-mono tabular-nums">{formatTime24(row.clock_in_time)}</div>
                  {(row.clock_in_branch?.name_ar ?? row.clock_in_branch?.name) && (
                    <div className="text-[11px] text-on-surface-variant">
                      {row.clock_in_branch?.name_ar ?? row.clock_in_branch?.name}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'clock_out_time',
              header: 'خروج (القاهرة 24س)',
              render: (row) => (
                <div>
                  <div dir="ltr" className="font-mono tabular-nums">{formatTime24(row.clock_out_time)}</div>
                  {(row.clock_out_branch?.name_ar ?? row.clock_out_branch?.name) && (
                    <div className="text-[11px] text-on-surface-variant">
                      {row.clock_out_branch?.name_ar ?? row.clock_out_branch?.name}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'status',
              header: 'الحالة',
              render: (row) => {
                const isIncomplete = Boolean(row.is_incomplete) || (Boolean(row.clock_in_time) && !row.clock_out_time)
                return (
                  <div className="flex flex-wrap items-center gap-1">
                    <StatusBadge
                      status={isIncomplete ? 'pending' : String(row.status ?? 'default')}
                      label={
                        isIncomplete
                          ? 'سجل ناقص'
                          : row.status === 'present'
                            ? 'حاضر'
                            : row.status === 'absent'
                              ? 'غائب'
                              : row.status === 'late'
                                ? 'متأخر'
                                : String(row.status ?? '—')
                      }
                    />
                  </div>
                )
              },
            },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <div className="flex flex-wrap gap-sm">
                  {row.clock_in_time && !row.clock_out_time && (
                    <button
                      type="button"
                      onClick={() => clockOutRowMutation.mutate(row)}
                      disabled={clockOutRowMutation.isPending}
                      className="text-xs text-secondary hover:underline"
                    >
                      انصراف
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(row)}
                    className="text-xs text-primary hover:underline"
                  >
                    تعديل
                  </button>
                </div>
              ),
            },
          ]}
        />
      </AsyncState>

      <Modal
        open={editRow !== null}
        onClose={() => {
          setEditRow(null)
          setEditError('')
        }}
        title={`تعديل حضور — ${editRow?.employee?.name ?? ''}`}
      >
        <form
          dir="rtl"
          onSubmit={(e) => {
            e.preventDefault()
            setEditError('')
            updateMutation.mutate()
          }}
          className="grid gap-sm"
        >
          {editError && (
            <div className="rounded-lg border border-error/30 bg-error/5 px-sm py-xs text-sm text-error">
              {editError}
            </div>
          )}
          <div className="text-sm">
            <span className="mb-xs block text-xs font-bold text-on-surface-variant">وقت الدخول (القاهرة 24 ساعة)</span>
            <div className="grid grid-cols-[1.2fr_0.8fr] gap-2">
              <AppDatePicker
                value={editForm.clock_in_time.split('T')[0] ?? ''}
                onChange={(d) => setEditForm({ ...editForm, clock_in_time: d ? `${d}T${editForm.clock_in_time.split('T')[1] || '09:00'}` : '' })}
                className={inputClass}
              />
              <input
                type="text"
                inputMode="numeric"
                value={editForm.clock_in_time.split('T')[1] ?? ''}
                onChange={(e) => setEditForm({ ...editForm, clock_in_time: `${editForm.clock_in_time.split('T')[0] || ''}T${e.target.value}` })}
                onBlur={() => {
                  const [d, t] = editForm.clock_in_time.split('T')
                  if (d && t) setEditForm({ ...editForm, clock_in_time: `${d}T${toTime24(t)}` })
                }}
                placeholder="HH:mm"
                className={`${inputClass} text-center font-mono tabular-nums`}
                dir="ltr"
              />
            </div>
          </div>
          <div className="text-sm">
            <span className="mb-xs block text-xs font-bold text-on-surface-variant">وقت الخروج (القاهرة 24 ساعة)</span>
            <div className="grid grid-cols-[1.2fr_0.8fr] gap-2">
              <AppDatePicker
                value={editForm.clock_out_time.split('T')[0] ?? ''}
                onChange={(d) => setEditForm({ ...editForm, clock_out_time: d ? `${d}T${editForm.clock_out_time.split('T')[1] || '17:00'}` : '' })}
                className={inputClass}
              />
              <input
                type="text"
                inputMode="numeric"
                value={editForm.clock_out_time.split('T')[1] ?? ''}
                onChange={(e) => setEditForm({ ...editForm, clock_out_time: `${editForm.clock_out_time.split('T')[0] || ''}T${e.target.value}` })}
                onBlur={() => {
                  const [d, t] = editForm.clock_out_time.split('T')
                  if (d && t) setEditForm({ ...editForm, clock_out_time: `${d}T${toTime24(t)}` })
                }}
                placeholder="HH:mm"
                className={`${inputClass} text-center font-mono tabular-nums`}
                dir="ltr"
              />
            </div>
          </div>
          <label className="text-sm">
            <span className="mb-xs block text-xs font-bold text-on-surface-variant">سبب التصحيح اليدوي</span>
            <input
              type="text"
              value={editForm.manual_correction_reason}
              onChange={(e) => setEditForm({ ...editForm, manual_correction_reason: e.target.value })}
              placeholder="مثال: نسيان بصمة الانصراف"
              className={inputClass}
            />
          </label>
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="rounded-lg bg-secondary py-2 text-sm font-bold text-on-secondary"
          >
            حفظ
          </button>
        </form>
      </Modal>
    </div>
  )
}
