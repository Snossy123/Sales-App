import { Icon } from '../Icon'
import { contractCaseStatusLabels, contractCaseTypeLabels } from '../../lib/contractStatus'
import { hoursSince } from '../../lib/relativeTimeAr'

export function CaseStatusBadge({ status }: { status: string }) {
  const key = status?.toLowerCase() ?? ''
  const label = contractCaseStatusLabels[key] ?? status

  if (key === 'open') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-800">
        <Icon name="error" size={14} className="shrink-0" />
        <span>{label}</span>
      </span>
    )
  }
  if (key === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
        <Icon name="schedule" size={14} className="shrink-0" />
        <span>{label}</span>
      </span>
    )
  }
  if (key === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
        <Icon name="check_circle" size={14} className="shrink-0" />
        <span>{label}</span>
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 text-xs font-semibold text-on-surface-variant">
      <Icon name="cancel" size={14} className="shrink-0" />
      <span>{label}</span>
    </span>
  )
}

export function CaseStageChip({
  stage,
  createdAt,
  status,
}: {
  stage?: string | null
  createdAt?: string | null
  status?: string | null
}) {
  const isClosed = status === 'completed' || status === 'cancelled'
  if (stage === 'preliminary' && !isClosed) {
    const hours = hoursSince(createdAt)
    const overdue = hours >= 48
    return (
      <div className="inline-flex flex-wrap items-center gap-1">
        <span
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${
            overdue
              ? 'border-red-300 bg-red-50 text-red-800'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          <Icon name={overdue ? 'warning' : 'pending'} size={13} className="shrink-0" />
          <span>مبدئي</span>
        </span>
        {overdue ? (
          <span className="inline-flex items-center whitespace-nowrap rounded-md bg-red-700 px-1.5 py-0.5 text-[11px] font-bold text-white">
            تجاوز 48 س
          </span>
        ) : null}
      </div>
    )
  }

  if (stage === 'cancelled' || status === 'cancelled') {
    return (
      <span className="inline-flex items-center whitespace-nowrap rounded-md border border-outline-variant bg-surface-container px-2 py-0.5 text-xs font-medium text-on-surface-variant">
        ملغي
      </span>
    )
  }

  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      نهائي
    </span>
  )
}

export function CaseTypeBadge({ caseType }: { caseType: string }) {
  const label = contractCaseTypeLabels[caseType] ?? caseType
  const iconMap: Record<string, string> = {
    support: 'support_agent',
    exchange: 'swap_horiz',
    return: 'assignment_return',
    cancel: 'cancel',
  }
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-surface-container-high px-2 py-0.5 text-xs font-medium text-on-surface">
      <Icon name={iconMap[caseType] ?? 'info'} size={13} className="shrink-0 text-on-surface-variant" />
      <span>{label}</span>
    </span>
  )
}
