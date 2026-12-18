import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { CustomerReferralRewards } from '../api/types'

export function useCustomerReferralRewards(customerId?: number | null) {
  return useQuery({
    queryKey: ['customers', customerId, 'referral-rewards'],
    enabled: Boolean(customerId),
    queryFn: async () => {
      const { data } = await api.get<CustomerReferralRewards>(`/customers/${customerId}/referral-rewards`)
      return data
    },
  })
}
