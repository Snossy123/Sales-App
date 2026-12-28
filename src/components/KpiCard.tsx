import { useId } from 'react'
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
  hintAsTooltip?: boolean
  to?: string
}

export function KpiCard({
  label,
  value,
  icon,
  trend,
  trendUp,
  alert,
  hint,
  hintAsTooltip = false,
  to,
}: KpiCardProps) {
  const tooltipId = useId()
  const showHintTooltip = Boolean(hint && hintAsTooltip)

  const body = (
    <div
      className={`relative flex h-full flex-col rounded-lg border border-outline-variant bg-surface-container-lowest p-md ${
        to ? 'transition-colors hover:border-primary/40' : ''
      }`}
    >
      <div className="mb-sm flex items-start justify-between gap-sm">
        <div className="flex min-w-0 items-center gap-xs">
          <p className="text-sm font-medium text-on-surface-variant">{label}</p>
          {showHintTooltip && (
            <span className="group/hint inline-flex shrink-0">
              <button
                type="button"
                aria-label={`شرح ${label}`}
                aria-describedby={tooltipId}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                }}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-on-surface-variant/75 transition-colors hover:bg-surface-container hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transition-none"
              >
                <Icon name="help" size={16} />
              </button>
              <span
                id={tooltipId}
                role="tooltip"
                className="pointer-events-none invisible absolute inset-x-sm top-11 z-30 rounded-lg bg-inverse-surface px-sm py-xs text-start text-xs font-normal leading-relaxed text-inverse-on-surface opacity-0 shadow-lg transition-opacity duration-150 group-hover/hint:visible group-hover/hint:opacity-100 group-focus-within/hint:visible group-focus-within/hint:opacity-100 motion-reduce:transition-none"
              >
                {hint}
              </span>
            </span>
          )}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            alert ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'
          }`}
        >
          <Icon name={icon} size={20} />
        </div>
      </div>
      <p className="tabular-nums text-2xl font-bold text-on-surface">{value}</p>
      {hint && !hintAsTooltip && <p className="mt-xs text-xs text-on-surface-variant">{hint}</p>}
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
      <Link to={to} className="block h-full text-inherit no-underline">
        {body}
      </Link>
    )
  }
  return body
}
