import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import { useCustomerReferralRewards } from '../../hooks/useCustomerReferralRewards'

function money(value: string | number) {
  return Number(value).toLocaleString('ar-EG', { numberingSystem: 'latn' })
}

function when(value: string) {
  return value.slice(0, 10)
}

export function CustomerReferralRewardsSection({
  customerId,
  canDeliver,
}: {
  customerId: number
  canDeliver: boolean
}) {
  const queryClient = useQueryClient()
  const rewardsQuery = useCustomerReferralRewards(customerId)
  const rewards = rewardsQuery.data

  const deliver = useMutation({
    mutationFn: async (giftId: number) => {
      await api.post(`/customers/${customerId}/reward-gifts/${giftId}/deliver`)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customers', customerId, 'referral-rewards'] })
    },
  })

  if (rewardsQuery.isLoading) return null
  if (!rewards) return null
  if (
    rewards.available_balance <= 0 &&
    rewards.credits.length === 0 &&
    rewards.coupons.length === 0 &&
    rewards.gifts.length === 0
  ) {
    return null
  }

  return (
    <section className="mb-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
      <h2 className="mb-sm text-lg font-semibold">مكافآت الترشيح</h2>
      <p className="mb-sm text-sm text-on-surface">
        الرصيد الصالح: {money(rewards.available_balance)} ج.م
      </p>
      {deliver.isError && <p className="mb-sm text-sm text-error">{getErrorMessage(deliver.error)}</p>}
      <RewardList title="الأرصدة" rows={rewards.credits.map((credit) => `${money(credit.remaining_amount)} من ${money(credit.amount)} ج.م · حتى ${when(credit.expires_at)} · ${credit.note || ''}`)} />
      <RewardList title="الكوبونات" rows={rewards.coupons.map((coupon) => `${coupon.promotion?.name_ar || 'كوبون'} · ${statusLabel(coupon.status)} · حتى ${when(coupon.expires_at)}`)} />
      <div className="mt-sm">
        <h3 className="mb-xs text-sm font-medium">الهدايا</h3>
        {rewards.gifts.length === 0 ? <p className="text-sm text-on-surface-variant">لا هدايا</p> : null}
        <ul className="space-y-xs">
          {rewards.gifts.map((gift) => (
            <li key={gift.id} className="flex flex-wrap items-center justify-between gap-sm text-sm">
              <span>{gift.gift_name} · {statusLabel(gift.status)} · حتى {when(gift.expires_at)}</span>
              {canDeliver && gift.status === 'available' ? (
                <button
                  type="button"
                  className="rounded-lg bg-primary px-sm py-1 text-xs text-on-primary"
                  disabled={deliver.isPending}
                  onClick={() => deliver.mutate(gift.id)}
                >
                  تم التسليم
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function statusLabel(status: string) {
  if (status === 'available') return 'صالح'
  if (status === 'redeemed') return 'مستخدم'
  if (status === 'delivered') return 'تم التسليم'
  if (status === 'expired') return 'منتهٍ'
  return status
}

function RewardList({ title, rows }: { title: string; rows: string[] }) {
  if (rows.length === 0) return null
  return (
    <div className="mt-sm">
      <h3 className="mb-xs text-sm font-medium">{title}</h3>
      <ul className="space-y-xs text-sm text-on-surface-variant">
        {rows.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ul>
    </div>
  )
}
