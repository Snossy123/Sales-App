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
    <div className="flex items-center gap-sm overflow-x-auto border-b border-outline-variant bg-primary/5 px-margin py-1.5">
      <span className="shrink-0 text-xs font-bold text-primary">عروض نشطة</span>
      {rewards.map((promotion) => (
        <span
          key={promotion.id}
          className="shrink-0 rounded-full bg-surface-container-lowest px-sm py-0.5 text-xs text-on-surface"
        >
          {promotion.summary || promotion.name_ar}
        </span>
      ))}
    </div>
  )
}
