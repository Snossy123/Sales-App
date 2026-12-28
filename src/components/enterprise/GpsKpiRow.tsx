import { Link } from 'react-router-dom'
import { Icon } from '../Icon'
import { gpsKpis as defaultKpis } from '../../data/enterpriseGpsMock'
import type { DepartmentKpi } from '../../lib/departmentDashboard'

interface GpsKpiRowProps {
  kpis?: DepartmentKpi[]
}

export function GpsKpiRow({ kpis = [...defaultKpis] }: GpsKpiRowProps) {
  return (
    <section className="grid grid-cols-1 gap-lg md:grid-cols-2 lg:grid-cols-4">
      {kpis.map((kpi) => {
        const content = (
          <>
            <div className="flex items-start justify-between gap-sm">
              <p className="font-label-sm uppercase tracking-wider text-on-surface-variant">{kpi.label}</p>
              {kpi.to && (
                <Icon
                  name="chevron_left"
                  size={18}
                  className="shrink-0 text-on-surface-variant/60 transition-transform group-hover:-translate-x-0.5 group-hover:text-primary no-flip"
                />
              )}
            </div>
            <p className="font-display-lg tabular-nums text-on-surface">{kpi.value}</p>
            <div className={`flex items-center gap-xs ${kpi.trendColor}`}>
              <Icon name={kpi.trendIcon} size={18} className="no-flip" />
              <span className="font-body-sm font-semibold">{kpi.trendText}</span>
            </div>
          </>
        )

        if (kpi.to) {
          return (
            <Link
              key={kpi.label}
              to={kpi.to}
              className="group flex flex-col gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-lg text-inherit no-underline shadow-sm transition-all hover:border-primary/40 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {content}
            </Link>
          )
        }

        return (
          <div
            key={kpi.label}
            className="flex flex-col gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-lg shadow-sm"
          >
            {content}
          </div>
        )
      })}
    </section>
  )
}
