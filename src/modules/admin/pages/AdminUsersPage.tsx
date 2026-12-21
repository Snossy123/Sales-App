import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { Administration, AdminUser, Branch, PaginatedResponse, AdminRole, Section } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { FilterBar } from '../../../components/FilterBar'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { Pagination } from '../../../components/Pagination'
import { ToastBanner } from '../../../components/ToastBanner'
import { useAuthStore } from '../../../stores/authStore'
import { getScopedDepartmentId, isDepartmentAdmin, isSuperAdmin } from '../../../lib/access'
import { formatRoleLabel } from '../../../lib/roleCatalog'
import { EntityRowActions } from '../../../components/crud/EntityRowActions'
import { getEntityCrudConfig } from '../../../lib/crud/entityCrudRegistry'
import { getAdministrationApiFilters } from '../../../lib/administrationScope'
import { displayEmail } from '../../../lib/pii'
import { logClientAuditEvent } from '../../../lib/listExport'

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'
const PER_PAGE = 15

const emptyForm = {
  name: '',
  email: '',
  create_employee: false,
  disabled: false,
  administration_id: '' as number | '',
  branch_id: '' as number | '',
  branch_ids: [] as number[],
  section_id: '' as number | '',
  role_names: [] as string[],
}

export function AdminUsersPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const scopedAdminId = getScopedDepartmentId(user)
  const isOrgWide = isSuperAdmin(user)
  const [panelOpen, setPanelOpen] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [toast, setToast] = useState('')
  const [inviteUrl, setInviteUrl] = useState('')
  const [formError, setFormError] = useState('')
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [adminFilter, setAdminFilter] = useState(() => (scopedAdminId ? String(scopedAdminId) : ''))
  const [branchFilter, setBranchFilter] = useState('')
  const [sectionFilter, setSectionFilter] = useState('')
  const [showEmails, setShowEmails] = useState(false)
  const crudConfig = getEntityCrudConfig('adminUsers')

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', page, search, adminFilter, branchFilter, sectionFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: PER_PAGE,
        page,
        include: 'administration,branch,branches,section,roles',
      }
      if (search) params['filter[name]'] = search
      if (adminFilter) params['filter[administration_id]'] = Number(adminFilter)
      else Object.assign(params, getAdministrationApiFilters(user))
      if (branchFilter) params['filter[branch_id]'] = Number(branchFilter)
      if (sectionFilter) params['filter[section_id]'] = Number(sectionFilter)
      const { data } = await api.get<PaginatedResponse<AdminUser>>('/admin/users', { params })
      return data
    },
  })

  const administrationsQuery = useQuery({
    queryKey: ['administrations', 'admin-users'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Administration>>('/administrations', { params: { per_page: 100 } })
      return data.data
    },
  })

  const filterBranchesQuery = useQuery({
    queryKey: ['branches', 'admin-users-filter', adminFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = { per_page: 100 }
      if (adminFilter) params['filter[administration_id]'] = Number(adminFilter)
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', { params })
      return data.data
    },
    enabled: Boolean(adminFilter),
  })

  const filterSectionsQuery = useQuery({
    queryKey: ['departments', 'admin-users-filter', branchFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = { per_page: 100 }
      if (branchFilter) params['filter[branch_id]'] = Number(branchFilter)
      const { data } = await api.get<PaginatedResponse<Section>>('/sections', { params })
      return data.data
    },
    enabled: Boolean(branchFilter),
  })

  const formBranchesQuery = useQuery({
    queryKey: ['branches', 'admin-users-form', form.administration_id],
    queryFn: async () => {
      const params: Record<string, string | number> = { per_page: 100 }
      if (form.administration_id) params['filter[administration_id]'] = Number(form.administration_id)
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', { params })
      return data.data
    },
    enabled: panelOpen || editId !== null,
  })

  const formSectionsQuery = useQuery({
    queryKey: ['departments', 'admin-users-form', form.branch_id],
    queryFn: async () => {
      const params: Record<string, string | number> = { per_page: 100 }
      if (form.branch_id) params['filter[branch_id]'] = Number(form.branch_id)
      const { data } = await api.get<PaginatedResponse<Section>>('/sections', { params })
      return data.data
    },
    enabled: (panelOpen || editId !== null) && Boolean(form.branch_id),
  })

  const rolesQuery = useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: async () => {
      const { data } = await api.get<AdminRole[]>('/admin/roles')
      return data
    },
    enabled: panelOpen || editId !== null,
  })

  const saveMutation = useMutation({
    mutationFn: async (): Promise<AdminUser & { invite_url?: string }> => {
      const payload = {
        name: form.name,
        email: form.email,
        administration_id: form.administration_id ? Number(form.administration_id) : undefined,
        branch_id: form.branch_id ? Number(form.branch_id) : undefined,
        branch_ids: form.branch_ids,
        section_id: form.section_id ? Number(form.section_id) : undefined,
        role_names: form.role_names,
      }
      if (editId) {
        const { data } = await api.put<AdminUser>(`/admin/users/${editId}`, { ...payload, disabled: form.disabled })
        return data
      }
      const { data } = await api.post<AdminUser & { invite_url?: string }>('/admin/users', { ...payload, create_employee: form.create_employee })
      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      setPanelOpen(false)
      setEditId(null)
      setForm(emptyForm)
      setFormError('')
      if (data.invite_url) {
        setInviteUrl(data.invite_url)
        setToast('تم إنشاء المستخدم. انسخ رابط الدعوة ليضع كلمة المرور بنفسه.')
      } else {
        setToast('تم حفظ المستخدم')
      }
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  })

  const openEdit = (user: AdminUser) => {
    setEditId(user.id)
    setFormError('')
    setForm({
      name: user.name,
      email: user.email,
      create_employee: false,
      disabled: Boolean(user.disabled_at),
      administration_id: user.administration_id ?? '',
      branch_id: user.branch_id ?? '',
      branch_ids: user.branches?.map((branch) => branch.id) ?? user.allowed_branch_ids ?? [],
      section_id: user.section_id ?? '',
      role_names: user.roles?.map((r) => r.name) ?? [],
    })
  }

  const toggleAllowedBranch = (branchId: number) => {
    setForm((prev) => ({
      ...prev,
      branch_ids: prev.branch_ids.includes(branchId)
        ? prev.branch_ids.filter((id) => id !== branchId)
        : [...prev.branch_ids, branchId],
    }))
  }

  const toggleRole = (name: string) => {
    setForm((prev) => ({
      ...prev,
      role_names: prev.role_names.includes(name)
        ? prev.role_names.filter((r) => r !== name)
        : [...prev.role_names, name],
    }))
  }

  const hasFilters = Boolean(search || adminFilter || branchFilter || sectionFilter)

  const availableRoles = useMemo(
    () => rolesQuery.data ?? [],
    [rolesQuery.data],
  )

  const selectedPermissions = useMemo(() => {
    const keys = new Set<string>()
    for (const roleName of form.role_names) {
      const role = availableRoles.find((item) => item.name === roleName)
      for (const permission of role?.permissions ?? []) {
        keys.add(permission.name)
      }
    }
    return [...keys].sort()
  }, [availableRoles, form.role_names])

  const adminOptions = useMemo(
    () => (administrationsQuery.data ?? []).map((a) => ({ value: String(a.id), label: a.name_ar ?? a.name })),
    [administrationsQuery.data],
  )

  const branchOptions = useMemo(
    () => (filterBranchesQuery.data ?? []).map((b) => ({ value: String(b.id), label: b.name_ar ?? b.name })),
    [filterBranchesQuery.data],
  )

  const sectionOptions = useMemo(
    () => (filterSectionsQuery.data ?? []).map((s) => ({ value: String(s.id), label: s.name_ar ?? s.name })),
    [filterSectionsQuery.data],
  )

  useEffect(() => {
    setPage(1)
  }, [search, adminFilter, branchFilter, sectionFilter])

  useEffect(() => {
    if (!adminFilter) setBranchFilter('')
  }, [adminFilter])

  useEffect(() => {
    if (!branchFilter) setSectionFilter('')
  }, [branchFilter])

  const formFields = (
    <>
      <input placeholder="الاسم" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className={inputClass} />
      <input type="email" placeholder="البريد" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className={inputClass} dir="ltr" />
      <p className="sm:col-span-2 text-sm text-on-surface-variant">
        لن تُكتب كلمة المرور هنا. بعد الحفظ يُرسل رابط دعوة لمرة واحدة يضع فيه المستخدم كلمة مروره.
      </p>
      {editId && editId !== user?.id && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.disabled} onChange={(e) => setForm({ ...form, disabled: e.target.checked })} />
          إيقاف الدخول وإلغاء الجلسات الحالية
        </label>
      )}
      <select
        value={form.administration_id}
        onChange={(e) => setForm({
          ...form,
          administration_id: e.target.value ? Number(e.target.value) : '',
          branch_id: '',
          branch_ids: [],
          section_id: '',
        })}
        disabled={!isOrgWide}
        className={inputClass}
      >
        <option value="">الإدارة</option>
        {(administrationsQuery.data ?? []).map((a) => (
          <option key={a.id} value={a.id}>{a.name_ar ?? a.name}</option>
        ))}
      </select>
      <select
        value={form.branch_id}
        required={!editId && form.create_employee}
        onChange={(e) => setForm({
          ...form,
          branch_id: e.target.value ? Number(e.target.value) : '',
          section_id: '',
        })}
        disabled={!form.administration_id}
        className={inputClass}
      >
        <option value="">الفرع الأساسي</option>
        {(formBranchesQuery.data ?? []).map((b) => (
          <option key={b.id} value={b.id}>{b.name_ar ?? b.name}</option>
        ))}
      </select>
      <div className="sm:col-span-2">
        <p className="mb-xs text-xs text-on-surface-variant">الفروع المسموحة (للموظف المتحرك)</p>
        <div className="flex flex-wrap gap-xs rounded-lg border border-outline-variant p-sm">
          {(formBranchesQuery.data ?? []).length === 0 && (
            <span className="text-xs text-on-surface-variant">اختر الإدارة أولاً</span>
          )}
          {(formBranchesQuery.data ?? []).map((branch) => (
            <label key={branch.id} className="flex cursor-pointer items-center gap-xs rounded-lg border border-outline-variant px-sm py-1 text-sm">
              <input
                type="checkbox"
                checked={form.branch_ids.includes(branch.id)}
                onChange={() => toggleAllowedBranch(branch.id)}
              />
              {branch.name_ar ?? branch.name}
            </label>
          ))}
        </div>
        <p className="mt-xs text-[11px] text-on-surface-variant">
          اتركها فارغة لاستخدام كل فروع الإدارة. الفرع الأساسي يُستخدم للرواتب وHRM.
        </p>
      </div>
      <select
        value={form.section_id}
        onChange={(e) => setForm({ ...form, section_id: e.target.value ? Number(e.target.value) : '' })}
        disabled={!form.branch_id}
        className={inputClass}
      >
        <option value="">القسم</option>
        {(formSectionsQuery.data ?? []).map((s) => (
          <option key={s.id} value={s.id}>{s.name_ar ?? s.name}</option>
        ))}
      </select>
      {!editId && (
        <label className="flex cursor-pointer items-center gap-xs text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={form.create_employee}
            onChange={(e) => setForm({ ...form, create_employee: e.target.checked })}
          />
          إنشاء موظف مرتبط بالمستخدم (يتطلب اختيار الفرع الأساسي)
        </label>
      )}
      <div className="sm:col-span-2">
        <p className="mb-xs text-xs text-on-surface-variant">الأدوار</p>
        <div className="flex flex-wrap gap-xs">
          {(availableRoles).map((role) => (
            <label key={role.id} className="flex cursor-pointer items-center gap-xs rounded-lg border border-outline-variant px-sm py-1 text-sm">
              <input type="checkbox" checked={form.role_names.includes(role.name)} onChange={() => toggleRole(role.name)} />
              {formatRoleLabel(role)}
            </label>
          ))}
        </div>
        {selectedPermissions.length > 0 && (
          <div className="mt-xs">
            <p id="user-effective-permissions-label" className="mb-xs text-xs text-on-surface-variant">الصلاحيات الناتجة</p>
            <div role="region" aria-labelledby="user-effective-permissions-label" tabIndex={0} className="max-h-48 overflow-y-auto overscroll-contain rounded-lg border border-outline-variant p-sm text-[11px] leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
              {selectedPermissions.join(' · ')}
            </div>
          </div>
        )}
      </div>
    </>
  )

  return (
    <div>
      <PageHeader
        title="المستخدمون"
        subtitle={isDepartmentAdmin(user) ? 'إدارة مستخدمي إدارتك فقط' : 'إدارة حسابات الموظفين والأدوار'}
        actions={
          <button type="button" onClick={() => {
            setPanelOpen(true)
            setEditId(null)
            setFormError('')
            setForm({
              ...emptyForm,
              administration_id: scopedAdminId ?? '',
            })
          }} className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary">
            <Icon name="person_add" size={18} /> مستخدم جديد
          </button>
        }
      />
      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}
      {inviteUrl && (
        <div className="mb-md flex flex-wrap items-center gap-sm rounded-lg border border-primary/30 bg-primary/5 p-md">
          <span className="text-sm text-on-surface">رابط الدعوة / إعادة التعيين:</span>
          <code dir="ltr" className="max-w-full truncate text-xs">{inviteUrl}</code>
          <button
            type="button"
            className="rounded-lg border border-primary px-sm py-1 text-xs font-medium text-primary"
            onClick={() => {
              void navigator.clipboard.writeText(inviteUrl)
              setToast('تم نسخ رابط الدعوة')
            }}
          >
            نسخ الرابط
          </button>
        </div>
      )}

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="بحث بالاسم..."
        selects={[
          ...(isOrgWide ? [{
            id: 'administration',
            label: 'الإدارة',
            value: adminFilter,
            options: [{ value: '', label: 'كل الإدارات' }, ...adminOptions],
            onChange: setAdminFilter,
          }] : []),
          {
            id: 'branch',
            label: 'الفرع',
            value: branchFilter,
            options: [{ value: '', label: 'كل الفروع' }, ...branchOptions],
            onChange: setBranchFilter,
          },
          {
            id: 'section',
            label: 'القسم',
            value: sectionFilter,
            options: [{ value: '', label: 'كل الأقسام' }, ...sectionOptions],
            onChange: setSectionFilter,
          },
        ]}
        showClear={hasFilters}
        onClear={() => {
          setSearch('')
          setAdminFilter('')
          setBranchFilter('')
          setSectionFilter('')
        }}
      />

      <AsyncState isLoading={usersQuery.isLoading} isError={usersQuery.isError} error={usersQuery.error}>
        <div className="mb-xs flex justify-end">
          <button
            type="button"
            onClick={() => {
              const next = !showEmails
              setShowEmails(next)
              if (next) {
                void logClientAuditEvent({
                  event: 'sensitive_data_viewed',
                  resource: 'admin_users_emails',
                  row_count: usersQuery.data?.data?.length ?? 0,
                })
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-sm py-1 text-xs font-medium text-primary hover:bg-surface-container-low"
          >
            <Icon name={showEmails ? 'visibility_off' : 'visibility'} size={15} />
            {showEmails ? 'إخفاء البريد الإلكتروني' : 'إظهار البريد الإلكتروني (مسجَّل)'}
          </button>
        </div>
        <DataTable<AdminUser & Record<string, unknown>>
          data={(usersQuery.data?.data ?? []) as (AdminUser & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          columns={[
            { key: 'name', header: 'الاسم' },
            { key: 'email', header: 'البريد', className: 'tabular-nums', render: (row) => displayEmail(row.email, showEmails) },
            {
              key: 'administration',
              header: 'الإدارة',
              render: (row) => row.administration?.name_ar ?? row.administration?.name ?? '—',
            },
            { key: 'branch', header: 'الفرع الأساسي', render: (row) => row.branch?.name_ar ?? row.branch?.name ?? '—' },
            {
              key: 'allowed_branches',
              header: 'فروع مسموحة',
              render: (row) => {
                const count = row.branches?.length ?? row.allowed_branch_ids?.length ?? 0
                return count > 0 ? `${count} فرع` : 'كل الإدارة'
              },
            },
            { key: 'section', header: 'القسم', render: (row) => row.section?.name_ar ?? row.section?.name ?? '—' },
            { key: 'roles', header: 'الأدوار', render: (row) => row.roles?.map((r) => formatRoleLabel(r)).join('، ') ?? '—' },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="text-xs text-primary hover:underline"
                    onClick={() => {
                      api.post<{ invite_url?: string }>(`/admin/users/${row.id}/password-invite`).then(({ data }) => {
                        if (data.invite_url) setInviteUrl(data.invite_url)
                        setToast('انسخ رابط تعيين كلمة المرور وأرسله للمستخدم')
                      }).catch((err) => setFormError(getErrorMessage(err)))
                    }}
                  >
                    دعوة / إعادة تعيين
                  </button>
                  <EntityRowActions
                    row={row}
                    config={crudConfig}
                    queryKeys={[['admin', 'users']]}
                    onEdit={openEdit}
                    showView={false}
                    allowDelete={row.id !== user?.id}
                  />
                </div>
              ),
            },
          ]}
        />
        {usersQuery.data && (
          <Pagination
            currentPage={page}
            lastPage={usersQuery.data.last_page ?? 1}
            total={usersQuery.data.total ?? 0}
            onPageChange={setPage}
          />
        )}
      </AsyncState>

      <Modal open={panelOpen || editId !== null} onClose={() => { setPanelOpen(false); setEditId(null); setFormError('') }} title={editId ? 'تعديل مستخدم' : 'مستخدم جديد'}>
        <div className="flex max-h-[calc(100dvh-10rem)] min-h-0 flex-col">
        {formError && (
          <div className="mb-sm max-h-[20dvh] shrink-0 overflow-y-auto">
            <ToastBanner message={formError} onDismiss={() => setFormError('')} variant="error" />
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); setFormError(''); saveMutation.mutate() }} className="flex min-h-0 flex-col">
          <div className="grid min-h-0 gap-sm overflow-y-auto overscroll-contain pe-1 sm:grid-cols-2">
            {formFields}
          </div>
          <button type="submit" disabled={saveMutation.isPending} className="mt-sm shrink-0 rounded-lg bg-secondary py-2 text-sm font-bold text-on-secondary">
            حفظ
          </button>
        </form>
        </div>
      </Modal>
    </div>
  )
}
