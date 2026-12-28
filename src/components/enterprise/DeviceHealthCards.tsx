import { Link } from 'react-router-dom'
import { Icon } from '../Icon'
import { deviceHealthCards as defaultCards } from '../../data/enterpriseGpsMock'
import type { DepartmentHealthCard } from '../../lib/departmentDashboard'
import { formatNumber } from '../../lib/format'

interface DeviceHealthCardsProps {
  cards?: DepartmentHealthCard[]
  totalDistributed?: number
}

export function DeviceHealthCards({
  cards = [...defaultCards],
  totalDistributed,
}: DeviceHealthCardsProps) {
  const isFiveCards = cards.length === 5
  const gridColsClass = isFiveCards
    ? 'grid grid-cols-1 gap-md md:grid-cols-2 lg:grid-cols-5'
    : 'grid grid-cols-1 gap-lg md:grid-cols-2 lg:grid-cols-4'

  return (
    <section>
      <div className="mb-md flex flex-wrap items-center justify-between gap-sm">
        <h3 className="font-title-lg text-on-surface">حالة الأجهزة الموزّعة على الفروع</h3>
        {totalDistributed != null && (
          <span className="rounded-full border border-outline-variant bg-surface-container-low px-md py-1 font-label-md text-on-surface-variant">
            الإجمالي: {formatNumber(totalDistributed)} جهاز
          </span>
        )}
      </div>
      <div className={gridColsClass}>
        {cards.map((card) => {
          const content = (
            <>
              <div className="min-w-0">
                <p className={`mb-1 font-label-md ${card.labelColor}`}>{card.label}</p>
                <p className={`font-headline-md tabular-nums ${card.valueColor}`}>{card.value}</p>
                {card.subtitle && (
                  <p className="mt-1 truncate font-body-sm text-xs text-on-surface-variant">
                    {card.subtitle}
                  </p>
                )}
              </div>
              <div
                className={`shrink-0 rounded-full bg-white/50 shadow-inner ${
                  isFiveCards ? 'p-sm' : 'p-md'
                }`}
              >
                <Icon name={card.icon} className={`${card.iconColor} no-flip`} />
              </div>
            </>
          )

          const baseClass = `flex items-center justify-between gap-sm rounded-xl border shadow-sm ${
            isFiveCards ? 'p-md' : 'p-lg'
          } ${card.bg} ${card.border}`

          if (card.to) {
            return (
              <Link
                key={card.label}
                to={card.to}
                className={`${baseClass} text-inherit no-underline transition-all hover:shadow-md hover:brightness-[0.98] focus:outline-none focus:ring-2 focus:ring-primary/30`}
              >
                {content}
              </Link>
            )
          }

          return (
            <div key={card.label} className={baseClass}>
              {content}
            </div>
          )
        })}
      </div>
    </section>
  )
}
