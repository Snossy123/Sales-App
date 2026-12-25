import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Promotion } from '../api/types'

export function ActiveRewardsBar() {
  const rewardsQuery = useQuery({
    queryKey: ['pricing', 'promotions', 'active-rewards'],
    queryFn: async () => {
      const { data } = await api.get<{ data: Promotion[] }>('/pricing/promotions/active-rewards', {
        skipGlobalLoader: true,
      })
      return data.data ?? []
    },
  })

  const rewards = rewardsQuery.data ?? []
  if (rewards.length === 0) return null

  return (
    <div className="flex items-center gap-xs overflow-x-auto border-b border-outline-variant/60 bg-surface-container-low/70 px-margin py-1 text-xs text-on-surface-variant">
      <span className="shrink-0 font-semibold text-primary">عروض</span>
      {rewards.map((promotion) => (
        <span
          key={promotion.id}
          className="shrink-0 rounded-full border border-outline-variant/60 bg-surface-container-lowest px-2 py-0.5 text-[11px] text-on-surface"
        >
          {promotion.summary || promotion.name_ar}
        </span>
      ))}
    </div>
  )
}
