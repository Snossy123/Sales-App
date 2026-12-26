import { AppDatePicker } from '../../../components/AppDatePicker'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Employee, HrmShift, PaginatedResponse } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { ToastBanner } from '../../../components/ToastBanner'
import { EntityRowActions } from '../../../components/crud/EntityRowActions'
import { getEntityCrudConfig } from '../../../lib/crud/entityCrudRegistry'
import { toLocalDateString } from '../lib/payrollPeriod'
import { formatShiftTime, toTime24 } from '../lib/shiftTime'

type ShiftRow = HrmShift & Record<string, unknown>
type Panel = 'create' | 'edit' | 'assign' | null

const emptyForm = {
  name: '',
  type: 'fixed_shift' as 'fixed_shift' | 'flexible_shift',
  start_time: '',
  end_time: '',
  is_allowed_auto_clockout: false,
  auto_clockout_time: '',
}

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'
const labelClass = 'mb-1 block text-xs font-bold text-on-surface-variant text-right'

export function HrmShiftsPage() {
  const queryClient = useQueryClient()
  const [panel, setPanel] = useState<Panel>(null)
  const [editId, setEditId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [assignShiftId, setAssignShiftId] = useState<number | null>(null)
  const [assignForm, setAssignForm] = useState({ employee_ids: [] as number[], start_date: toLocalDateString(new Date()) })
  const [successToast, setSuccessToast] = useState('')
  const crudConfig = getEntityCrudConfig('hrmShifts')

  const query = useQuery({
    queryKey: ['hrm', 'shifts'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<HrmShift>>('/hrm/shifts', {
        params: { per_page: 50 },
      })
      return data.data
    },
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'shifts-assign'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', { params: { per_page: 100 } })
      return data.data
    },
    enabled: panel === 'assign',
  })

  const assignMutation = useMutation({
    mutationFn: async () => {
      if (!assignShiftId) throw new Error('no shift')
      const { data } = await api.post(`/hrm/shifts/${assignShiftId}/assign-users`, {
        assignments: assignForm.employee_ids.map((employee_id) => ({
          employee_id,
          start_date: assignForm.start_date,
        })),
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm', 'shifts'] })
      setPanel(null)
      setAssignShiftId(null)
      setSuccessToast('تم تعيين الموظفين للوردية')
    },
  })

  const closePanel = () => {
    setPanel(null)
    setEditId(null)
    setAssignShiftId(null)
    setForm(emptyForm)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim(),
        type: form.type,
        start_time: toTime24(form.start_time) || null,
        end_time: toTime24(form.end_time) || null,
        is_allowed_auto_clockout: form.is_allowed_auto_clockout,
        auto_clockout_time: form.is_allowed_auto_clockout
          ? toTime24(form.auto_clockout_time) || null
          : null,
      }
      if (panel === 'edit' && editId) {
        const { data } = await api.put<HrmShift>(`/hrm/shifts/${editId}`, payload)
        return data
      }
      const { data } = await api.post<HrmShift>('/hrm/shifts', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm', 'shifts'] })
      closePanel()
      setSuccessToast(panel === 'edit' ? 'تم تحديث الوردية' : 'تم إضافة الوردية')
    },
  })

  const openEdit = (shift: HrmShift) => {
    setEditId(shift.id)
    setForm({
      name: shift.name,
      type: (shift.type as 'fixed_shift' | 'flexible_shift') || 'fixed_shift',
      start_time: toTime24(shift.start_time),
      end_time: toTime24(shift.end_time),
      is_allowed_auto_clockout: shift.is_allowed_auto_clockout ?? false,
      auto_clockout_time: toTime24(shift.auto_clockout_time),
    })
    setPanel('edit')
  }

  const rows = query.data ?? []

  return (
    <div>
      <PageHeader
        title="الورديات"
        subtitle="إدارة جداول العمل ومواعيد الورديات"
        actions={
          <button
            type="button"
            onClick={() => {
              setPanel('create')
              setEditId(null)
              setForm(emptyForm)
            }}
            className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
          >
            <Icon name="add" size={18} />
            إضافة وردية
          </button>
        }
      />

      {successToast && (
        <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />
      )}

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<ShiftRow>
          data={rows as ShiftRow[]}
          keyExtractor={(row) => row.id}
          pageSize={10}
          emptyMessage="لا توجد ورديات"
          columns={[
            { key: 'name', header: 'الاسم' },
            {
              key: 'type',
              header: 'النوع',
              render: (row) => (row.type === 'flexible_shift' ? 'مرنة' : 'ثابتة'),
            },
            {
              key: 'start_time',
              header: 'وقت البداية',
              className: 'tabular-nums',
              render: (row) => <span dir="ltr">{formatShiftTime(row.start_time)}</span>,
            },
            {
              key: 'end_time',
              header: 'وقت النهاية',
              className: 'tabular-nums',
              render: (row) => <span dir="ltr">{formatShiftTime(row.end_time)}</span>,
            },
            {
              key: 'auto',
              header: 'الانصراف التلقائي',
              render: (row) =>
                row.is_allowed_auto_clockout ? (
                  <span className="tabular-nums">
                    نعم {row.auto_clockout_time ? <span dir="ltr">({formatShiftTime(row.auto_clockout_time)})</span> : ''}
                  </span>
                ) : (
                  'لا'
                ),
            },
            {
              key: 'actions',
              header: 'إجراءات',
              render: (row) => (
                <div className="flex flex-wrap items-center gap-2">
                  <EntityRowActions
                    row={row}
                    config={crudConfig}
                    queryKeys={[['hrm', 'shifts']]}
                    onEdit={openEdit}
                  />
                  <button
                    type="button"
                    onClick={() => { setAssignShiftId(row.id); setPanel('assign') }}
                    className="text-sm text-secondary hover:underline"
                  >
                    تعيين
                  </button>
                </div>
              ),
            },
          ]}
        />
      </AsyncState>

      <Modal
        open={panel === 'create' || panel === 'edit'}
        onClose={closePanel}
        title={panel === 'edit' ? 'تعديل وردية' : 'إضافة وردية'}
      >
        <form
          dir="rtl"
          onSubmit={(e) => {
            e.preventDefault()
            saveMutation.mutate()
          }}
          className="grid gap-sm sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <label htmlFor="shift-name" className={labelClass}>اسم الوردية</label>
            <input
              id="shift-name"
              placeholder="مثال: Day Shift أو وردية مسائية"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              className={inputClass}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="shift-type" className={labelClass}>نوع الوردية</label>
            <select
              id="shift-type"
              value={form.type}
              onChange={(e) =>
                setForm({ ...form, type: e.target.value as 'fixed_shift' | 'flexible_shift' })
              }
              className={inputClass}
            >
              <option value="fixed_shift">ثابتة</option>
              <option value="flexible_shift">مرنة</option>
            </select>
          </div>

          <div>
            <label htmlFor="shift-start-time" className={labelClass}>وقت البداية</label>
            <input
              id="shift-start-time"
              type="time"
              value={form.start_time}
              onChange={(e) => setForm({ ...form, start_time: e.target.value })}
              className={inputClass}
              dir="ltr"
            />
          </div>

          <div>
            <label htmlFor="shift-end-time" className={labelClass}>وقت النهاية</label>
            <input
              id="shift-end-time"
              type="time"
              value={form.end_time}
              onChange={(e) => setForm({ ...form, end_time: e.target.value })}
              className={inputClass}
              dir="ltr"
            />
          </div>

          <label className="flex items-center gap-xs pt-1 text-sm font-medium sm:col-span-2">
            <input
              type="checkbox"
              checked={form.is_allowed_auto_clockout}
              onChange={(e) =>
                setForm({
                  ...form,
                  is_allowed_auto_clockout: e.target.checked,
                  auto_clockout_time: e.target.checked ? form.auto_clockout_time : '',
                })
              }
            />
            تفعيل الانصراف التلقائي
          </label>

          {form.is_allowed_auto_clockout && (
            <div className="sm:col-span-2">
              <label htmlFor="shift-auto-clockout-time" className={labelClass}>وقت الانصراف التلقائي</label>
              <input
                id="shift-auto-clockout-time"
                type="time"
                value={form.auto_clockout_time}
                onChange={(e) => setForm({ ...form, auto_clockout_time: e.target.value })}
                className={inputClass}
                dir="ltr"
              />
            </div>
          )}

          {saveMutation.isError && (
            <p className="text-sm text-error sm:col-span-2">{getErrorMessage(saveMutation.error)}</p>
          )}
          <div className="flex gap-sm pt-xs sm:col-span-2">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary disabled:opacity-50"
            >
              حفظ
            </button>
            <button type="button" onClick={closePanel} className="rounded-lg border px-md py-2 text-sm">
              إلغاء
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={panel === 'assign'} onClose={closePanel} title="تعيين موظفين للوردية">
        <form onSubmit={(e) => { e.preventDefault(); assignMutation.mutate() }} className="space-y-sm" dir="rtl">
          <div>
            <label className={labelClass}>تاريخ البدء</label>
            <AppDatePicker value={assignForm.start_date} onChange={(e) => setAssignForm({ ...assignForm, start_date: e })} required className={inputClass} />
          </div>
          <div className="max-h-48 overflow-y-auto rounded border border-outline-variant p-sm">
            {(employeesQuery.data ?? []).map((emp) => (
              <label key={emp.id} className="flex cursor-pointer items-center gap-xs py-0.5 text-sm">
                <input
                  type="checkbox"
                  checked={assignForm.employee_ids.includes(emp.id)}
                  onChange={() => setAssignForm((prev) => ({
                    ...prev,
                    employee_ids: prev.employee_ids.includes(emp.id)
                      ? prev.employee_ids.filter((id) => id !== emp.id)
                      : [...prev.employee_ids, emp.id],
                  }))}
                />
                {emp.name}
              </label>
            ))}
          </div>
          {assignMutation.isError && <p className="text-sm text-error">{getErrorMessage(assignMutation.error)}</p>}
          <button type="submit" disabled={assignMutation.isPending || !assignForm.employee_ids.length} className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary">تعيين</button>
        </form>
      </Modal>
    </div>
  )
}
