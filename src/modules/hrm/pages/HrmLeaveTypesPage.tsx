import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { HrmLeaveType, PaginatedResponse } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { EntityRowActions } from '../../../components/crud/EntityRowActions'
import { getEntityCrudConfig } from '../../../lib/crud/entityCrudRegistry'
import { NumericInput } from '../../../components/ui/NumericInput'
import { formatLeaveMultiplier } from '../lib/labels'

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'

export function HrmLeaveTypesPage() {
  const queryClient = useQueryClient()
  const [panelOpen, setPanelOpen] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [form, setForm] = useState({
    leave_type: '',
    deduction_multiplier: '1',
    is_active: true,
  })
  const [toast, setToast] = useState('')
  const crudConfig = getEntityCrudConfig('hrmLeaveTypes')

  const query = useQuery({
    queryKey: ['hrm', 'leave-types'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<HrmLeaveType>>('/hrm/leave-types', { params: { per_page: 50 } })
      return data.data
    },
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const multiplier = Number(form.deduction_multiplier)
      if (!Number.isFinite(multiplier) || multiplier < 0) {
        throw new Error('معامل الخصم يجب أن يكون رقمًا لا يقل عن صفر')
      }
      const payload = {
        leave_type: form.leave_type.trim(),
        deduction_multiplier: multiplier,
        is_active: form.is_active,
      }
      if (editId) {
        const { data } = await api.put<HrmLeaveType>(`/hrm/leave-types/${editId}`, payload)
        return data
      }
      const { data } = await api.post<HrmLeaveType>('/hrm/leave-types', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hrm', 'leave-types'] })
      setPanelOpen(false)
      setEditId(null)
      setToast('تم حفظ نوع الإجازة')
    },
    onError: (err) => setToast(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditId(null)
    setForm({ leave_type: '', deduction_multiplier: '1', is_active: true })
    setPanelOpen(true)
  }

  const openEdit = (row: HrmLeaveType) => {
    setEditId(row.id)
    setForm({
      leave_type: row.leave_type,
      deduction_multiplier: String(row.deduction_multiplier ?? 0),
      is_active: row.is_active !== false,
    })
    setPanelOpen(true)
  }

  return (
    <div>
      <PageHeader
        title="أنواع الإجازة"
        subtitle="تعريف أنواع الإجازات ومعامل الخصم والحالة"
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
          >
            <Icon name="add" size={18} /> نوع جديد
          </button>
        }
      />
      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<HrmLeaveType & Record<string, unknown>>
          data={(query.data ?? []) as (HrmLeaveType & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          pageSize={10}
          columns={[
            { key: 'leave_type', header: 'النوع' },
            {
              key: 'deduction_multiplier',
              header: 'معامل الخصم',
              className: 'tabular-nums',
              render: (row) => formatLeaveMultiplier(row.deduction_multiplier),
            },
            {
              key: 'is_active',
              header: 'الحالة',
              render: (row) => (
                <StatusBadge
                  status={row.is_active !== false ? 'active' : 'inactive'}
                  label={row.is_active !== false ? 'نشطة' : 'غير نشطة'}
                />
              ),
            },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <EntityRowActions
                  row={row as HrmLeaveType}
                  config={crudConfig}
                  queryKeys={[['hrm', 'leave-types']]}
                  onEdit={openEdit}
                />
              ),
            },
          ]}
        />
      </AsyncState>

      <Modal
        open={panelOpen || editId !== null}
        onClose={() => { setPanelOpen(false); setEditId(null) }}
        title={editId ? 'تعديل نوع إجازة' : 'نوع إجازة جديد'}
      >
        <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate() }} className="space-y-sm">
          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface-variant">اسم النوع</label>
            <input
              placeholder="مثال: راحة أسبوعية، إجازة امتحانات، إجازة مفاجئة"
              value={form.leave_type}
              onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface-variant">معامل الخصم</label>
            <NumericInput
              type="number"
              min="0"
              step="any"
              placeholder="0 أو 1 أو 2"
              value={form.deduction_multiplier}
              onChange={(e) => setForm({ ...form, deduction_multiplier: e.target.value })}
              required
              className={inputClass}
              dir="ltr"
            />
            <p className="mt-1 text-xs text-on-surface-variant">0 = بدون خصم، 1 = خصم يوم، 2 = خصم يومين عن كل يوم إجازة</p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-on-surface-variant">الحالة</label>
            <select
              value={form.is_active ? '1' : '0'}
              onChange={(e) => setForm({ ...form, is_active: e.target.value === '1' })}
              className={inputClass}
            >
              <option value="1">نشطة</option>
              <option value="0">غير نشطة</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary disabled:opacity-50"
          >
            حفظ
          </button>
        </form>
      </Modal>
    </div>
  )
}
