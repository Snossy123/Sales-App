import { Link } from 'react-router-dom'
import type { SalesInvoice } from '../../api/types'
import { installationReviewBadge } from '../../lib/installationReviewStatus'
import { canAccessRoute } from '../../lib/permissions'
import { useAuthStore } from '../../stores/authStore'
import { StatusBadge } from '../StatusBadge'

export function InstallationReservationNotice({ invoice }: { invoice: SalesInvoice }) {
  const user = useAuthStore((s) => s.user)
  if (invoice.contract_status === 'returned' || invoice.contract_status === 'cancelled') {
    return null
  }
  if (invoice.review_status !== 'pending') return null

  const badge = installationReviewBadge(invoice)
  if (!badge) return null

  const reserved = badge.status === 'pending'
  const installPath = canAccessRoute('/support/tasks', user)
    ? '/support/tasks'
    : canAccessRoute('/support/my-tasks', user)
      ? '/support/my-tasks'
      : null

  return (
    <span className="inline-flex flex-wrap items-center gap-xs">
      <StatusBadge status={badge.status} label={badge.label} />
      {reserved ? (
        <span className="text-xs text-on-surface-variant">
          (يتم تنفيذ التركيب أولاً ثم اعتماد المراجعة)
        </span>
      ) : null}
      {reserved && installPath ? (
        <Link
          to={installPath}
          className="text-xs font-medium text-primary hover:underline"
        >
          إتمام التركيب من مهام الدعم
        </Link>
      ) : null}
    </span>
  )
}
