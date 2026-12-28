import { Icon } from '../Icon'
import type { BranchViewModel } from '../../lib/branchDashboard'

interface BranchPageHeaderProps {
  branch: BranchViewModel
}

export function BranchPageHeader({ branch }: BranchPageHeaderProps) {
  return (
    <header className="elevation-l1 mb-xl rounded-xl border border-outline-variant bg-surface-container-lowest p-lg">
      <div className="flex flex-col gap-md md:flex-row md:items-center md:justify-between">
        {/* Right side (RTL start): Branch name, status, code */}
        <div className="min-w-0">
          <div className="mb-xs flex flex-wrap items-center gap-sm">
            <span className={`rounded-full px-2.5 py-0.5 font-label-sm uppercase tracking-wider ${branch.statusColor}`}>
              {branch.status}
            </span>
            <span className="flex items-center gap-1 font-mono text-body-sm text-secondary">
              رمز الفرع: <span className="no-flip">{branch.code}</span>
            </span>
          </div>
          <h1 className="font-display-lg text-display-lg text-on-surface">{branch.name}</h1>
        </div>

        {/* Left side (RTL end): Administration, address, phone */}
        <dl className="flex flex-col gap-sm border-t border-outline-variant/60 pt-sm text-sm md:shrink-0 md:items-end md:border-s md:border-t-0 md:ps-lg md:pt-0">
          <div className="flex items-center gap-xs text-on-surface md:flex-row-reverse">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-secondary">
              <Icon name="domain" size={16} className="no-flip" />
            </span>
            <div className="min-w-0 md:text-left">
              <dt className="text-[11px] text-secondary">الإدارة</dt>
              <dd className="font-semibold text-on-surface">{branch.administrationName}</dd>
            </div>
          </div>
          <div className="flex items-center gap-xs text-on-surface md:flex-row-reverse">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-secondary">
              <Icon name="location_on" size={16} className="no-flip" />
            </span>
            <div className="min-w-0 md:text-left">
              <dt className="text-[11px] text-secondary">العنوان</dt>
              <dd className="text-on-surface">{branch.address}</dd>
            </div>
          </div>
          <div className="flex items-center gap-xs text-on-surface md:flex-row-reverse">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-secondary">
              <Icon name="phone" size={16} className="no-flip" />
            </span>
            <div className="min-w-0 md:text-left">
              <dt className="text-[11px] text-secondary">رقم الهاتف</dt>
              <dd dir="ltr" className="font-medium tabular-nums text-on-surface no-flip">
                {branch.phone}
              </dd>
            </div>
          </div>
        </dl>
      </div>
    </header>
  )
}
