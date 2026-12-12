import { Link, Navigate, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { DepartmentDashboardView } from '../components/enterprise/DepartmentDashboardView'
import { useAuthStore } from '../stores/authStore'
import { canAccessDepartment, isSuperAdmin } from '../lib/access'

export function DepartmentDetailPage() {
  const { id } = useParams<{ id: string }>()
  const administrationId = Number(id)
  const user = useAuthStore((s) => s.user)

  if (!id || Number.isNaN(administrationId)) {
    return <Navigate to="/" replace />
  }

  if (!canAccessDepartment(user, administrationId)) {
    return <Navigate to="/" replace />
  }

  return (
    <DepartmentDashboardView
      administrationId={administrationId}
      renderBreadcrumb={(adminName) => (
        <div className="flex flex-wrap items-center gap-xs text-on-surface-variant">
          {isSuperAdmin(user) ? (
            <>
              <Link to="/departments" className="font-body-sm text-body-sm transition-colors hover:text-primary">
                الإدارات
              </Link>
              <Icon name="chevron_right" size={14} className="rotate-180" />
            </>
          ) : (
            <>
              <span className="font-body-sm text-body-sm">الإدارة</span>
              <Icon name="chevron_right" size={14} className="rotate-180" />
              <span className="font-body-sm text-body-sm">لوحة الإدارة</span>
              <Icon name="chevron_right" size={14} className="rotate-180" />
            </>
          )}
          <span className="font-body-sm text-body-sm font-bold text-on-surface">{adminName}</span>
        </div>
      )}
    />
  )
}
