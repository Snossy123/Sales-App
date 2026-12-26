import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Branch, HrmAttendance, PaginatedResponse } from '../../../api/types'
import { AppDatePicker } from '../../../components/AppDatePicker'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { cairoTodayYmd, formatCairoTime12AmPm, formatDate } from '../../../lib/format'
import { EmployeeSearchSelect } from '../components/EmployeeSearchSelect'
import { HrmScrollTable } from '../components/HrmScrollTable'
import { Time12AmPmInput } from '../components/Time12AmPmInput'
import {
  formatWorkHours,
  getAttendanceDatePreset,
  mergeUniqueAttendanceRows,
  type AttendanceCursorPage,
  type AttendanceDatePreset,
} from '../lib/attendancePagination'
import { formatTime12AmPm, toTime24 } from '../lib/shiftTime'

type AttendanceRow = HrmAttendance & {
  work_hours?: number | null
  late_minutes?: number
  is_incomplete?: boolean
}

interface AttendanceContextResponse {
  timezone: string
  server_now_utc: string
  server_now_local: string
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
    local_time_12h?: string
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

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-1.5 text-sm bg-surface-container-lowest'

function attendanceSource(row: HrmAttendance): string {
  const note = `${row.clock_in_note ?? ''} ${row.clock_out_note ?? ''}`
  if (note.includes('zk')) return 'بصمة ZK'
  return 'يدوي'
}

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

function toCairoWallClockPayload(value: string): string | undefined {
  if (!value) return undefined
  const [datePart = '', timePart = ''] = value.split('T')
  const normalizedTime = toTime24(timePart)
  if (!datePart || !normalizedTime || !/^\d{2}:\d{2}$/.test(normalizedTime)) return undefined
  return `${datePart} ${normalizedTime}`
}

export function HrmAttendancePage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const fallbackToday = cairoTodayYmd()

  // URL-persisted filters (default: today in Africa/Cairo!)
  const preset = (searchParams.get('preset') as AttendanceDatePreset | null) ?? 'today'
  const dateFrom = searchParams.get('date_from') ?? (preset === 'all' ? '' : fallbackToday)
  const dateTo = searchParams.get('date_to') ?? (preset === 'all' ? '' : fallbackToday)
  const employeeFilter = searchParams.get('employee_id') ? Number(searchParams.get('employee_id')) : ('' as number | '')
  const branchFilter = searchParams.get('branch_id') ?? ''
  const statusFilter = searchParams.get('status') ?? ''
  const sourceFilter = searchParams.get('source') ?? ''
  const textSearch = searchParams.get('q') ?? ''

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | ''>('')
  const [chosenDateTime, setChosenDateTime] = useState('')
  const [serverDefaultDateTime, setServerDefaultDateTime] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [successToast, setSuccessToast] = useState('')
  const [actionError, setActionError] = useState('')
  const [editRow, setEditRow] = useState<HrmAttendance | null>(null)
  const [editForm, setEditForm] = useState({ clock_in_time: '', clock_out_time: '', manual_correction_reason: '' })
  const [editError, setEditError] = useState('')

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)

  const updateParams = (updates: Record<string, string | null>) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(updates)) {
        if (v === null || v === '') next.delete(k)
        else next.set(k, v)
      }
      return next
    }, { replace: true })
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0
  }

  const branchesQuery = useQuery({
    queryKey: ['branches', 'hrm-attendance'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', { params: { per_page: 100 } })
      return data.data
    },
  })

  // Fresh server Africa/Cairo time & live single-shift evaluation preview
  const contextQuery = useQuery({
    queryKey: ['hrm', 'attendance', 'context', selectedEmployeeId, chosenDateTime],
    queryFn: async () => {
      const params: Record<string, string | number> = {}
      if (selectedEmployeeId) params.employee_id = selectedEmployeeId
      const wallAt = toCairoWallClockPayload(chosenDateTime)
      if (wallAt) params.at = wallAt
      const { data } = await api.get<AttendanceContextResponse>('/hrm/attendance/context', { params })
      if (!chosenDateTime && data.server_now_local) {
        setChosenDateTime(data.server_now_local)
        setServerDefaultDateTime(data.server_now_local)
      }
      return data
    },
    staleTime: 0,
  })

  // Real Backend Cursor Infinite Scroll Query (cancels stale requests via AbortSignal!)
  const attendanceQuery = useInfiniteQuery({
    queryKey: [
      'hrm',
      'attendance',
      'cursor',
      dateFrom,
      dateTo,
      employeeFilter,
      branchFilter,
      statusFilter,
      sourceFilter,
      textSearch,
    ],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const params: Record<string, string | number> = {
        pagination: 'cursor',
        per_page: 20,
      }
      if (pageParam) params.cursor = pageParam
      if (dateFrom) params.date_from = dateFrom
      if (dateTo) params.date_to = dateTo
      if (employeeFilter) params.employee_id = employeeFilter
      if (branchFilter) params.branch_id = branchFilter
      if (statusFilter) params.status = statusFilter
      if (sourceFilter) params.source = sourceFilter
      if (textSearch.trim()) params.q = textSearch.trim()

      const { data } = await api.get<AttendanceCursorPage<AttendanceRow>>('/hrm/attendance', {
        params,
        signal,
      })
      return data
    },
    getNextPageParam: (lastPage) => (lastPage.has_more ? lastPage.next_cursor : undefined),
  })

  const rows = useMemo(
    () => mergeUniqueAttendanceRows(attendanceQuery.data?.pages),
    [attendanceQuery.data?.pages],
  )
  const firstPage = attendanceQuery.data?.pages[0]
  const totalCount = firstPage?.total ?? 0
  const serverToday = firstPage?.server_today ?? serverDefaultDateTime.slice(0, 10) ?? fallbackToday
  const payrollPeriod = firstPage?.payroll_period
  const summary = firstPage?.summary ?? { total: 0, present: 0, late: 0, absent: 0, incomplete: 0, leave: 0 }

  // IntersectionObserver inside bounded table scroll container
  useEffect(() => {
    const sentinel = sentinelRef.current
    const root = scrollContainerRef.current
    if (!sentinel || !root) return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (
          entry?.isIntersecting &&
          attendanceQuery.hasNextPage &&
          !attendanceQuery.isFetchingNextPage &&
          !attendanceQuery.isFetchNextPageError
        ) {
          void attendanceQuery.fetchNextPage()
        }
      },
      { root, rootMargin: '120px' },
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [
    attendanceQuery.hasNextPage,
    attendanceQuery.isFetchingNextPage,
    attendanceQuery.isFetchNextPageError,
    attendanceQuery,
  ])

  const applyPreset = (nextPreset: AttendanceDatePreset) => {
    const range = getAttendanceDatePreset(nextPreset, serverToday, payrollPeriod)
    updateParams({
      preset: nextPreset,
      date_from: range.from || null,
      date_to: range.to || null,
    })
  }

  const resetFilters = () => {
    setSearchParams({
      preset: 'today',
      date_from: serverToday,
      date_to: serverToday,
    }, { replace: true })
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0
  }

  const handleEmployeeSelect = async (nextId: number | '') => {
    setSelectedEmployeeId(nextId)
    setActionError('')
    setOverrideReason('')
    try {
      const params: Record<string, string | number> = {}
      if (nextId) params.employee_id = nextId
      const { data } = await api.get<AttendanceContextResponse>('/hrm/attendance/context', { params })
      setChosenDateTime(data.server_now_local)
      setServerDefaultDateTime(data.server_now_local)
    } catch {
      // Keep existing value if refresh fails
    }
  }

  const chosenDatePart = chosenDateTime.split('T')[0] ?? ''
  const chosenTimePart = chosenDateTime.split('T')[1] ?? ''
  const isTimeOverridden = Boolean(
    serverDefaultDateTime && chosenDateTime && chosenDateTime !== serverDefaultDateTime,
  )

  const selectedOpenSession = contextQuery.data?.open_session ?? null

  const clockMutation = useMutation({
    mutationFn: async ({ type, employeeId }: { type: 'clock_in' | 'clock_out'; employeeId: number }) => {
      const wallTime = toCairoWallClockPayload(chosenDateTime)
      if (!wallTime) throw new Error('الرجاء إدخال تاريخ ووقت صالحين.')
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
      setSuccessToast(type === 'clock_in' ? 'تم تسجيل الحضور بنجاح' : 'تم تسجيل الانصراف بنجاح')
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

  const evaluation = contextQuery.data?.evaluation
  const ctxEmployee = contextQuery.data?.employee

  return (
    <div className="flex h-[calc(100vh-88px)] flex-col gap-3 overflow-hidden" dir="rtl">
      <div className="shrink-0">
        <PageHeader
          title="الحضور والانصراف"
          subtitle="وردية الشركة الموحّدة: 01:00 PM – 11:00 PM (توقيت القاهرة)"
        />
      </div>

      {successToast && <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />}
      {actionError && (
        <div className="shrink-0 rounded-lg border border-error/30 bg-error/5 px-md py-xs text-sm text-error">
          {actionError}
        </div>
      )}

      {/* Fixed Clock-In / Clock-Out Card with inline Date & 12h AM/PM Time */}
      <div className="shrink-0 space-y-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-3">
        <div className="grid gap-2 lg:grid-cols-[1.2fr_1.3fr_auto_auto] lg:items-end">
          <div>
            <span className="mb-1 block text-xs font-bold text-on-surface-variant">الموظف</span>
            <EmployeeSearchSelect
              apiEndpoint="/hrm/attendance/employees"
              value={selectedEmployeeId}
              onChange={(id) => void handleEmployeeSelect(id)}
              placeholder="ابحث بالاسم، الكود، الهاتف، البصمة، أو الفرع..."
              ariaLabel="اختر موظفًا لتسجيل الحضور"
            />
          </div>

          <div>
            <span className="mb-1 flex items-center justify-between text-xs font-bold text-on-surface-variant">
              <span>التاريخ والوقت (القاهرة AM / PM)</span>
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
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <AppDatePicker
                value={chosenDatePart}
                onChange={(nextDate) => {
                  const t = chosenTimePart || '13:00'
                  setChosenDateTime(nextDate ? `${nextDate}T${t}` : '')
                }}
                className={inputClass}
              />
              <Time12AmPmInput
                value={chosenTimePart || '13:00'}
                onChange={(next24) => {
                  const d = chosenDatePart || serverDefaultDateTime.split('T')[0] || ''
                  setChosenDateTime(d ? `${d}T${next24}` : next24)
                }}
              />
            </div>
          </div>

          <button
            type="button"
            disabled={clockMutation.isPending || !selectedEmployeeId || Boolean(selectedOpenSession)}
            onClick={() => clockMutation.mutate({ type: 'clock_in', employeeId: Number(selectedEmployeeId) })}
            className="flex h-[38px] items-center justify-center gap-xs rounded-lg bg-primary px-md text-sm font-bold text-on-primary disabled:opacity-50"
          >
            <Icon name="login" size={18} />
            تسجيل حضور
          </button>

          <button
            type="button"
            disabled={clockMutation.isPending || !selectedEmployeeId || !selectedOpenSession}
            onClick={() => clockMutation.mutate({ type: 'clock_out', employeeId: Number(selectedEmployeeId) })}
            className="flex h-[38px] items-center justify-center gap-xs rounded-lg bg-secondary px-md text-sm font-bold text-on-secondary disabled:opacity-50"
          >
            <Icon name="logout" size={18} />
            تسجيل انصراف
          </button>
        </div>

        {isTimeOverridden && (
          <input
            type="text"
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="سبب تعديل الوقت يدويًا (يُسجّل في سجل التدقيق)..."
            className={inputClass}
          />
        )}

        {selectedEmployeeId && evaluation && (
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs ${
            evaluation.can_clock_in ? 'border-secondary/40 bg-secondary/5' : 'border-error/30 bg-error/5'
          }`}>
            <span className="font-bold">
              {ctxEmployee?.name} ({ctxEmployee?.employee_code}) · {ctxEmployee?.branch_name || '—'}
              {evaluation.assigned_shifts[0] && (
                <>
                  {' '}· <span dir="ltr" className="font-mono">{formatTime12AmPm(evaluation.assigned_shifts[0].start_time)}–{formatTime12AmPm(evaluation.assigned_shifts[0].end_time)}</span>
                  {' '}({workingDaysSummary(evaluation.assigned_shifts[0].holidays ?? [])})
                </>
              )}
            </span>
            <span className={evaluation.can_clock_in ? 'font-bold text-secondary' : 'font-bold text-error'}>
              {evaluation.reason}
            </span>
          </div>
        )}
      </div>

      {/* Fixed KPI Strip */}
      <div className="grid shrink-0 grid-cols-3 gap-2 sm:grid-cols-6">
        <button type="button" onClick={() => updateParams({ status: null })} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-right hover:bg-surface-container-low">
          <div className="text-[11px] text-on-surface-variant">الإجمالي</div>
          <div className="text-base font-bold tabular-nums">{summary.total}</div>
        </button>
        <button type="button" onClick={() => updateParams({ status: 'present' })} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-right hover:bg-surface-container-low">
          <div className="text-[11px] text-on-surface-variant">حاضر</div>
          <div className="text-base font-bold tabular-nums text-success">{summary.present}</div>
        </button>
        <button type="button" onClick={() => updateParams({ status: 'late' })} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-right hover:bg-surface-container-low">
          <div className="text-[11px] text-on-surface-variant">متأخر</div>
          <div className="text-base font-bold tabular-nums text-amber-700">{summary.late}</div>
        </button>
        <button type="button" onClick={() => updateParams({ status: 'incomplete' })} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-right hover:bg-surface-container-low">
          <div className="text-[11px] text-on-surface-variant">سجل ناقص</div>
          <div className="text-base font-bold tabular-nums text-amber-800">{summary.incomplete}</div>
        </button>
        <button type="button" onClick={() => updateParams({ status: 'absent' })} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-right hover:bg-surface-container-low">
          <div className="text-[11px] text-on-surface-variant">غائب</div>
          <div className="text-base font-bold tabular-nums text-error">{summary.absent}</div>
        </button>
        <button type="button" onClick={() => updateParams({ status: 'leave' })} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 py-1.5 text-right hover:bg-surface-container-low">
          <div className="text-[11px] text-on-surface-variant">إجازة</div>
          <div className="text-base font-bold tabular-nums text-primary">{summary.leave}</div>
        </button>
      </div>

      {/* Fixed Single-Row Compact Filter Bar (No shift filter!) */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest p-2 xl:flex-nowrap">
        <div className="flex shrink-0 items-center gap-1">
          {([
            ['today', 'اليوم'],
            ['yesterday', 'أمس'],
            ['week', 'الأسبوع'],
            ['month', 'هذا الشهر'],
            ['all', 'الكل'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyPreset(key)}
              className={`rounded-md px-2 py-1 text-xs font-bold transition ${
                preset === key
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={textSearch}
          onChange={(e) => updateParams({ q: e.target.value })}
          placeholder="بحث بالاسم/الكود/الهاتف/البصمة"
          className="h-8 min-w-[140px] flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-xs"
        />

        <div className="w-48 shrink-0">
          <EmployeeSearchSelect
            apiEndpoint="/hrm/attendance/employees"
            value={employeeFilter}
            onChange={(id) => updateParams({ employee_id: id ? String(id) : null })}
            placeholder="كل الموظفين"
            ariaLabel="فلتر الموظف"
          />
        </div>

        <select
          aria-label="الفرع"
          value={branchFilter}
          onChange={(e) => updateParams({ branch_id: e.target.value })}
          className="h-8 w-28 shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 text-xs"
        >
          <option value="">كل الفروع</option>
          {(branchesQuery.data ?? []).map((b) => (
            <option key={b.id} value={String(b.id)}>{b.name_ar ?? b.name}</option>
          ))}
        </select>

        <select
          aria-label="الحالة"
          value={statusFilter}
          onChange={(e) => updateParams({ status: e.target.value })}
          className="h-8 w-28 shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 text-xs"
        >
          <option value="">كل الحالات</option>
          <option value="present">حاضر</option>
          <option value="late">متأخر</option>
          <option value="incomplete">سجل ناقص</option>
          <option value="absent">غائب</option>
          <option value="leave">إجازة</option>
        </select>

        <select
          aria-label="المصدر"
          value={sourceFilter}
          onChange={(e) => updateParams({ source: e.target.value })}
          className="h-8 w-24 shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 text-xs"
        >
          <option value="">كل المصادر</option>
          <option value="manual">يدوي</option>
          <option value="zk">بصمة ZK</option>
        </select>

        <div className="flex shrink-0 items-center gap-1">
          <AppDatePicker
            value={dateFrom}
            onChange={(v) => updateParams({ preset: 'custom', date_from: v })}
            className="h-8 w-28 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 text-xs"
          />
          <AppDatePicker
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(v) => updateParams({ preset: 'custom', date_to: v })}
            className="h-8 w-28 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 text-xs"
          />
        </div>

        <button
          type="button"
          onClick={resetFilters}
          className="h-8 shrink-0 rounded-lg border border-outline-variant px-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container-low"
        >
          إعادة ضبط
        </button>
      </div>

      {/* Bounded Scroll Table Body with Sticky Header + Sticky Start/End Columns + Synced Bottom Scrollbar */}
      <HrmScrollTable
        scrollRef={scrollContainerRef}
        minWidthClass="min-w-[1040px]"
        footer={(
          <>
            <span className="tabular-nums">عرض {rows.length} من {totalCount} سجل</span>
            <div className="flex items-center gap-2">
              {attendanceQuery.isFetchingNextPage && <span>جاري تحميل المزيد...</span>}
              {attendanceQuery.isFetchNextPageError && (
                <button
                  type="button"
                  onClick={() => void attendanceQuery.fetchNextPage()}
                  className="font-bold text-error hover:underline"
                >
                  فشل التحميل — إعادة المحاولة
                </button>
              )}
              {!attendanceQuery.hasNextPage && rows.length > 0 && !attendanceQuery.isFetchingNextPage && (
                <span>تم عرض جميع النتائج</span>
              )}
            </div>
          </>
        )}
      >
        <table className="w-full table-fixed border-collapse text-right text-xs">
          <colgroup>
            <col className="w-[10%]" />
            <col className="w-[19%]" />
            <col className="w-[12%]" />
            <col className="w-[8%]" />
            <col className="w-[10%]" />
            <col className="w-[10%]" />
            <col className="w-[9%]" />
            <col className="w-[7%]" />
            <col className="w-[8%]" />
            <col className="w-[7%]" />
          </colgroup>
          <thead className="sticky top-0 z-20 border-b border-outline-variant bg-surface-container-low text-[11px] font-bold text-on-surface-variant shadow-sm">
            <tr>
              <th className="whitespace-nowrap px-3 py-2.5">التاريخ</th>
              <th className="sticky right-0 z-30 border-l border-outline-variant/60 bg-surface-container-low px-3 py-2.5">الموظف / الكود</th>
              <th className="px-3 py-2.5">الفرع</th>
              <th className="px-3 py-2.5">المصدر</th>
              <th className="px-3 py-2.5">دخول</th>
              <th className="px-3 py-2.5">خروج</th>
              <th className="px-3 py-2.5">ساعات العمل</th>
              <th className="px-3 py-2.5">التأخير</th>
              <th className="px-3 py-2.5">الحالة</th>
              <th className="sticky left-0 z-30 border-r border-outline-variant/60 bg-surface-container-low px-3 py-2.5">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/60">
            {attendanceQuery.isLoading ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-sm text-on-surface-variant">
                  جاري تحميل سجلات الحضور...
                </td>
              </tr>
            ) : attendanceQuery.isError ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center">
                  <p className="mb-2 text-sm text-error">{getErrorMessage(attendanceQuery.error)}</p>
                  <button
                    type="button"
                    onClick={() => void attendanceQuery.refetch()}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary"
                  >
                    إعادة المحاولة
                  </button>
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center">
                  <p className="mb-2 text-sm text-on-surface-variant">
                    لا توجد سجلات حضور مطابقة للفلاتر الحالية
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-lg border border-outline-variant px-3 py-1 text-xs font-medium hover:bg-surface-container-low"
                  >
                    عرض اليوم / إعادة ضبط
                  </button>
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const isIncomplete = Boolean(row.is_incomplete) || (Boolean(row.clock_in_time) && !row.clock_out_time)
                const branchName =
                  row.clock_in_branch?.name_ar ??
                  row.clock_in_branch?.name ??
                  (row.employee as { branch?: { name_ar?: string; name?: string } } | undefined)?.branch?.name_ar ??
                  (row.employee as { branch?: { name_ar?: string; name?: string } } | undefined)?.branch?.name ??
                  '—'
                const zebraBg = idx % 2 === 1 ? 'bg-surface-container-low/30' : 'bg-surface-container-lowest'
                return (
                  <tr key={row.id} className={`${zebraBg} hover:bg-primary/5 transition-colors`}>
                    <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">{formatDate(row.date)}</td>
                    <td className={`sticky right-0 z-10 border-l border-outline-variant/60 px-3 py-2 ${zebraBg}`}>
                      <div className="truncate font-bold">{row.employee?.name ?? '—'}</div>
                      <div dir="ltr" className="font-mono text-[11px] text-on-surface-variant">
                        {row.employee?.employee_code ?? '—'}
                      </div>
                    </td>
                    <td className="truncate px-3 py-2 text-xs">{branchName}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">{attendanceSource(row)}</td>
                    <td dir="ltr" className="whitespace-nowrap px-3 py-2 font-mono text-xs tabular-nums">
                      {formatCairoTime12AmPm(row.clock_in_time)}
                    </td>
                    <td dir="ltr" className="whitespace-nowrap px-3 py-2 font-mono text-xs tabular-nums">
                      {formatCairoTime12AmPm(row.clock_out_time)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">
                      {formatWorkHours(row.work_hours)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums">
                      {Number(row.late_minutes ?? 0) > 0 ? (
                        <span className="font-bold text-amber-700">{row.late_minutes} د</span>
                      ) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2">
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
                                  : row.status === 'leave' || row.status === 'on_leave'
                                    ? 'إجازة'
                                    : String(row.status ?? '—')
                        }
                      />
                    </td>
                    <td className={`sticky left-0 z-10 border-r border-outline-variant/60 whitespace-nowrap px-3 py-2 ${zebraBg}`}>
                      <div className="flex flex-col gap-0.5 text-xs">
                        {row.clock_in_time && !row.clock_out_time && (
                          <button
                            type="button"
                            onClick={() => clockOutRowMutation.mutate(row)}
                            disabled={clockOutRowMutation.isPending}
                            className="text-right font-medium text-secondary hover:underline"
                          >
                            انصراف
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(row)}
                          className="text-right font-medium text-primary hover:underline"
                        >
                          تعديل
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
        <div ref={sentinelRef} className="h-4" />
      </HrmScrollTable>

      {/* Edit Attendance Modal */}
      <Modal
        open={editRow !== null}
        onClose={() => { setEditRow(null); setEditError('') }}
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
            <span className="mb-xs block text-xs font-bold text-on-surface-variant">وقت الدخول (القاهرة AM / PM)</span>
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <AppDatePicker
                value={editForm.clock_in_time.split('T')[0] ?? ''}
                onChange={(d) => setEditForm({ ...editForm, clock_in_time: d ? `${d}T${editForm.clock_in_time.split('T')[1] || '13:00'}` : '' })}
                className={inputClass}
              />
              <Time12AmPmInput
                value={editForm.clock_in_time.split('T')[1] || '13:00'}
                onChange={(next24) => setEditForm({ ...editForm, clock_in_time: `${editForm.clock_in_time.split('T')[0] || ''}T${next24}` })}
              />
            </div>
          </div>
          <div className="text-sm">
            <span className="mb-xs block text-xs font-bold text-on-surface-variant">وقت الخروج (القاهرة AM / PM)</span>
            <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
              <AppDatePicker
                value={editForm.clock_out_time.split('T')[0] ?? ''}
                onChange={(d) => setEditForm({ ...editForm, clock_out_time: d ? `${d}T${editForm.clock_out_time.split('T')[1] || '23:00'}` : '' })}
                className={inputClass}
              />
              <Time12AmPmInput
                value={editForm.clock_out_time.split('T')[1] || '23:00'}
                onChange={(next24) => setEditForm({ ...editForm, clock_out_time: `${editForm.clock_out_time.split('T')[0] || ''}T${next24}` })}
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
