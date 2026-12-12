import { Navigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { DepartmentDashboardView } from '../../components/enterprise/DepartmentDashboardView'
import { useAuthStore } from '../../stores/authStore'
import { getUserAdministrationId, isAnyAdmin, isSuperAdmin } from '../../lib/access'
import { useContextStore } from '../../stores/contextStore'

export function GpsManagementPage() {
  const user = useAuthStore((s) => s.user)
  const departmentId = useAuthStore((s) => s.departmentId)
  const departments = useContextStore((s) => s.departments)
  const departmentsLoading = useContextStore((s) => s.departmentsLoading)
  const administrationId = isSuperAdmin(user)
    ? departments.find(({ id }) => id === departmentId)?.id ?? departments[0]?.id
    : getUserAdministrationId(user)

  if (!user || !isAnyAdmin(user)) {
    return <Navigate to="/" replace />
  }

  if (!administrationId) {
    if (isSuperAdmin(user) && departmentsLoading) return null
    return <Navigate to={isSuperAdmin(user) ? '/departments' : '/'} replace />
  }

  return (
    <DepartmentDashboardView
      administrationId={administrationId}
      renderBreadcrumb={() => (
        <div className="flex flex-wrap items-center gap-xs text-on-surface-variant">
          <span className="font-body-sm text-body-sm">الإدارة</span>
          <Icon name="chevron_right" size={14} className="rotate-180" />
          <span className="font-body-sm text-body-sm font-bold text-on-surface">لوحة الإدارة</span>
        </div>
      )}
    />
  )
}
