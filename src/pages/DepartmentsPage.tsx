import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { Administration, PaginatedResponse } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { StatusBadge } from '../components/StatusBadge'
import { ToastBanner } from '../components/ToastBanner'
import { filterDepartments } from '../lib/pageStats'

type Panel = 'create' | 'edit' | 'delete' | null

const emptyForm = { name_ar: '', address: '', phone: '', is_active: true }
const PER_PAGE = 10

export function DepartmentsPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [panel, setPanel] = useState<Panel>(null)
  const [successToast, setSuccessToast] = useState('')
  const [editId, setEditId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Administration | null>(null)
  const [form, setForm] = useState(emptyForm)

  const allQuery = useQuery({
    queryKey: ['administrations', 'admin', 'all'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Administration>>('/administrations', {
        params: { per_page: 100 },
      })
      return data.data
    },
  })

  const filtered = useMemo(
    () => filterDepartments(allQuery.data ?? [], search, statusFilter),
    [allQuery.data, search, statusFilter],
  )

  const paginated = useMemo(() => {
    const start = (page - 1) * PER_PAGE
    return filtered.slice(start, start + PER_PAGE)
  }, [filtered, page])

  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const hasFilters = Boolean(search || statusFilter)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['administrations'] })
    queryClient.invalidateQueries({ queryKey: ['departments'] })
    queryClient.invalidateQueries({ queryKey: ['branches'] })
    queryClient.invalidateQueries({ queryKey: ['inventory'] })
    queryClient.invalidateQueries({ queryKey: ['gps-stock'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const closePanel = () => {
    setPanel(null)
    setEditId(null)
    setDeleteTarget(null)
    setForm(emptyForm)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = { ...form }
      if (panel === 'edit' && editId) {
        const { data } = await api.put<Administration>(`/administrations/${editId}`, payload)
        return data
      }
      const { data } = await api.post<Administration>('/administrations', payload)
      return data
    },
    onSuccess: () => {
      invalidate()
      closePanel()
      setSuccessToast(panel === 'edit' ? 'تم تحديث الإدارة' : 'تم إضافة الإدارة')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/administrations/${id}`)
    },
    onSuccess: () => {
      invalidate()
      closePanel()
      setSuccessToast('تمت أرشفة الإدارة')
    },
  })

  const openEdit = (admin: Administration) => {
    setEditId(admin.id)
    setForm({
      name_ar: admin.name_ar ?? '',
      address: admin.address ?? '',
      phone: admin.phone ?? '',
      is_active: admin.is_active ?? true,
    })
    setPanel('edit')
  }

  const handleSave = (e: FormEvent) => {
    e.preventDefault()
    saveMutation.mutate()
  }

  const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'

  return (
    <div>
      <PageHeader
        title="الإدارات"
        subtitle="إدارة المخزون المركزي وتوزيعه على الفروع"
        actions={
          <button
            type="button"
            onClick={() => { setPanel('create'); setForm(emptyForm); setEditId(null) }}
            className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
          >
            <Icon name="add" size={18} />
            إضافة إدارة
          </button>
        }
      />

      {successToast && (
        <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />
      )}

      <FilterBar
        search={search}
        onSearchChange={(v) => { setSearch(v); setPage(1) }}
        searchPlaceholder="بحث بالاسم أو العنوان أو الهاتف..."
        selects={[
          {
            id: 'status',
            label: 'الحالة',
            value: statusFilter,
            onChange: (v) => { setStatusFilter(v); setPage(1) },
            options: [
              { value: '', label: 'الكل' },
              { value: 'active', label: 'نشط' },
              { value: 'inactive', label: 'غير نشط' },
            ],
          },
        ]}
        showClear={hasFilters}
        onClear={() => { setSearch(''); setStatusFilter(''); setPage(1) }}
      />

      <AsyncState isLoading={allQuery.isLoading} isError={allQuery.isError} error={allQuery.error}>
        <DataTable<Administration & Record<string, unknown>>
          data={paginated as (Administration & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          emptyMessage={hasFilters ? 'لا توجد نتائج مطابقة للفلاتر' : 'لا توجد بيانات'}
          columns={[
            { key: 'name_ar', header: 'الاسم', render: (row) => row.name_ar || row.name },
            { key: 'address', header: 'العنوان', render: (row) => row.address || '—' },
            { key: 'phone', header: 'رقم الهاتف', className: 'tabular-nums', render: (row) => row.phone || '—' },
            {
              key: 'is_active',
              header: 'الحالة',
              render: (row) => (
                <StatusBadge status={row.is_active ? 'active' : 'inactive'} label={row.is_active ? 'نشط' : 'موقوف'} />
              ),
            },
            {
              key: 'actions',
              header: 'إجراءات',
              render: (row) => (
                <div className="flex gap-2">
                  <Link to={`/departments/${row.id}`} className="text-sm text-primary hover:underline">
                    عرض التفاصيل
                  </Link>
                  <button type="button" onClick={() => openEdit(row as Administration)} className="text-sm text-primary hover:underline">
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteTarget(row as Administration)
                      setPanel('delete')
                    }}
                    className="text-sm text-error hover:underline"
                  >
                    أرشفة
                  </button>
                </div>
              ),
            },
          ]}
        />
        <Pagination
          currentPage={page}
          lastPage={lastPage}
          total={filtered.length}
          onPageChange={setPage}
        />
      </AsyncState>

      <Modal
        open={panel === 'create' || panel === 'edit'}
        onClose={closePanel}
        title={panel === 'edit' ? 'تعديل إدارة' : 'إضافة إدارة'}
      >
        {panel === 'create' && (
          <p className="mb-md text-sm text-on-surface-variant">
            يُنشأ مخزن مركزي تلقائياً لمقر هذه الإدارة عند الحفظ — يمكنك مراجعته من صفحة{' '}
            <Link to="/inventory/warehouses" className="text-primary hover:underline">المخازن</Link>.
          </p>
        )}
        <form onSubmit={handleSave} className="grid gap-sm sm:grid-cols-2">
          <input
            placeholder="الاسم بالعربية"
            value={form.name_ar}
            onChange={(e) => setForm({ ...form, name_ar: e.target.value })}
            required
            className={`${inputClass} sm:col-span-2`}
          />
          <input
            placeholder="العنوان"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className={`${inputClass} sm:col-span-2`}
          />
          <input
            placeholder="رقم الهاتف"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            dir="ltr"
            className={inputClass}
          />
          <label className="flex items-center gap-xs text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            نشط
          </label>
          {saveMutation.isError && (
            <p className="text-sm text-error sm:col-span-2">{getErrorMessage(saveMutation.error)}</p>
          )}
          <div className="flex gap-sm sm:col-span-2">
            <button type="submit" disabled={saveMutation.isPending} className="rounded-lg bg-secondary px-md py-2 text-sm font-bold text-on-secondary">
              {saveMutation.isPending ? 'جاري الحفظ...' : 'حفظ'}
            </button>
            <button type="button" onClick={closePanel} className="rounded-lg border px-md py-2 text-sm">إلغاء</button>
          </div>
        </form>
      </Modal>

      <Modal open={panel === 'delete'} onClose={closePanel} title="تأكيد الأرشفة" size="sm">
        <p className="mb-md text-sm text-on-surface-variant">
          ستُعطّل إدارة &quot;{deleteTarget?.name_ar || deleteTarget?.name}&quot; وفروعها ومخازنها، مع الاحتفاظ بالمخزون والسجلات.
        </p>
        {deleteMutation.isError && (
          <p role="alert" className="mb-sm text-sm text-error">{getErrorMessage(deleteMutation.error)}</p>
        )}
        <div className="flex gap-sm">
          <button
            type="button"
            disabled={deleteMutation.isPending || !deleteTarget}
            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            className="rounded-lg bg-error px-md py-2 text-sm font-bold text-on-primary disabled:opacity-50"
          >
            {deleteMutation.isPending ? 'جارٍ الأرشفة...' : 'أرشفة'}
          </button>
          <button type="button" onClick={closePanel} className="rounded-lg border px-md py-2 text-sm">إلغاء</button>
        </div>
      </Modal>
    </div>
  )
}
