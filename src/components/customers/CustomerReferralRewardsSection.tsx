import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import { useCustomerReferralRewards } from '../../hooks/useCustomerReferralRewards'

function money(value: string | number) {
  return Number(value).toLocaleString('ar-EG', { numberingSystem: 'latn' })
}

function when(value?: string | null) {
  return value ? value.slice(0, 10) : '-'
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
  const wallet = rewards?.installation_wallet
  const [cashCount, setCashCount] = useState<string>('')

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['customers', customerId, 'referral-rewards'] })
  }

  const deliver = useMutation({
    mutationFn: async (giftId: number) => {
      await api.post(`/customers/${customerId}/reward-gifts/${giftId}/deliver`)
    },
    onSuccess: invalidate,
  })

  const redeem = useMutation({
    mutationFn: async (payload: { type: 'cash' | 'service' | 'gift'; promotion_id?: number; credits_count?: number }) => {
      await api.post(`/customers/${customerId}/installation-credits/redeem`, payload)
    },
    onSuccess: () => {
      setCashCount('')
      invalidate()
    },
  })

  if (rewardsQuery.isLoading) {
    return (
      <section className="mb-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
        <h2 className="mb-xs text-lg font-semibold">مكافآت ورصيد التركيبات</h2>
        <p className="text-sm text-on-surface-variant">جاري تحميل رصيد التركيبات...</p>
      </section>
    )
  }

  if (rewardsQuery.isError) {
    return (
      <section className="mb-md rounded-xl border border-error/40 bg-surface-container-lowest p-md">
        <h2 className="mb-xs text-lg font-semibold">مكافآت ورصيد التركيبات</h2>
        <p className="text-sm text-error">{getErrorMessage(rewardsQuery.error)}</p>
      </section>
    )
  }

  if (!rewards) {
    return (
      <section className="mb-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
        <h2 className="mb-xs text-lg font-semibold">مكافآت ورصيد التركيبات</h2>
        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm text-sm text-on-surface-variant">
          لا توجد أرصدة تركيبات أو عمليات صرف أو خصومات أقساط تلقائية مسجلة لهذا العميل حتى الآن.
        </div>
      </section>
    )
  }

  const hasWalletData = Boolean(wallet && (wallet.credits.length > 0 || wallet.redemptions.length > 0))
  const hasLegacyData =
    rewards.available_balance > 0 ||
    rewards.credits.length > 0 ||
    rewards.coupons.length > 0 ||
    rewards.gifts.length > 0

  return (
    <section className="mb-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
      <h2 className="mb-sm text-lg font-semibold">مكافآت ورصيد التركيبات</h2>
      <p className="mb-sm text-sm text-on-surface">
        الرصيد النقدي الصالح: {money(rewards.available_balance)} ج.م
      </p>

      {!hasWalletData && !hasLegacyData && (
        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm text-sm text-on-surface-variant">
          لا توجد أرصدة تركيبات أو عمليات صرف أو خصومات أقساط تلقائية مسجلة لهذا العميل حتى الآن.
        </div>
      )}

      {(deliver.isError || redeem.isError) && (
        <p className="mb-sm text-sm text-error">
          {getErrorMessage(deliver.error ?? redeem.error)}
        </p>
      )}

      {wallet && hasWalletData && (
        <div className="mb-md space-y-sm rounded-lg border border-outline-variant/60 p-sm">
          <div className="flex flex-wrap items-center gap-md text-sm">
            <span>التركيبات المتاحة: <strong>{wallet.available_count}</strong></span>
            <span>مجموع القيمة النقدية: <strong>{money(wallet.total_cash_value)} ج.م</strong></span>
            {wallet.has_active_installments && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                على العميل أقساط قائمة — الأولوية لسداد الأقساط
              </span>
            )}
          </div>

          {canDeliver && (wallet.can_redeem_cash || wallet.can_redeem_offers) && (
            <div className="flex flex-wrap items-center gap-sm pt-xs">
              {wallet.can_redeem_cash && (
                <div className="flex items-center gap-xs">
                  <input
                    type="number"
                    min={1}
                    max={wallet.cashable_count}
                    placeholder={`الكل (${wallet.cashable_count})`}
                    value={cashCount}
                    onChange={(e) => setCashCount(e.target.value)}
                    className="w-24 rounded border border-outline-variant px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    className="rounded-lg bg-primary px-sm py-1 text-xs text-on-primary disabled:opacity-50"
                    disabled={redeem.isPending}
                    onClick={() =>
                      redeem.mutate({
                        type: 'cash',
                        credits_count: cashCount ? Number(cashCount) : undefined,
                      })
                    }
                  >
                    {wallet.has_active_installments ? 'خصم من الأقساط الآن' : 'تحويل لرصيد نقدي الآن'}
                  </button>
                </div>
              )}

              {wallet.options.services.map((service) => (
                <button
                  key={`svc-${service.id}`}
                  type="button"
                  className="rounded-lg border border-primary px-sm py-1 text-xs text-primary disabled:opacity-40"
                  disabled={!service.eligible || redeem.isPending}
                  onClick={() => redeem.mutate({ type: 'service', promotion_id: service.id })}
                >
                  صرف خدمة: {service.name_ar} ({service.required_installations})
                </button>
              ))}

              {wallet.options.gifts.map((gift) => (
                <button
                  key={`gift-${gift.id}`}
                  type="button"
                  className="rounded-lg border border-secondary px-sm py-1 text-xs text-secondary disabled:opacity-40"
                  disabled={!gift.eligible || redeem.isPending}
                  onClick={() => redeem.mutate({ type: 'gift', promotion_id: gift.id })}
                >
                  صرف هدية: {gift.gift_name || gift.name_ar} ({gift.required_installations})
                </button>
              ))}
            </div>
          )}

          {wallet.credits.length > 0 && (
            <div className="pt-xs">
              <h3 className="mb-xs text-xs font-semibold">دفتر أرصدة التركيبات</h3>
              <ul className="space-y-xs text-xs text-on-surface-variant">
                {wallet.credits.map((credit) => (
                  <li key={credit.id} className="flex flex-wrap items-center gap-xs">
                    <span>#{credit.referral_lead_id} ({credit.source_name || 'ترشيح'})</span>
                    <span>· {money(credit.locked_cash_value)} ج.م</span>
                    <span>· {creditStatusLabel(credit.status)}</span>
                    <span>· ينتهي {when(credit.expires_at)}</span>
                    {credit.status === 'available' && <span>({credit.days_remaining} يوم متبقٍ)</span>}
                    {credit.reconciliation_note && (
                      <span className="text-error">· {credit.reconciliation_note}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {wallet.redemptions.length > 0 && (
            <div className="pt-xs">
              <h3 className="mb-xs text-xs font-semibold">سجل عمليات الصرف</h3>
              <ul className="space-y-xs text-xs text-on-surface-variant">
                {wallet.redemptions.map((r) => (
                  <li key={r.id}>
                    {redemptionTypeLabel(r.redemption_type)}
                    {r.is_auto_installment ? ' (تلقائي للأقساط)' : ''}
                    {' · '}{r.credits_count} تركيبة
                    {Number(r.installment_applied_amount) > 0 ? ` · مخصوم أقساط: ${money(r.installment_applied_amount)} ج.م` : ''}
                    {Number(r.credit_balance_amount) > 0 ? ` · فائض رصيد: ${money(r.credit_balance_amount)} ج.م` : ''}
                    {r.promotion_snapshot?.name_ar ? ` · ${r.promotion_snapshot.name_ar}` : ''}
                    {' · '}{when(r.redeemed_at)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <RewardList
        title="الأرصدة النقدية (صلاحية 30 يومًا)"
        rows={rewards.credits.map((credit) => `${money(credit.remaining_amount)} من ${money(credit.amount)} ج.م · حتى ${when(credit.expires_at)} · ${credit.note || ''}`)}
      />
      <RewardList
        title="الكوبونات السابقة"
        rows={rewards.coupons.map((coupon) => `${coupon.promotion?.name_ar || 'كوبون'} · ${statusLabel(coupon.status)} · حتى ${when(coupon.expires_at)}`)}
      />
      {rewards.gifts.length > 0 && (
        <div className="mt-sm">
          <h3 className="mb-xs text-sm font-medium">الهدايا السابقة</h3>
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
      )}
    </section>
  )
}

function creditStatusLabel(status: string) {
  if (status === 'available') return 'متاح'
  if (status === 'redeemed') return 'مصروف'
  if (status === 'expired') return 'منتهي'
  if (status === 'cancelled') return 'ملغي'
  return status
}

function redemptionTypeLabel(type: string) {
  if (type === 'cash') return 'فلوس / رصيد'
  if (type === 'service') return 'خدمة مجانية'
  if (type === 'gift') return 'هدية'
  return type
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
