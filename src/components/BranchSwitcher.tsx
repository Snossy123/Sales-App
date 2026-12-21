import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useContextStore } from '../stores/contextStore'
import { useAuthStore } from '../stores/authStore'
import { selectUserDrafts, useProcedureDraftStore } from '../stores/procedureDraftStore'
import { canPickAdministration, canPickBranch } from '../lib/dataScope'
import { persistActiveBranch } from '../lib/activeBranch'
import { Icon } from './Icon'
import { Modal } from './Modal'

const ADMIN_SWITCHER_TOOLTIP = 'الإدارة النشطة للعمل — تُصفّي قائمة فروع العمل التابعة لها'
const BRANCH_SWITCHER_TOOLTIP =
  'فرع العمل النشط لعمليات البيع والتعاقد والمخزون — مستقل عن نطاق إجمالي العملاء (الشركة أو الإدارة)'

type PendingSwitch =
  | { type: 'administration'; id: number; name: string; branchId?: number; branchName?: string }
  | { type: 'branch'; id: number; name: string }

export function BranchSwitcher() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const departmentId = useAuthStore((s) => s.departmentId)
  const branchId = useAuthStore((s) => s.branchId)
  const setDepartmentId = useAuthStore((s) => s.setDepartmentId)
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null)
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
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['gps-stock'] })
      void queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      void queryClient.invalidateQueries({ queryKey: ['installments'] })
      void queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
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
      ? branches.filter((b) => b.administration_id === activeDepartmentId)
      : branches

  const selectedBranchValue =
    branchId != null && visibleBranches.some((b) => b.id === branchId) ? branchId : ''

  const activeDraftCount = selectUserDrafts(useProcedureDraftStore.getState().drafts, user?.id ?? null).length

  const requestAdministrationChange = (nextAdminId: number) => {
    if (nextAdminId === activeDepartmentId) return
    const nextAdmin = departments.find((d) => d.id === nextAdminId)
    const firstBranch = branches.find((b) => b.administration_id === nextAdminId)
    setPendingSwitch({
      type: 'administration',
      id: nextAdminId,
      name: nextAdmin?.name_ar || nextAdmin?.name || `#${nextAdminId}`,
      branchId: firstBranch?.id,
      branchName: firstBranch?.name_ar || firstBranch?.name,
    })
  }

  const requestBranchChange = (nextBranchId: number) => {
    if (nextBranchId === branchId) return
    const nextBranch = visibleBranches.find((b) => b.id === nextBranchId)
    setPendingSwitch({
      type: 'branch',
      id: nextBranchId,
      name: nextBranch?.name_ar || nextBranch?.name || `#${nextBranchId}`,
    })
  }

  const confirmSwitch = () => {
    if (!pendingSwitch) return
    if (pendingSwitch.type === 'administration') {
      setDepartmentId(pendingSwitch.id)
      if (pendingSwitch.branchId) {
        selectBranch(pendingSwitch.branchId)
        saveMutation.mutate(pendingSwitch.branchId)
      }
    } else {
      selectBranch(pendingSwitch.id)
      saveMutation.mutate(pendingSwitch.id)
    }
    setPendingSwitch(null)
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
            onChange={(e) => requestAdministrationChange(Number(e.target.value))}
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
          title={
            branchesLoading
              ? 'جارٍ تحميل الفروع...'
              : visibleBranches.length === 0
                ? 'لا توجد فروع متاحة ضمن هذه الإدارة'
                : BRANCH_SWITCHER_TOOLTIP
          }
          onChange={(e) => requestBranchChange(Number(e.target.value))}
          disabled={branchesLoading || visibleBranches.length === 0 || saveMutation.isPending}
          className="min-w-[125px] rounded border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none sm:text-sm disabled:opacity-60"
        >
          <option value="" disabled>
            {branchesLoading ? 'جارٍ التحميل...' : visibleBranches.length === 0 ? 'لا توجد فروع' : 'اختر الفرع'}
          </option>
          {visibleBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name_ar || b.name}
            </option>
          ))}
        </select>
      </label>

      <Modal
        open={pendingSwitch !== null}
        title="تأكيد تبديل نطاق العمل"
        onClose={() => setPendingSwitch(null)}
      >
        <p className="mb-sm text-sm text-on-surface">
          {pendingSwitch?.type === 'administration'
            ? `هل تريد الانتقال إلى إدارة «${pendingSwitch.name}»${pendingSwitch.branchName ? ` وفرع «${pendingSwitch.branchName}»` : ''}؟`
            : `هل تريد تبديل فرع العمل النشط إلى «${pendingSwitch?.name ?? ''}»؟`}
        </p>
        <p className="mb-sm text-xs text-on-surface-variant">
          يؤثر تبديل فرع العمل على عمليات البيع والمخزون والتعاقد والبيانات المقيدة بالفرع، بينما يبقى إجمالي العملاء على نطاق الشركة أو الإدارة حسب صلاحيتك.
        </p>
        {activeDraftCount > 0 ? (
          <p className="mb-md rounded-lg border border-warning/40 bg-warning/10 px-sm py-xs text-xs text-on-surface">
            يوجد {activeDraftCount} مسودة إدخال غير مكتملة؛ قد تحتاج لمراجعة الفرع المختار بعد التبديل.
          </p>
        ) : null}
        <div className="flex justify-end gap-xs">
          <button
            type="button"
            onClick={() => setPendingSwitch(null)}
            className="rounded-lg border border-outline-variant px-md py-2 text-sm"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={confirmSwitch}
            className="rounded-lg bg-primary px-md py-2 text-sm font-bold text-on-primary"
          >
            تأكيد التبديل
          </button>
        </div>
      </Modal>
    </div>
  )
}
