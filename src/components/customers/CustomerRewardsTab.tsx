import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type {
  CustomerRewardApplicationItem,
  InstallationCreditItem,
  InstallationCreditRedemptionItem,
} from '../../api/types'
import { useCustomerReferralRewards } from '../../hooks/useCustomerReferralRewards'
import { formatAccountingMoney } from '../../lib/format'
import { Modal } from '../Modal'
import { StatusBadge } from '../StatusBadge'
import { TextArea } from '../ui/TextArea'

function fmtDate(value?: string | null): string {
  return value ? String(value).slice(0, 10) : '—'
}

function creditStatusLabel(status: string): string {
  if (status === 'available') return 'متاح'
  if (status === 'redeemed') return 'مصروف'
  if (status === 'expired') return 'منتهٍ'
  if (status === 'cancelled') return 'ملغي'
  return status
}

function creditBadge(status: string): string {
  if (status === 'available') return 'active'
  if (status === 'redeemed') return 'paid'
  if (status === 'expired') return 'overdue'
  if (status === 'cancelled') return 'cancelled'
  return 'pending'
}

function redemptionTypeLabel(type: string): string {
  if (type === 'cash') return 'خصم / رصيد نقدي'
  if (type === 'service') return 'خدمة مجانية'
  if (type === 'gift') return 'هدية'
  return type
}

export function CustomerRewardsTab({
  customerId,
  canManage,
}: {
  customerId: number
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const rewardsQuery = useCustomerReferralRewards(customerId)
  const rewards = rewardsQuery.data
  const wallet = rewards?.installation_wallet

  const [cashCount, setCashCount] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [modeFilter, setModeFilter] = useState('all')
  const [selectedCredit, setSelectedCredit] = useState<InstallationCreditItem | null>(null)
  const [reverseTarget, setReverseTarget] = useState<InstallationCreditRedemptionItem | null>(null)
  const [reverseReason, setReverseReason] = useState('')
  const [feedback, setFeedback] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['customers', customerId, 'referral-rewards'] })
    void queryClient.invalidateQueries({ queryKey: ['customer', String(customerId)] })
    void queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
  }

  const redeemMutation = useMutation({
    mutationFn: async (payload: {
      type: 'cash' | 'service' | 'gift'
      promotion_id?: number
      credits_count?: number
    }) => {
      const { data } = await api.post(`/customers/${customerId}/installation-credits/redeem`, payload)
      return data
    },
    onSuccess: () => {
      setCashCount('')
      setErrorMsg('')
      setFeedback('تم تنفيذ الصرف وتحديث الأقساط والرصيد بنجاح.')
      invalidate()
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  })

  const reverseMutation = useMutation({
    mutationFn: async ({ redemptionId, reason }: { redemptionId: number; reason: string }) => {
      const { data } = await api.post(
        `/customers/${customerId}/installation-credits/redemptions/${redemptionId}/reverse`,
        { reason },
      )
      return data
    },
    onSuccess: () => {
      setReverseTarget(null)
      setReverseReason('')
      setErrorMsg('')
      setFeedback('تم عكس عملية الصرف واستعادة الأرصدة وعكس خصم القسط.')
      invalidate()
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  })

  const deliverMutation = useMutation({
    mutationFn: async (giftId: number) => {
      await api.post(`/customers/${customerId}/reward-gifts/${giftId}/deliver`)
    },
    onSuccess: () => {
      setErrorMsg('')
      setFeedback('تم تسليم الهدية.')
      invalidate()
    },
    onError: (err) => setErrorMsg(getErrorMessage(err)),
  })

  const filteredCredits = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (wallet?.credits ?? []).filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false
      if (modeFilter === 'auto' && !c.is_auto) return false
      if (modeFilter === 'manual' && (c.status !== 'redeemed' || c.is_auto)) return false
      if (!q) return true
      const appText = (c.applications ?? [])
        .map((a) => `${a.invoice_number ?? ''} ${a.installment_number ?? ''}`)
        .join(' ')
      const haystack = `${c.id} ${c.referral_lead_id} ${c.source_name ?? ''} ${c.referral_phone ?? ''} ${c.converted_customer_name ?? ''} ${c.promotion_name ?? ''} ${c.actor_name ?? ''} ${appText}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [wallet?.credits, search, statusFilter, modeFilter])

  const filteredRedemptions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (wallet?.redemptions ?? []).filter((r) => {
      if (statusFilter === 'reversed' && r.status !== 'reversed') return false
      if (statusFilter === 'redeemed' && r.status === 'reversed') return false
      if (modeFilter === 'auto' && !r.is_auto_installment) return false
      if (modeFilter === 'manual' && r.is_auto_installment) return false
      if (['cash', 'service', 'gift'].includes(modeFilter) && r.redemption_type !== modeFilter) return false
      if (!q) return true
      const appText = (r.applications ?? [])
        .map((a) => `${a.invoice_number ?? ''} ${a.installment_number ?? ''} ${a.actor_name ?? ''}`)
        .join(' ')
      const haystack = `${r.id} ${r.promotion_snapshot?.name_ar ?? ''} ${r.redeemed_by?.name ?? ''} ${r.reversal_reason ?? ''} ${appText}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [wallet?.redemptions, search, statusFilter, modeFilter])

  if (rewardsQuery.isLoading) {
    return (
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-lg text-center text-sm text-on-surface-variant">
        جاري تحميل بيانات المكافآت...
      </section>
    )
  }

  if (rewardsQuery.isError) {
    return (
      <section className="rounded-xl border border-error/40 bg-error/5 p-md text-sm text-error">
        {getErrorMessage(rewardsQuery.error)}
      </section>
    )
  }

  return (
    <div className="space-y-md" dir="rtl">
      {feedback && (
        <div className="rounded-lg border border-secondary/40 bg-secondary/10 px-md py-sm text-xs font-medium text-secondary">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-error/40 bg-error/5 px-md py-sm text-xs text-error">
          {errorMsg}
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-5">
        <KpiBox
          label="الأرصدة المتاحة"
          value={`${wallet?.available_count ?? 0}`}
          sub={formatAccountingMoney(wallet?.total_cash_value ?? 0)}
          tone="primary"
        />
        <KpiBox
          label="مخصوم على الأقساط (غير نقدي)"
          value={formatAccountingMoney(wallet?.total_applied_to_installments ?? 0)}
          sub={`مصروف: ${wallet?.redeemed_count ?? 0} رصيد`}
          tone="emerald"
        />
        <KpiBox
          label="رصيد نقدي صالح (30 يومًا)"
          value={formatAccountingMoney(rewards?.available_balance ?? 0)}
          sub={`فائض الصرف: ${formatAccountingMoney(wallet?.total_surplus_balance ?? 0)}`}
        />
        <KpiBox
          label="إجمالي المكتسب"
          value={formatAccountingMoney(wallet?.total_earned_value ?? 0)}
          sub={`${wallet?.credits.length ?? 0} سجل`}
        />
        <KpiBox
          label="منتهي / ملغي"
          value={`${wallet?.expired_count ?? 0} / ${wallet?.cancelled_count ?? 0}`}
          sub={wallet?.has_active_installments ? 'توجد أقساط قائمة' : 'لا توجد أقساط قائمة'}
          tone={(wallet?.expired_count ?? 0) > 0 || (wallet?.cancelled_count ?? 0) > 0 ? 'amber' : 'default'}
        />
      </div>

      {/* Redemption Controls */}
      {canManage && wallet && (wallet.can_redeem_cash || wallet.can_redeem_offers) && (
        <section className="rounded-xl border border-primary/30 bg-primary/5 p-md">
          <p className="mb-sm text-xs font-bold text-on-surface">
            إجراءات الصرف المتاحة
            {wallet.has_active_installments ? ' — الأولوية لسداد الأقساط القائمة بخصم غير نقدي مؤكد' : ''}
          </p>
          <div className="flex flex-wrap items-center gap-sm">
            {wallet.can_redeem_cash && (
              <div className="flex items-center gap-xs">
                <input
                  type="number"
                  min={1}
                  max={wallet.cashable_count}
                  placeholder={`الكل (${wallet.cashable_count})`}
                  value={cashCount}
                  onChange={(e) => setCashCount(e.target.value)}
                  className="w-28 rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={redeemMutation.isPending}
                  onClick={() =>
                    redeemMutation.mutate({
                      type: 'cash',
                      credits_count: cashCount ? Number(cashCount) : undefined,
                    })
                  }
                  className="rounded-lg bg-primary px-sm py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {wallet.has_active_installments ? 'خصم غير نقدي من الأقساط الآن' : 'تحويل لرصيد نقدي الآن'}
                </button>
              </div>
            )}
            {wallet.options.services.map((service) => (
              <button
                key={`svc-${service.id}`}
                type="button"
                disabled={!service.eligible || redeemMutation.isPending}
                onClick={() => redeemMutation.mutate({ type: 'service', promotion_id: service.id })}
                className="rounded-lg border border-primary px-sm py-1.5 text-xs font-medium text-primary disabled:opacity-40"
              >
                صرف خدمة: {service.name_ar} ({service.required_installations})
              </button>
            ))}
            {wallet.options.gifts.map((gift) => (
              <button
                key={`gift-${gift.id}`}
                type="button"
                disabled={!gift.eligible || redeemMutation.isPending}
                onClick={() => redeemMutation.mutate({ type: 'gift', promotion_id: gift.id })}
                className="rounded-lg border border-secondary px-sm py-1.5 text-xs font-medium text-secondary disabled:opacity-40"
              >
                صرف هدية: {gift.gift_name || gift.name_ar} ({gift.required_installations})
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث برقم الرصيد، الترشيح، اسم العميل، رقم العقد، العرض أو الفاعل..."
          className="min-w-[220px] flex-1 rounded-lg border border-outline-variant bg-surface px-sm py-1.5 text-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="تصفية بالحالة"
          className="rounded-lg border border-outline-variant bg-surface px-sm py-1.5 text-xs"
        >
          <option value="all">كل الحالات</option>
          <option value="available">متاح</option>
          <option value="redeemed">مصروف</option>
          <option value="expired">منتهٍ</option>
          <option value="cancelled">ملغي</option>
          <option value="reversed">معكوس</option>
        </select>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          aria-label="تصفية بالنوع والفاعل"
          className="rounded-lg border border-outline-variant bg-surface px-sm py-1.5 text-xs"
        >
          <option value="all">كل الأنواع</option>
          <option value="auto">تلقائي (النظام)</option>
          <option value="manual">يدوي</option>
          <option value="cash">خصم / رصيد</option>
          <option value="service">خدمة مجانية</option>
          <option value="gift">هدية</option>
        </select>
      </div>

      {/* Table 1: Credits & Full Chain */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
        <h2 className="mb-sm text-base font-bold text-on-surface">
          دفتر أرصدة المكافآت ({filteredCredits.length})
        </h2>
        {filteredCredits.length === 0 ? (
          <p className="py-md text-center text-sm text-on-surface-variant">
            لا توجد أرصدة مطابقة للفلاتر الحالية.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-outline-variant bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th className="p-2 text-start">الرصيد</th>
                  <th className="p-2 text-start">الترشيح / التركيب</th>
                  <th className="p-2 text-start">العرض</th>
                  <th className="p-2 text-start">القيمة</th>
                  <th className="p-2 text-start">الصرف / الفاعل</th>
                  <th className="p-2 text-start">العقد / القسط (قبل ← بعد)</th>
                  <th className="p-2 text-start">الانتهاء</th>
                  <th className="p-2 text-start">الحالة</th>
                  <th className="p-2 text-start">تفصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {filteredCredits.map((credit) => {
                  const firstApp = credit.applications?.[0]
                  return (
                    <tr key={credit.id}>
                      <td className="p-2 font-mono font-bold">#{credit.id}</td>
                      <td className="p-2">
                        <div>ترشيح #{credit.referral_lead_id} · {credit.source_name || '—'}</div>
                        <div className="text-[11px] text-on-surface-variant tabular-nums">
                          تركيب: {fmtDate(credit.installed_at || credit.earned_at)}
                        </div>
                      </td>
                      <td className="p-2">{credit.promotion_name || '—'}</td>
                      <td className="p-2 whitespace-nowrap font-semibold tabular-nums">
                        {formatAccountingMoney(credit.locked_cash_value)}
                      </td>
                      <td className="p-2">
                        {credit.redemption_id ? (
                          <div>
                            <span className="font-medium">صرف #{credit.redemption_id}</span>
                            <div className="text-[11px] text-on-surface-variant">
                              {credit.is_auto ? 'تلقائي' : 'يدوي'} · {credit.actor_name || '—'}
                            </div>
                          </div>
                        ) : '—'}
                      </td>
                      <td className="p-2">
                        {firstApp ? (
                          <ApplicationMiniCell app={firstApp} extraCount={(credit.applications?.length ?? 0) - 1} />
                        ) : '—'}
                      </td>
                      <td className="p-2 whitespace-nowrap tabular-nums">
                        <div>{fmtDate(credit.expires_at)}</div>
                        {credit.status === 'available' && (
                          <div className="text-[11px] text-on-surface-variant">
                            متبقٍ {credit.days_remaining} يوم
                          </div>
                        )}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <StatusBadge
                          status={creditBadge(credit.status)}
                          label={creditStatusLabel(credit.status)}
                        />
                        {credit.reconciliation_note && (
                          <p className="mt-0.5 max-w-[180px] text-[10px] text-error">
                            {credit.reconciliation_note}
                          </p>
                        )}
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() => setSelectedCredit(credit)}
                          className="font-semibold text-primary hover:underline"
                        >
                          السلسلة
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Table 2: Redemptions & Applications */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
        <h2 className="mb-sm text-base font-bold text-on-surface">
          سجل الصرف وتطبيق الأقساط والعكس ({filteredRedemptions.length})
        </h2>
        {filteredRedemptions.length === 0 ? (
          <p className="py-md text-center text-sm text-on-surface-variant">
            لا توجد عمليات صرف مطابقة.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-outline-variant bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th className="p-2 text-start">الصرف</th>
                  <th className="p-2 text-start">النوع / الفاعل</th>
                  <th className="p-2 text-start">العرض</th>
                  <th className="p-2 text-start">الإجمالي / مخصوم / فائض</th>
                  <th className="p-2 text-start">العقد والأقساط (قبل ← بعد)</th>
                  <th className="p-2 text-start">التاريخ</th>
                  <th className="p-2 text-start">الحالة</th>
                  {canManage && <th className="p-2 text-start">إجراء</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {filteredRedemptions.map((r) => (
                  <tr key={r.id} className={r.status === 'reversed' ? 'opacity-70' : ''}>
                    <td className="p-2 font-mono font-bold">#{r.id}</td>
                    <td className="p-2">
                      <div className="font-medium">{redemptionTypeLabel(r.redemption_type)}</div>
                      <div className="text-[11px] text-on-surface-variant">
                        {r.is_auto_installment ? 'تلقائي (النظام)' : `يدوي · ${r.redeemed_by?.name ?? '—'}`}
                      </div>
                    </td>
                    <td className="p-2">{r.promotion_snapshot?.name_ar || '—'}</td>
                    <td className="p-2 whitespace-nowrap tabular-nums">
                      <div>إجمالي: {formatAccountingMoney(r.total_cash_value)}</div>
                      <div className="text-[11px] text-emerald-800">
                        مخصوم أقساط: {formatAccountingMoney(r.installment_applied_amount)}
                      </div>
                      {Number(r.credit_balance_amount) > 0 && (
                        <div className="text-[11px] text-on-surface-variant">
                          فائض رصيد: {formatAccountingMoney(r.credit_balance_amount)}
                        </div>
                      )}
                    </td>
                    <td className="p-2 space-y-1">
                      {(r.applications ?? []).length === 0 ? (
                        <span className="text-on-surface-variant">—</span>
                      ) : (
                        (r.applications ?? []).map((app, i) => (
                          <ApplicationMiniCell key={app.id ?? `${r.id}-${i}`} app={app} />
                        ))
                      )}
                    </td>
                    <td className="p-2 whitespace-nowrap tabular-nums">{fmtDate(r.redeemed_at)}</td>
                    <td className="p-2 whitespace-nowrap">
                      <StatusBadge
                        status={r.status === 'reversed' ? 'cancelled' : 'paid'}
                        label={r.status === 'reversed' ? 'معكوس' : 'مؤكد'}
                      />
                      {r.reversal_reason && (
                        <p className="mt-0.5 max-w-[160px] text-[10px] text-error">{r.reversal_reason}</p>
                      )}
                    </td>
                    {canManage && (
                      <td className="p-2">
                        {r.can_reverse ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReverseTarget(r)
                              setReverseReason('')
                            }}
                            className="whitespace-nowrap font-semibold text-error hover:underline"
                          >
                            عكس الصرف
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Cash Surplus / Legacy Coupons / Gifts */}
      {rewards && (rewards.credits.length > 0 || rewards.coupons.length > 0 || rewards.gifts.length > 0) && (
        <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md space-y-sm">
          <h2 className="text-base font-bold text-on-surface">الأرصدة النقدية والكوبونات والهدايا</h2>
          {rewards.credits.length > 0 && (
            <div>
              <h3 className="mb-xs text-xs font-bold text-on-surface-variant">الأرصدة النقدية (30 يومًا)</h3>
              <ul className="space-y-1 text-xs">
                {rewards.credits.map((c) => (
                  <li key={c.id} className="flex flex-wrap gap-2">
                    <strong className="tabular-nums">
                      {formatAccountingMoney(c.remaining_amount)} من {formatAccountingMoney(c.amount)}
                    </strong>
                    <span className="text-on-surface-variant">حتى {fmtDate(c.expires_at)}</span>
                    {c.note && <span>· {c.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {rewards.coupons.length > 0 && (
            <div>
              <h3 className="mb-xs text-xs font-bold text-on-surface-variant">الكوبونات</h3>
              <ul className="space-y-1 text-xs">
                {rewards.coupons.map((c) => (
                  <li key={c.id}>
                    {c.promotion?.name_ar || 'كوبون'} · {c.status} · حتى {fmtDate(c.expires_at)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {rewards.gifts.length > 0 && (
            <div>
              <h3 className="mb-xs text-xs font-bold text-on-surface-variant">الهدايا</h3>
              <ul className="space-y-1 text-xs">
                {rewards.gifts.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {g.gift_name} · {g.status} · حتى {fmtDate(g.expires_at)}
                    </span>
                    {canManage && g.status === 'available' && (
                      <button
                        type="button"
                        disabled={deliverMutation.isPending}
                        onClick={() => deliverMutation.mutate(g.id)}
                        className="rounded bg-primary px-sm py-1 text-xs text-on-primary"
                      >
                        تم التسليم
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Full Chain Detail Modal */}
      <Modal
        open={selectedCredit !== null}
        onClose={() => setSelectedCredit(null)}
        title={selectedCredit ? `سلسلة مكافأة الرصيد #${selectedCredit.id}` : ''}
      >
        {selectedCredit && (
          <div className="space-y-sm text-xs" dir="rtl">
            <ol className="space-y-2 border-r-2 border-primary/40 pr-3">
              <li>
                <strong>1. الترشيح:</strong> #{selectedCredit.referral_lead_id} —{' '}
                {selectedCredit.source_name || '—'} ({selectedCredit.referral_phone || '—'})
                {selectedCredit.converted_customer_id && (
                  <>
                    {' · '}
                    <Link
                      to={`/customers/${selectedCredit.converted_customer_id}`}
                      className="text-primary hover:underline"
                    >
                      {selectedCredit.converted_customer_name || `عميل #${selectedCredit.converted_customer_id}`}
                    </Link>
                  </>
                )}
              </li>
              <li>
                <strong>2. التركيب:</strong> {fmtDate(selectedCredit.installed_at || selectedCredit.earned_at)} ·
                الحالة: {selectedCredit.referral_status || '—'}
              </li>
              <li>
                <strong>3. العرض والرصيد:</strong> {selectedCredit.promotion_name || '—'} ·{' '}
                {formatAccountingMoney(selectedCredit.locked_cash_value)} · ينتهي {fmtDate(selectedCredit.expires_at)}
              </li>
              <li>
                <strong>4. الصرف والفاعل:</strong>{' '}
                {selectedCredit.redemption_id
                  ? `صرف #${selectedCredit.redemption_id} (${selectedCredit.is_auto ? 'تلقائي' : 'يدوي'} — ${selectedCredit.actor_name || '—'})`
                  : 'لم يُصرف بعد'}
              </li>
              <li>
                <strong>5. التطبيق على العقود والأقساط:</strong>
                {(selectedCredit.applications ?? []).length === 0 ? (
                  <span className="ms-1 text-on-surface-variant">لا يوجد تطبيق على أقساط</span>
                ) : (
                  <div className="mt-1 space-y-1">
                    {(selectedCredit.applications ?? []).map((app, i) => (
                      <div key={app.id ?? i} className="rounded border border-outline-variant p-2">
                        <ApplicationMiniCell app={app} />
                        {app.reversed_at && (
                          <p className="mt-0.5 text-error">
                            معكوس بتاريخ {fmtDate(app.reversed_at)} · {app.reversal_reason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </li>
              <li>
                <strong>6. الحالة الحالية والتسوية:</strong>{' '}
                {creditStatusLabel(selectedCredit.status)}
                {selectedCredit.reconciliation_note ? ` — ${selectedCredit.reconciliation_note}` : ''}
              </li>
            </ol>
          </div>
        )}
      </Modal>

      {/* Reverse Redemption Modal */}
      <Modal
        open={reverseTarget !== null}
        onClose={() => setReverseTarget(null)}
        title={reverseTarget ? `عكس عملية الصرف #${reverseTarget.id}` : ''}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (reverseTarget && reverseReason.trim().length >= 3) {
              reverseMutation.mutate({ redemptionId: reverseTarget.id, reason: reverseReason.trim() })
            }
          }}
          className="space-y-sm text-sm"
          dir="rtl"
        >
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-sm text-xs text-amber-900">
            سيتم عكس خصم الأقساط غير النقدي المرتبط بهذه العملية، وإلغاء أي فائض غير مستخدم، وإعادة الرصيد لحالته الأصلية (متاح أو منتهٍ حسب تاريخ الانتهاء).
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-bold">سبب العكس (إلزامي للتدقيق) *</span>
            <TextArea
              mode="arabic"
              rows={2}
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="اكتب سبب عكس عملية الصرف..."
              className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
            />
          </label>
          <div className="flex gap-sm">
            <button
              type="submit"
              disabled={reverseMutation.isPending || reverseReason.trim().length < 3}
              className="rounded-lg bg-error px-md py-sm text-xs font-bold text-on-error disabled:opacity-50"
            >
              {reverseMutation.isPending ? 'جاري العكس...' : 'تأكيد عكس الصرف'}
            </button>
            <button
              type="button"
              onClick={() => setReverseTarget(null)}
              className="rounded-lg border border-outline-variant px-md py-sm text-xs"
            >
              إلغاء
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function KpiBox({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string
  value: string
  sub?: string
  tone?: 'default' | 'primary' | 'emerald' | 'amber'
}) {
  const valueClass =
    tone === 'primary'
      ? 'text-primary'
      : tone === 'emerald'
        ? 'text-emerald-800'
        : tone === 'amber'
          ? 'text-amber-800'
          : 'text-on-surface'

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
      <p className="text-xs text-on-surface-variant">{label}</p>
      <p className={`mt-1 text-lg font-bold tabular-nums ${valueClass}`}>{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-on-surface-variant tabular-nums">{sub}</p>}
    </div>
  )
}

function ApplicationMiniCell({
  app,
  extraCount = 0,
}: {
  app: CustomerRewardApplicationItem
  extraCount?: number
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex flex-wrap items-center gap-1">
        {app.sales_invoice_id ? (
          <Link
            to={`/contracts/${app.sales_invoice_id}?tab=installments`}
            className="font-mono font-semibold text-primary hover:underline"
          >
            {app.invoice_number || `#${app.sales_invoice_id}`}
          </Link>
        ) : (
          <span>—</span>
        )}
        <span>· قسط #{app.installment_number ?? app.installment_item_id ?? '—'}</span>
        {extraCount > 0 && <span className="text-[10px] text-on-surface-variant">(+{extraCount})</span>}
      </div>
      <div className="text-[11px] text-on-surface-variant tabular-nums">
        {app.remaining_before != null ? formatAccountingMoney(app.remaining_before) : '—'} ←{' '}
        <strong className="text-on-surface">
          {app.remaining_after != null ? formatAccountingMoney(app.remaining_after) : '—'}
        </strong>
        {' · '}
        {formatAccountingMoney(app.amount)}
      </div>
    </div>
  )
}
