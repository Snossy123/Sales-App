import { Link } from 'react-router-dom'
import { Icon } from './Icon'

interface KpiCardProps {
  label: string
  value: string | number
  icon: string
  trend?: string
  trendUp?: boolean
  alert?: boolean
  hint?: string
  to?: string
}

export function KpiCard({ label, value, icon, trend, trendUp, alert, hint, to }: KpiCardProps) {
  const body = (
    <div className={`rounded-lg border border-outline-variant bg-surface-container-lowest p-md ${to ? 'transition-colors hover:border-primary/40' : ''}`}>
      <div className="mb-sm flex items-start justify-between gap-sm">
        <p className="text-sm font-medium text-on-surface-variant">{label}</p>
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${
            alert ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'
          }`}
        >
          <Icon name={icon} size={20} />
        </div>
      </div>
      <p className="tabular-nums text-2xl font-bold text-on-surface">{value}</p>
      {hint && <p className="mt-xs text-xs text-on-surface-variant">{hint}</p>}
      {trend && (
        <p
          className={`mt-xs text-xs font-medium ${trendUp ? 'text-secondary' : 'text-error'}`}
        >
          {trend}
        </p>
      )}
    </div>
  )
  if (to) {
    return (
      <Link to={to} className="block text-inherit no-underline">
        {body}
      </Link>
    )
  }
  return body
}
