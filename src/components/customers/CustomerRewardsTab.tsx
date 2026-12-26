import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type {
  CustomerRewardApplicationItem,
  InstallationCreditItem,
  InstallationCreditRedemptionItem,
} from '../../api/types'
import { useCustomerReferralRewards } from '../../hooks/useCustomerReferralRewards'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { formatAccountingMoney } from '../../lib/format'
import { Icon } from '../Icon'
import { Modal } from '../Modal'
import { StatusBadge } from '../StatusBadge'
import { TextArea } from '../ui/TextArea'

function fmtDate(value?: string | null): string {
  return value ? String(value).slice(0, 10) : '—'
}

function fmtDateTime(value?: string | null): string {
  if (!value) return '—'
  return formatDatetime12hDisplay(value)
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
  const [expandedCreditId, setExpandedCreditId] = useState<number | null>(null)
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

  // Live preview of FIFO cash redemption against eligible installments (before & after)
  const previewPlan = useMemo(() => {
    if (!wallet) return { amount: 0, count: 0, rows: [] as Array<{ invoice_number?: string | null; sales_invoice_id: number; installment_number?: number | null; before: number; applied: number; after: number }>, surplus: 0 }
    const cashable = wallet.credits
      .filter((c) => c.status === 'available' && Number(c.locked_cash_value) > 0)
    const parsedCount = cashCount ? Math.max(0, Math.min(cashable.length, Math.floor(Number(cashCount)))) : cashable.length
    const chosen = cashable.slice(0, parsedCount)
    const totalAmount = chosen.reduce((sum, c) => sum + Number(c.locked_cash_value ?? 0), 0)
    let left = totalAmount
    const rows = []
    for (const item of wallet.eligible_installments_preview ?? []) {
      if (left <= 0.009) break
      const before = Number(item.remaining_before ?? 0)
      const applied = Math.min(left, before)
      if (applied <= 0.009) continue
      rows.push({
        invoice_number: item.invoice_number,
        sales_invoice_id: item.sales_invoice_id,
        installment_number: item.installment_number,
        before,
        applied,
        after: Math.max(0, Math.round((before - applied) * 100) / 100),
      })
      left = Math.max(0, Math.round((left - applied) * 100) / 100)
    }
    return { amount: totalAmount, count: chosen.length, rows, surplus: left }
  }, [wallet, cashCount])

  const filteredCredits = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (wallet?.credits ?? []).filter((c) => {
      if (statusFilter === 'expiring_soon') {
        if (c.status !== 'available' || c.days_remaining > 7) return false
      } else if (statusFilter !== 'all' && statusFilter !== 'reversed' && c.status !== statusFilter) {
        return false
      }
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
      <div className="space-y-md" dir="rtl" aria-busy="true" aria-label="جاري تحميل المكافآت">
        <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-outline-variant bg-surface-container/60" />
          ))}
        </div>
        <div className="h-28 animate-pulse rounded-xl border border-outline-variant bg-surface-container/60" />
        <div className="h-56 animate-pulse rounded-xl border border-outline-variant bg-surface-container/60" />
      </div>
    )
  }

  if (rewardsQuery.isError) {
    return (
      <section role="alert" className="rounded-xl border border-error/40 bg-error/5 p-md text-sm text-error">
        <p className="font-semibold">تعذر تحميل بيانات المكافآت</p>
        <p className="mt-1 text-xs">{getErrorMessage(rewardsQuery.error)}</p>
        <button
          type="button"
          onClick={() => void rewardsQuery.refetch()}
          className="mt-sm rounded-lg border border-error/40 px-sm py-1 text-xs font-medium hover:bg-error/10"
        >
          إعادة المحاولة
        </button>
      </section>
    )
  }

  const expiringSoonCount = wallet?.expiring_soon_count ?? (wallet?.credits ?? []).filter((c) => c.status === 'available' && c.days_remaining <= 7).length
  const expiringSoonValue = wallet?.expiring_soon_value ?? (wallet?.credits ?? []).filter((c) => c.status === 'available' && c.days_remaining <= 7).reduce((s, c) => s + Number(c.locked_cash_value ?? 0), 0)
  const redeemDisabledReason = wallet?.redeem_disabled_reason ?? (!wallet?.can_redeem_cash ? 'لا توجد أرصدة نقدية متاحة للصرف حاليًا.' : null)

  return (
    <div className="space-y-md" dir="rtl">
      {feedback && (
        <div role="status" className="flex items-center justify-between gap-sm rounded-lg border border-emerald-300 bg-emerald-50 px-md py-sm text-xs font-medium text-emerald-900">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} aria-label="إغلاق الرسالة" className="text-emerald-700 hover:text-emerald-950">×</button>
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="flex items-center justify-between gap-sm rounded-lg border border-error/40 bg-error/5 px-md py-sm text-xs text-error">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="إغلاق الخطأ">×</button>
        </div>
      )}

      {/* 5 Clean Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-sm lg:grid-cols-5">
        <KpiBox
          icon="card_giftcard"
          label="متاح"
          value={`${wallet?.available_count ?? 0} رصيد`}
          sub={formatAccountingMoney(wallet?.total_cash_value ?? 0)}
          tone="primary"
        />
        <KpiBox
          icon="check_circle"
          label="مصروف"
          value={`${wallet?.redeemed_count ?? 0} رصيد`}
          sub={`مخصوم: ${formatAccountingMoney(wallet?.total_applied_to_installments ?? 0)}`}
          tone="emerald"
        />
        <KpiBox
          icon="schedule"
          label="يقترب من الانتهاء (7 أيام)"
          value={`${expiringSoonCount} رصيد`}
          sub={expiringSoonCount > 0 ? formatAccountingMoney(expiringSoonValue) : 'لا توجد أرصدة قريبة'}
          tone={expiringSoonCount > 0 ? 'amber' : 'default'}
        />
        <KpiBox
          icon="account_balance_wallet"
          label="رصيد نقدي صالح"
          value={formatAccountingMoney(rewards?.available_balance ?? 0)}
          sub="صلاحية 30 يومًا"
        />
        <KpiBox
          icon="payments"
          label="أقساط مستحقة"
          value={formatAccountingMoney(wallet?.eligible_installments_total ?? 0)}
          sub={wallet?.has_active_installments ? 'الأولوية لسداد الأقساط' : 'لا توجد أقساط قائمة'}
          tone={wallet?.has_active_installments ? 'rose' : 'default'}
        />
      </div>

      {/* Single Clear Redemption Action + Live Before/After Preview */}
      {canManage && wallet && (
        <section className="rounded-xl border border-primary/25 bg-surface-container-lowest p-md shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-md">
            <div className="space-y-1">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-on-surface">
                <Icon name="redeem" size={18} className="text-primary" />
                إجراء الصرف
              </h2>
              <p className="text-xs text-on-surface-variant">
                {wallet.has_active_installments
                  ? 'يُطبّق الصرف كخصم غير نقدي مؤكد على أقدم قسط مستحق (FIFO) دون زيادة التحصيل النقدي في الخزنة.'
                  : 'لا توجد أقساط قائمة — يمكنك تحويل الأرصدة إلى رصيد نقدي صالح لمدة 30 يومًا أو صرف عرض متاح.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-sm">
              <label className="flex items-center gap-1.5 text-xs">
                <span className="text-on-surface-variant">عدد الأرصدة</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, wallet.cashable_count)}
                  disabled={!wallet.can_redeem_cash}
                  placeholder={`الكل (${wallet.cashable_count})`}
                  value={cashCount}
                  onChange={(e) => setCashCount(e.target.value)}
                  className="w-24 rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs tabular-nums disabled:opacity-50"
                />
              </label>
              <button
                type="button"
                disabled={!wallet.can_redeem_cash || redeemMutation.isPending}
                onClick={() =>
                  redeemMutation.mutate({
                    type: 'cash',
                    credits_count: cashCount ? Number(cashCount) : undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-md py-2 text-xs font-bold text-on-primary transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Icon name="bolt" size={16} />
                {redeemMutation.isPending
                  ? 'جاري التنفيذ...'
                  : wallet.has_active_installments
                    ? `خصم ${formatAccountingMoney(previewPlan.amount)} من الأقساط`
                    : `تحويل ${formatAccountingMoney(previewPlan.amount)} لرصيد نقدي`}
              </button>
            </div>
          </div>

          {!wallet.can_redeem_cash && redeemDisabledReason && (
            <p className="mt-sm inline-flex items-center gap-1.5 rounded-lg bg-surface-container-low px-sm py-1.5 text-xs text-on-surface-variant">
              <Icon name="info" size={14} />
              سبب التعطيل: {redeemDisabledReason}
            </p>
          )}

          {/* Live Preview: Target Contract & Installment Before -> After */}
          {wallet.can_redeem_cash && previewPlan.count > 0 && (
            <div className="mt-sm rounded-lg border border-primary/20 bg-primary/5 p-sm text-xs">
              <p className="mb-1.5 font-bold text-primary">
                معاينة التنفيذ ({previewPlan.count} رصيد بإجمالي {formatAccountingMoney(previewPlan.amount)}):
              </p>
              {previewPlan.rows.length > 0 ? (
                <div className="space-y-1">
                  {previewPlan.rows.map((row, idx) => (
                    <div key={`${row.sales_invoice_id}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface-container-lowest px-2.5 py-1.5">
                      <span>
                        عقد <strong className="font-mono">{row.invoice_number || `#${row.sales_invoice_id}`}</strong> · قسط #{row.installment_number ?? '—'}
                      </span>
                      <span className="tabular-nums">
                        المتبقي: {formatAccountingMoney(row.before)} ← <strong className="text-emerald-800">{formatAccountingMoney(row.after)}</strong>
                        <span className="ms-2 text-primary">(خصم {formatAccountingMoney(row.applied)})</span>
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
              {previewPlan.surplus > 0.009 && (
                <p className="mt-1.5 text-on-surface-variant">
                  فائض يُضاف كرصيد نقدي صالح (بنفس تواريخ الانتهاء الأصلية): <strong className="tabular-nums text-on-surface">{formatAccountingMoney(previewPlan.surplus)}</strong>
                </p>
              )}
            </div>
          )}

          {/* Optional Service / Gift Offers with Clear Disabled Reason */}
          {(wallet.options.services.length > 0 || wallet.options.gifts.length > 0) && (
            <div className="mt-sm flex flex-wrap items-center gap-xs border-t border-outline-variant/60 pt-sm">
              {wallet.options.services.map((service) => (
                <button
                  key={`svc-${service.id}`}
                  type="button"
                  disabled={!service.eligible || redeemMutation.isPending}
                  title={
                    !service.eligible
                      ? wallet.has_active_installments
                        ? 'مغلق لوجود أقساط قائمة على العميل'
                        : `يتطلب ${service.required_installations} تركيبة متاحة`
                      : undefined
                  }
                  onClick={() => redeemMutation.mutate({ type: 'service', promotion_id: service.id })}
                  className="rounded-lg border border-primary/40 px-sm py-1 text-xs font-medium text-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  صرف خدمة: {service.name_ar} ({service.required_installations})
                </button>
              ))}
              {wallet.options.gifts.map((gift) => (
                <button
                  key={`gift-${gift.id}`}
                  type="button"
                  disabled={!gift.eligible || redeemMutation.isPending}
                  title={
                    !gift.eligible
                      ? wallet.has_active_installments
                        ? 'مغلق لوجود أقساط قائمة على العميل'
                        : `يتطلب ${gift.required_installations} تركيبة متاحة`
                      : undefined
                  }
                  onClick={() => redeemMutation.mutate({ type: 'gift', promotion_id: gift.id })}
                  className="rounded-lg border border-secondary/40 px-sm py-1 text-xs font-medium text-secondary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  صرف هدية: {gift.gift_name || gift.name_ar} ({gift.required_installations})
                </button>
              ))}
              {wallet.has_active_installments && (
                <span className="text-[11px] text-amber-800">
                  * صرف الخدمات والهدايا معطّل لحين سداد الأقساط القائمة.
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
        <div className="relative min-w-[210px] flex-1">
          <Icon name="search" size={16} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="بحث في المكافآت"
            placeholder="بحث برقم الرصيد، الترشيح، العميل، رقم العقد أو العرض..."
            className="w-full rounded-lg border border-outline-variant bg-surface py-1.5 pe-3 ps-8 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="تصفية بالحالة"
          className="rounded-lg border border-outline-variant bg-surface px-sm py-1.5 text-xs"
        >
          <option value="all">كل الحالات</option>
          <option value="available">متاح</option>
          <option value="expiring_soon">يقترب من الانتهاء (7 أيام)</option>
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
        {(search || statusFilter !== 'all' || modeFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearch('')
              setStatusFilter('all')
              setModeFilter('all')
            }}
            className="rounded-lg border border-outline-variant px-sm py-1.5 text-xs text-on-surface-variant hover:bg-surface-container-low"
          >
            مسح الفلاتر
          </button>
        )}
      </div>

      {/* Table 1: Balances (Sticky Header + Sticky First Col on Desktop, Cards on Mobile) */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
        <div className="mb-sm flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-on-surface">
            دفتر أرصدة المكافآت ({filteredCredits.length})
          </h2>
          <span className="text-[11px] text-on-surface-variant">اضغط «توسيع» لعرض السلسلة الكاملة</span>
        </div>

        {filteredCredits.length === 0 ? (
          <div className="rounded-lg border border-dashed border-outline-variant py-lg text-center">
            <Icon name="card_giftcard" size={28} className="mx-auto mb-xs text-on-surface-variant" />
            <p className="text-sm font-medium text-on-surface-variant">لا توجد أرصدة مطابقة للفلاتر الحالية</p>
          </div>
        ) : (
          <>
            {/* Desktop Sticky Table */}
            <div className="hidden max-h-[420px] overflow-auto rounded-lg border border-outline-variant md:block">
              <table className="w-full min-w-[900px] border-collapse text-start text-xs">
                <thead className="sticky top-0 z-20 border-b border-outline-variant bg-surface-container-low text-on-surface-variant shadow-xs">
                  <tr>
                    <th className="sticky start-0 z-30 bg-surface-container-low p-2.5 text-start font-bold">الرصيد</th>
                    <th className="p-2.5 text-start font-bold">الترشيح / التركيب</th>
                    <th className="p-2.5 text-start font-bold">العرض</th>
                    <th className="p-2.5 text-start font-bold">القيمة</th>
                    <th className="p-2.5 text-start font-bold">الصرف / الفاعل</th>
                    <th className="p-2.5 text-start font-bold">العقد / القسط (قبل ← بعد)</th>
                    <th className="p-2.5 text-start font-bold">الانتهاء والعد التنازلي</th>
                    <th className="p-2.5 text-start font-bold">الحالة</th>
                    <th className="p-2.5 text-start font-bold">السلسلة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {filteredCredits.map((credit) => {
                    const isExpanded = expandedCreditId === credit.id
                    const firstApp = credit.applications?.[0]
                    return (
                      <Fragment key={credit.id}>
                        <tr className="hover:bg-surface-container-low/40">
                          <td className="sticky start-0 z-10 bg-surface-container-lowest p-2.5 font-mono font-bold">
                            #{credit.id}
                          </td>
                          <td className="p-2.5">
                            <div className="font-medium">ترشيح #{credit.referral_lead_id} · {credit.source_name || '—'}</div>
                            <div className="text-[11px] text-on-surface-variant tabular-nums">
                              تركيب: {fmtDateTime(credit.installed_at || credit.earned_at)}
                            </div>
                          </td>
                          <td className="p-2.5">{credit.promotion_name || '—'}</td>
                          <td className="p-2.5 whitespace-nowrap font-semibold tabular-nums">
                            {formatAccountingMoney(credit.locked_cash_value)}
                          </td>
                          <td className="p-2.5">
                            {credit.redemption_id ? (
                              <div>
                                <span className="font-medium">صرف #{credit.redemption_id}</span>
                                <div className="text-[11px] text-on-surface-variant">
                                  {credit.is_auto ? 'تلقائي (النظام)' : 'يدوي'} · {credit.actor_name || '—'}
                                </div>
                              </div>
                            ) : '—'}
                          </td>
                          <td className="p-2.5">
                            {firstApp ? (
                              <ApplicationMiniCell app={firstApp} extraCount={(credit.applications?.length ?? 0) - 1} />
                            ) : '—'}
                          </td>
                          <td className="p-2.5 whitespace-nowrap tabular-nums">
                            <div>{fmtDate(credit.expires_at)}</div>
                            {credit.status === 'available' && (
                              <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                credit.days_remaining <= 7
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-surface-container text-on-surface-variant'
                              }`}>
                                متبقٍ {credit.days_remaining} يوم
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            <StatusBadge status={creditBadge(credit.status)} label={creditStatusLabel(credit.status)} />
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedCreditId(isExpanded ? null : credit.id)}
                                className="font-semibold text-primary hover:underline"
                              >
                                {isExpanded ? 'إخفاء' : 'توسيع'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedCredit(credit)}
                                className="text-on-surface-variant hover:text-primary"
                                aria-label={`تفصيل سلسلة الرصيد #${credit.id}`}
                              >
                                <Icon name="open_in_new" size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-primary/5">
                            <td colSpan={9} className="p-3">
                              <ChainSteps credit={credit} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Layout */}
            <div className="space-y-sm md:hidden">
              {filteredCredits.map((credit) => {
                const isExpanded = expandedCreditId === credit.id
                return (
                  <article key={credit.id} className="rounded-xl border border-outline-variant bg-surface p-sm text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-on-surface">رصيد #{credit.id}</span>
                      <StatusBadge status={creditBadge(credit.status)} label={creditStatusLabel(credit.status)} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-on-surface-variant">{credit.promotion_name || `ترشيح #${credit.referral_lead_id}`}</span>
                      <strong className="tabular-nums text-primary">{formatAccountingMoney(credit.locked_cash_value)}</strong>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-variant tabular-nums">
                      <span>تركيب: {fmtDate(credit.installed_at || credit.earned_at)}</span>
                      <span>انتهاء: {fmtDate(credit.expires_at)}</span>
                      {credit.status === 'available' && (
                        <span className={credit.days_remaining <= 7 ? 'font-bold text-amber-800' : ''}>
                          متبقٍ {credit.days_remaining} يوم
                        </span>
                      )}
                    </div>
                    {credit.applications?.[0] && (
                      <div className="mt-2 rounded-lg bg-surface-container-lowest p-2">
                        <ApplicationMiniCell app={credit.applications[0]} extraCount={(credit.applications.length ?? 0) - 1} />
                      </div>
                    )}
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedCreditId(isExpanded ? null : credit.id)}
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-primary"
                    >
                      <Icon name={isExpanded ? 'expand_less' : 'expand_more'} size={16} />
                      {isExpanded ? 'إخفاء السلسلة' : 'عرض السلسلة الكاملة'}
                    </button>
                    {isExpanded && (
                      <div className="mt-2 border-t border-outline-variant pt-2">
                        <ChainSteps credit={credit} />
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </>
        )}
      </section>

      {/* Table 2: Redemptions Timeline */}
      <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
        <h2 className="mb-sm text-base font-bold text-on-surface">
          سجل الصرف وتطبيق الأقساط والعكس ({filteredRedemptions.length})
        </h2>
        {filteredRedemptions.length === 0 ? (
          <p className="py-md text-center text-sm text-on-surface-variant">
            لا توجد عمليات صرف مطابقة.
          </p>
        ) : (
          <>
            <div className="hidden max-h-[380px] overflow-auto rounded-lg border border-outline-variant md:block">
              <table className="w-full min-w-[820px] border-collapse text-start text-xs">
                <thead className="sticky top-0 z-20 border-b border-outline-variant bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="sticky start-0 z-30 bg-surface-container-low p-2.5 text-start font-bold">الصرف</th>
                    <th className="p-2.5 text-start font-bold">النوع / الفاعل</th>
                    <th className="p-2.5 text-start font-bold">العرض</th>
                    <th className="p-2.5 text-start font-bold">الإجمالي / مخصوم / فائض</th>
                    <th className="p-2.5 text-start font-bold">العقد والأقساط (قبل ← بعد)</th>
                    <th className="p-2.5 text-start font-bold">التاريخ والوقت</th>
                    <th className="p-2.5 text-start font-bold">الحالة</th>
                    {canManage && <th className="p-2.5 text-start font-bold">إجراء</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/60">
                  {filteredRedemptions.map((r) => (
                    <tr key={r.id} className={r.status === 'reversed' ? 'opacity-70' : 'hover:bg-surface-container-low/40'}>
                      <td className="sticky start-0 z-10 bg-surface-container-lowest p-2.5 font-mono font-bold">#{r.id}</td>
                      <td className="p-2.5">
                        <div className="font-medium">{redemptionTypeLabel(r.redemption_type)}</div>
                        <div className="text-[11px] text-on-surface-variant">
                          {r.is_auto_installment ? 'تلقائي (النظام)' : `يدوي · ${r.redeemed_by?.name ?? '—'}`}
                        </div>
                      </td>
                      <td className="p-2.5">{r.promotion_snapshot?.name_ar || '—'}</td>
                      <td className="p-2.5 whitespace-nowrap tabular-nums">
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
                      <td className="space-y-1 p-2.5">
                        {(r.applications ?? []).length === 0 ? '—' : (r.applications ?? []).map((app, i) => (
                          <ApplicationMiniCell key={app.id ?? `${r.id}-${i}`} app={app} />
                        ))}
                      </td>
                      <td className="p-2.5 whitespace-nowrap tabular-nums">{fmtDateTime(r.redeemed_at)}</td>
                      <td className="p-2.5 whitespace-nowrap">
                        <StatusBadge status={r.status === 'reversed' ? 'cancelled' : 'paid'} label={r.status === 'reversed' ? 'معكوس' : 'مؤكد'} />
                        {r.reversal_reason && (
                          <p className="mt-0.5 max-w-[160px] text-[10px] text-error">{r.reversal_reason}</p>
                        )}
                      </td>
                      {canManage && (
                        <td className="p-2.5">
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
                          ) : '—'}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-sm md:hidden">
              {filteredRedemptions.map((r) => (
                <article key={r.id} className={`rounded-xl border border-outline-variant bg-surface p-sm text-xs ${r.status === 'reversed' ? 'opacity-70' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold">صرف #{r.id} · {redemptionTypeLabel(r.redemption_type)}</span>
                    <StatusBadge status={r.status === 'reversed' ? 'cancelled' : 'paid'} label={r.status === 'reversed' ? 'معكوس' : 'مؤكد'} />
                  </div>
                  <p className="mt-1 text-[11px] text-on-surface-variant tabular-nums">
                    {r.is_auto_installment ? 'تلقائي (النظام)' : `يدوي · ${r.redeemed_by?.name ?? '—'}`} · {fmtDateTime(r.redeemed_at)}
                  </p>
                  <p className="mt-1 tabular-nums">
                    إجمالي: <strong>{formatAccountingMoney(r.total_cash_value)}</strong> · مخصوم: <strong className="text-emerald-800">{formatAccountingMoney(r.installment_applied_amount)}</strong>
                  </p>
                  {(r.applications ?? []).map((app, i) => (
                    <div key={app.id ?? `${r.id}-${i}`} className="mt-1.5 rounded bg-surface-container-lowest p-2">
                      <ApplicationMiniCell app={app} />
                    </div>
                  ))}
                  {canManage && r.can_reverse && (
                    <button
                      type="button"
                      onClick={() => {
                        setReverseTarget(r)
                        setReverseReason('')
                      }}
                      className="mt-2 text-xs font-semibold text-error"
                    >
                      عكس الصرف
                    </button>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Legacy Cash Credits / Coupons / Gifts */}
      {rewards && (rewards.credits.length > 0 || rewards.coupons.length > 0 || rewards.gifts.length > 0) && (
        <section className="space-y-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
          <h2 className="text-base font-bold text-on-surface">الأرصدة النقدية والكوبونات والهدايا</h2>
          {rewards.credits.length > 0 && (
            <ul className="space-y-1 text-xs">
              {rewards.credits.map((c) => (
                <li key={c.id} className="flex flex-wrap gap-2">
                  <strong className="tabular-nums">{formatAccountingMoney(c.remaining_amount)} من {formatAccountingMoney(c.amount)}</strong>
                  <span className="text-on-surface-variant">حتى {fmtDate(c.expires_at)}</span>
                  {c.note && <span>· {c.note}</span>}
                </li>
              ))}
            </ul>
          )}
          {rewards.coupons.length > 0 && (
            <ul className="space-y-1 text-xs">
              {rewards.coupons.map((c) => (
                <li key={c.id}>{c.promotion?.name_ar || 'كوبون'} · {c.status} · حتى {fmtDate(c.expires_at)}</li>
              ))}
            </ul>
          )}
          {rewards.gifts.length > 0 && (
            <ul className="space-y-1 text-xs">
              {rewards.gifts.map((g) => (
                <li key={g.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{g.gift_name} · {g.status} · حتى {fmtDate(g.expires_at)}</span>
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
          )}
        </section>
      )}

      {/* Full Chain Modal */}
      <Modal
        open={selectedCredit !== null}
        onClose={() => setSelectedCredit(null)}
        title={selectedCredit ? `سلسلة مكافأة الرصيد #${selectedCredit.id}` : ''}
      >
        {selectedCredit && <ChainSteps credit={selectedCredit} />}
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
            سيتم عكس خصم الأقساط غير النقدي المرتبط بهذه العملية، وإلغاء أي فائض غير مستخدم، وإعادة الرصيد لحالته الأصلية.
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

function ChainSteps({ credit }: { credit: InstallationCreditItem }) {
  return (
    <ol className="space-y-2 border-r-2 border-primary/40 pr-3 text-xs" dir="rtl">
      <li>
        <strong>1. الترشيح:</strong> #{credit.referral_lead_id} — {credit.source_name || '—'} ({credit.referral_phone || '—'})
        {credit.converted_customer_id && (
          <>
            {' · '}
            <Link to={`/customers/${credit.converted_customer_id}`} className="text-primary hover:underline">
              {credit.converted_customer_name || `عميل #${credit.converted_customer_id}`}
            </Link>
          </>
        )}
      </li>
      <li><strong>2. التركيب:</strong> {fmtDateTime(credit.installed_at || credit.earned_at)} · الحالة: {credit.referral_status || '—'}</li>
      <li><strong>3. العرض والرصيد:</strong> {credit.promotion_name || '—'} · {formatAccountingMoney(credit.locked_cash_value)} · ينتهي {fmtDate(credit.expires_at)}</li>
      <li><strong>4. الصرف والفاعل:</strong> {credit.redemption_id ? `صرف #${credit.redemption_id} (${credit.is_auto ? 'تلقائي' : 'يدوي'} — ${credit.actor_name || '—'})` : 'لم يُصرف بعد'}</li>
      <li>
        <strong>5. العقد والأقساط:</strong>
        {(credit.applications ?? []).length === 0 ? (
          <span className="ms-1 text-on-surface-variant">لا يوجد تطبيق على أقساط</span>
        ) : (
          <div className="mt-1 space-y-1">
            {(credit.applications ?? []).map((app, i) => (
              <div key={app.id ?? i} className="rounded border border-outline-variant bg-surface-container-lowest p-2">
                <ApplicationMiniCell app={app} />
                {app.reversed_at && (
                  <p className="mt-0.5 text-error">معكوس: {fmtDateTime(app.reversed_at)} · {app.reversal_reason}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </li>
      <li>
        <strong>6. الحالة والتسوية:</strong> {creditStatusLabel(credit.status)}
        {credit.reconciliation_note ? ` — ${credit.reconciliation_note}` : ''}
      </li>
    </ol>
  )
}

function KpiBox({
  icon,
  label,
  value,
  sub,
  tone = 'default',
}: {
  icon: string
  label: string
  value: string
  sub?: string
  tone?: 'default' | 'primary' | 'emerald' | 'amber' | 'rose'
}) {
  const valueClass =
    tone === 'primary'
      ? 'text-primary'
      : tone === 'emerald'
        ? 'text-emerald-800'
        : tone === 'amber'
          ? 'text-amber-800'
          : tone === 'rose'
            ? 'text-rose-700'
            : 'text-on-surface'

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-sm shadow-xs">
      <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
        <Icon name={icon} size={15} className={valueClass} />
        <span className="truncate">{label}</span>
      </div>
      <p className={`mt-1 text-base font-bold tabular-nums ${valueClass}`}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-[11px] text-on-surface-variant tabular-nums">{sub}</p>}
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
          <Link to={`/contracts/${app.sales_invoice_id}?tab=installments`} className="font-mono font-semibold text-primary hover:underline">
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
        <strong className="text-on-surface">{app.remaining_after != null ? formatAccountingMoney(app.remaining_after) : '—'}</strong>
        {' · '}
        {formatAccountingMoney(app.amount)}
      </div>
    </div>
  )
}
