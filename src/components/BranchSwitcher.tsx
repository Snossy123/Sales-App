import { useMutation } from '@tanstack/react-query'
import { useContextStore } from '../stores/contextStore'
import { useAuthStore } from '../stores/authStore'
import { canPickAdministration, canPickBranch } from '../lib/dataScope'
import { persistActiveBranch } from '../lib/activeBranch'
import { Icon } from './Icon'

const ADMIN_SWITCHER_TOOLTIP = 'الإدارة النشطة للعمل — تُصفّي قائمة فروع العمل التابعة لها'
const BRANCH_SWITCHER_TOOLTIP =
  'فرع العمل النشط لعمليات البيع والتعاقد والمخزون — مستقل عن نطاق عرض لوحة التحكم'

export function BranchSwitcher() {
  const user = useAuthStore((s) => s.user)
  const departmentId = useAuthStore((s) => s.departmentId)
  const branchId = useAuthStore((s) => s.branchId)
  const setDepartmentId = useAuthStore((s) => s.setDepartmentId)
  const {
    departments,
    departmentsLoading,
    branches,
    branchesLoading,
    selectBranch,
  } = useContextStore()

  const saveMutation = useMutation({
    mutationFn: async (nextBranchId: number) => {
      if (!user) return
      await persistActiveBranch(nextBranchId)
    },
  })

  if (!canPickBranch(user)) {
    const lockedBranch = branchId != null ? branches.find((b) => b.id === branchId) : undefined
    const lockedName = lockedBranch?.name_ar || lockedBranch?.name || user?.branch?.name_ar || user?.branch?.name
    if (!lockedName) return null
    return (
      <div className="flex flex-wrap items-center gap-xs text-xs sm:text-sm" title="فرع العمل مقفول على فرعك. تبديل الفرع غير متاح لهذا الدور.">
        <Icon name="store" size={16} className="text-primary no-flip" />
        <span className="text-on-surface-variant">فرع العمل</span>
        <span className="font-medium text-on-surface">{lockedName}</span>
        <span className="text-on-surface-variant">التبديل غير متاح لهذا الدور</span>
      </div>
    )
  }

  const userCanPickAdmin = canPickAdministration(user)
  const activeBranch = branchId != null ? branches.find((b) => b.id === branchId) : undefined
  const activeDepartmentId = userCanPickAdmin
    ? (departmentId ??
      activeBranch?.administration_id ??
      departments[0]?.id ??
      null)
    : null

  const visibleBranches =
    userCanPickAdmin && activeDepartmentId != null
      ? branches.filter(
          (b) => (b.administration_id) === activeDepartmentId,
        )
      : branches

  const selectedBranchValue =
    branchId != null && visibleBranches.some((b) => b.id === branchId) ? branchId : ''

  const handleAdministrationChange = (nextAdminId: number) => {
    setDepartmentId(nextAdminId)
    const firstBranch = branches.find(
      (b) => (b.administration_id) === nextAdminId,
    )
    if (firstBranch) {
      selectBranch(firstBranch.id)
      saveMutation.mutate(firstBranch.id)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-sm">
      {userCanPickAdmin && departments.length > 0 && (
        <label className="flex items-center gap-xs text-xs sm:text-sm" title={ADMIN_SWITCHER_TOOLTIP}>
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-on-surface-variant">
            <Icon name="business" size={16} className="text-primary no-flip" />
            <span>الإدارة</span>
          </span>
          <select
            value={activeDepartmentId ?? ''}
            aria-label="الإدارة"
            title={ADMIN_SWITCHER_TOOLTIP}
            onChange={(e) => handleAdministrationChange(Number(e.target.value))}
            disabled={departmentsLoading || departments.length === 0 || saveMutation.isPending}
            className="min-w-[115px] rounded border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none sm:text-sm"
          >
            <option value="" disabled>
              اختر الإدارة
            </option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name_ar || d.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="flex items-center gap-xs text-xs sm:text-sm" title={BRANCH_SWITCHER_TOOLTIP}>
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-on-surface-variant">
          <Icon name="store" size={16} className="text-primary no-flip" />
          <span>فرع العمل</span>
        </span>
        <select
          value={selectedBranchValue}
          aria-label="فرع العمل"
          title={BRANCH_SWITCHER_TOOLTIP}
          onChange={(e) => {
            const nextBranchId = Number(e.target.value)
            selectBranch(nextBranchId)
            saveMutation.mutate(nextBranchId)
          }}
          disabled={branchesLoading || visibleBranches.length === 0 || saveMutation.isPending}
          className="min-w-[125px] rounded border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none sm:text-sm"
        >
          <option value="" disabled>
            {visibleBranches.length === 0 ? 'لا توجد فروع' : 'اختر الفرع'}
          </option>
          {visibleBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name_ar || b.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
