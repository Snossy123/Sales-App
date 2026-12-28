import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { Administration, Branch, PaginatedResponse } from '../../api/types'
import { AsyncState } from '../AsyncState'
import { Modal } from '../Modal'
import { ToastBanner } from '../ToastBanner'
import { GpsKpiRow } from './GpsKpiRow'
import { DeviceHealthCards } from './DeviceHealthCards'
import { GpsDeviceTable } from './GpsDeviceTable'
import { buildDepartmentDashboard } from '../../lib/departmentDashboard'
import { formatNumber } from '../../lib/format'
import { userCanPerform } from '../../lib/access'
import { canAccessRoute } from '../../lib/permissions'
import { useAuthStore } from '../../stores/authStore'

interface DepartmentDashboardViewProps {
  administrationId: number
  renderBreadcrumb: (adminName: string) => ReactNode
}

const EMPTY_BRANCH_FORM = {
  name_ar: '',
  address: '',
  phone: '',
  is_active: true,
}

export function DepartmentDashboardView({
  administrationId,
  renderBreadcrumb,
}: DepartmentDashboardViewProps) {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canAddBranch = userCanPerform(user, 'branches.manage') || userCanPerform(user, 'branches.add')

  const [addOpen, setAddOpen] = useState(false)
  const [branchForm, setBranchForm] = useState(EMPTY_BRANCH_FORM)
  const [successToast, setSuccessToast] = useState('')

  const administrationQuery = useQuery({
    queryKey: ['administrations', administrationId],
    queryFn: async () => {
      const { data } = await api.get<Administration>(`/administrations/${administrationId}`)
      return data
    },
  })

  const branchesQuery = useQuery({
    queryKey: ['branches', 'administration', administrationId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: {
          per_page: 100,
          'filter[administration_id]': administrationId,
        },
      })
      return data.data
    },
  })

  const createBranchMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<Branch>('/branches', {
        administration_id: administrationId,
        name_ar: branchForm.name_ar.trim(),
        address: branchForm.address.trim() || null,
        phone: branchForm.phone.trim() || null,
        is_active: branchForm.is_active,
      })
      return data
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['branches', 'administration', administrationId] })
      void queryClient.invalidateQueries({ queryKey: ['administrations', administrationId] })
      void queryClient.invalidateQueries({ queryKey: ['branches'] })
      setAddOpen(false)
      setBranchForm(EMPTY_BRANCH_FORM)
      setSuccessToast('تم إضافة الفرع بنجاح')
    },
  })

  const administration = administrationQuery.data
  const branches = useMemo(() => branchesQuery.data ?? [], [branchesQuery.data])

  const dashboard = useMemo(() => {
    if (!administration) return null
    const canInv = canAccessRoute('/inventory', user)
    return buildDepartmentDashboard(administration, branches, [], {
      inventory: canInv,
      inventoryUnits: canInv,
      invoices: canAccessRoute('/invoices', user),
      branches: canAccessRoute('/branches', user),
      branchInventory: canAccessRoute('/inventory/branch', user),
      movements: canAccessRoute('/inventory/movements', user),
    })
  }, [administration, branches, user])

  const adminName = administration?.name_ar || administration?.name || '...'
  const isLoading = administrationQuery.isLoading || branchesQuery.isLoading
  const isError = administrationQuery.isError || branchesQuery.isError
  const error = administrationQuery.error ?? branchesQuery.error

  const closeAddModal = () => {
    setAddOpen(false)
    setBranchForm(EMPTY_BRANCH_FORM)
    createBranchMutation.reset()
  }

  return (
    <AsyncState isLoading={isLoading} isError={isError} error={error}>
      {administration && dashboard && (
        <div className="space-y-xl pb-4">
          {successToast && (
            <ToastBanner message={successToast} onDismiss={() => setSuccessToast('')} />
          )}

          {renderBreadcrumb(adminName)}

          <section>
            <div>
              <h2 className="font-headline-md text-on-surface">
                لوحة الإدارة — {adminName}
              </h2>
              <div className="mt-sm flex flex-wrap items-center gap-md">
                <span className="rounded border border-outline-variant bg-surface-container-high px-sm py-1 font-label-md text-primary">
                  {administration.code}
                </span>
                {administration.is_active != null && (
                  <span
                    className={`rounded-full px-sm py-0.5 font-label-sm ${
                      administration.is_active
                        ? 'bg-[#EAF6ED] text-[#34A853]'
                        : 'bg-error-container text-error'
                    }`}
                  >
                    {administration.is_active ? 'نشطة' : 'موقوفة'}
                  </span>
                )}
                <span className="font-body-sm text-on-surface-variant">
                  · {formatNumber(branches.length)} فرع
                </span>
              </div>
            </div>
          </section>

          <GpsKpiRow kpis={dashboard.kpis} />
          <DeviceHealthCards
            cards={dashboard.healthCards}
            totalDistributed={dashboard.distributedTotal}
          />
          <GpsDeviceTable
            rows={dashboard.deviceRows}
            totalCount={dashboard.totalBranches}
            administrationName={adminName}
            onAddBranch={canAddBranch ? () => setAddOpen(true) : undefined}
          />

          <Modal
            open={addOpen}
            onClose={closeAddModal}
            title="إضافة فرع جديد"
            footer={
              <div className="flex items-center justify-end gap-sm">
                <button
                  type="button"
                  onClick={closeAddModal}
                  className="rounded-lg border border-outline-variant px-md py-sm font-label-md text-on-surface-variant hover:bg-surface-container"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  form="add-branch-dashboard-form"
                  disabled={createBranchMutation.isPending || !branchForm.name_ar.trim()}
                  className="rounded-lg bg-primary px-md py-sm font-label-md font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {createBranchMutation.isPending ? 'جاري الحفظ...' : 'حفظ الفرع'}
                </button>
              </div>
            }
          >
            <form
              id="add-branch-dashboard-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (!branchForm.name_ar.trim()) return
                createBranchMutation.mutate()
              }}
              className="space-y-md"
            >
              {createBranchMutation.isError && (
                <div className="rounded-lg border border-error/30 bg-error/10 p-sm font-body-sm text-error">
                  {getErrorMessage(createBranchMutation.error)}
                </div>
              )}

              <div>
                <label className="mb-xs block font-label-md text-on-surface">
                  اسم الفرع <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={branchForm.name_ar}
                  onChange={(e) => setBranchForm((f) => ({ ...f, name_ar: e.target.value }))}
                  placeholder="مثال: فرع المهندسين"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-2 font-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-xs block font-label-md text-on-surface">العنوان</label>
                <input
                  type="text"
                  value={branchForm.address}
                  onChange={(e) => setBranchForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="مثال: الجيزة - المهندسين"
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-2 font-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-xs block font-label-md text-on-surface">رقم الهاتف</label>
                <input
                  type="text"
                  dir="ltr"
                  value={branchForm.phone}
                  onChange={(e) => setBranchForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="010..."
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-2 text-right font-body-md text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-sm font-body-sm text-on-surface">
                <input
                  type="checkbox"
                  checked={branchForm.is_active}
                  onChange={(e) => setBranchForm((f) => ({ ...f, is_active: e.target.checked }))}
                  className="h-4 w-4 rounded border-outline-variant text-primary"
                />
                <span>فرع نشط</span>
              </label>
            </form>
          </Modal>
        </div>
      )}
    </AsyncState>
  )
}
