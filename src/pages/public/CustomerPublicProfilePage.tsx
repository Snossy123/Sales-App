import axios from 'axios'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { ProfileAvatar } from '../../components/ProfileAvatar'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'

const apiBaseUrl = import.meta.env.VITE_API_URL?.trim() || '/api/v1'

interface PublicInstallmentItem {
  id: number
  sequence: number
  due_date: string | null
  amount: number
  paid_amount: number
  discount_amount?: number
  remaining_amount: number
  late_fee_accrued: number
  status: string
  paid_at: string | null
}

interface PublicContractLine {
  id: number
  description: string | null
  quantity: number
  line_total: number
  serial_number: string | null
  sim_number: string | null
  vehicle_info: string
}

interface PublicContract {
  id: number
  invoice_number: string
  invoice_date: string | null
  payment_term: string | null
  contract_kind: string | null
  total: number
  paid_amount: number
  discount_amount?: number
  balance_due: number
  payment_status: string
  installments_total_count: number
  installments_paid_count: number
  lines: PublicContractLine[]
  installments: PublicInstallmentItem[]
}

interface PublicDevice {
  id: number
  model_name: string
  imei: string | null
  serial_number: string | null
  sim_number: string | null
  state: string | null
  sold_at: string | null
}

interface PublicPayment {
  id: number
  transaction_number: string | null
  invoice_number: string | null
  amount: number
  payment_method: string | null
  payment_source: string | null
  paid_at: string | null
}

interface PublicPaymentAccount {
  id: number
  payment_method: string
  phone: string | null
  account_number: string | null
  beneficiary_name: string | null
  bank_name: string | null
}

interface PublicRewards {
  available_count: number
  available_cash_value: number
  available_balance: number
  total_applied_to_installments: number
  credits: Array<{
    id: number
    promotion_name: string | null
    value: number
    status: string
    earned_at: string | null
    expires_at: string | null
  }>
  applications: Array<{
    id: number
    invoice_number: string | null
    installment_number: number | null
    amount: number
    remaining_before: number | null
    remaining_after: number | null
    applied_at: string | null
    reversed_at: string | null
    status: string
  }>
}

interface PublicCustomerProfileResponse {
  organization: {
    name: string | null
    phone: string | null
    logo_url: string | null
  }
  customer: {
    name: string
    phone: string | null
    phone_2: string | null
    city: string | null
    address: string | null
    status: string
    national_id_masked: string | null
    branch_name: string | null
    branch_phone: string | null
    profile_photo_url: string | null
  }
  summary: {
    contracts_count: number
    total_contracts_amount: number
    total_paid: number
    total_discounts?: number
    total_balance_due: number
    total_installments_count: number
    paid_installments_count: number
    partial_installments_count: number
    overdue_installments_count: number
    pending_installments_count: number
    suspended_installments_count: number
    remaining_installments_count: number
    overdue_amount: number
    oldest_overdue_date?: string | null
    late_fees: number
    progress_percent: number
    next_upcoming?: {
      id: number
      invoice_number: string
      sequence: number
      due_date: string | null
      amount: number
      remaining_amount: number
      is_overdue: boolean
    } | null
    next_due: {
      id: number
      invoice_number: string
      sequence: number
      due_date: string | null
      amount: number
      remaining_amount: number
      is_overdue: boolean
    } | null
  }
  rewards?: PublicRewards | null
  contracts: PublicContract[]
  devices: PublicDevice[]
  payments: PublicPayment[]
  support: {
    whatsapp_url: string | null
    follow_up_phone: string | null
    payment_accounts: PublicPaymentAccount[]
  }
}

type TabKey = 'installments' | 'devices' | 'payments' | 'rewards' | 'info'

const installmentStatusMeta: Record<string, { label: string; badgeClass: string }> = {
  paid: { label: 'مدفوع', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  partial: { label: 'مدفوع جزئيًا', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  overdue: { label: 'متأخر', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' },
  pending: { label: 'قادم', badgeClass: 'bg-sky-100 text-sky-800 border-sky-200' },
  suspended: { label: 'موقوف', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
}

const paymentMethodLabels: Record<string, string> = {
  cash: 'نقدي',
  bank_transfer: 'تحويل بنكي',
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستاباي',
  card: 'بطاقة',
  wallet: 'محفظة إلكترونية',
}

const rewardStatusLabels: Record<string, string> = {
  available: 'متاح',
  redeemed: 'مصروف',
  expired: 'منتهٍ',
  cancelled: 'ملغي',
}

const vehicleTypeLabels: Record<string, string> = {
  car: 'سيارة',
  tuk_tuk: 'توك توك',
  motorcycle: 'موتوسيكل',
  other: 'أخرى',
}

function localizeVehicleInfo(value: string): string {
  if (!value) return ''
  return value
    .split(' ')
    .map((part) => vehicleTypeLabels[part] ?? part)
    .join(' ')
}

function formatMoney(value: number | null | undefined): string {
  return `${Number(value ?? 0).toLocaleString('ar-EG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    numberingSystem: 'latn',
  })} ج.م`
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const dateOnly = value.slice(0, 10)
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOnly)
  const date = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    numberingSystem: 'latn',
  })
}

function formatDateTimeAmPm(value: string | null | undefined): string {
  if (!value) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value)
  return formatDatetime12hDisplay(value)
}

export function CustomerPublicProfilePage() {
  const { token } = useParams<{ token: string }>()
  const [activeTab, setActiveTab] = useState<TabKey>('installments')
  const [expandedContracts, setExpandedContracts] = useState<Record<number, boolean>>({})
  const [contractSearch, setContractSearch] = useState('')
  const [contractFilter, setContractFilter] = useState<'all' | 'unpaid' | 'overdue' | 'paid'>('all')

  const query = useQuery({
    queryKey: ['public-customer-profile', token],
    queryFn: async () => {
      const { data } = await axios.get<PublicCustomerProfileResponse>(
        `${apiBaseUrl}/public/customer-profile/${token}`,
      )
      return data
    },
    enabled: Boolean(token),
    retry: false,
  })

  const filteredContracts = useMemo(() => {
    const contracts = query.data?.contracts ?? []
    const q = contractSearch.trim().toLowerCase()
    return contracts.filter((c) => {
      if (contractFilter === 'paid' && Number(c.balance_due) > 0.009) return false
      if (contractFilter === 'unpaid' && Number(c.balance_due) <= 0.009) return false
      if (contractFilter === 'overdue' && !c.installments.some((i) => i.status === 'overdue')) return false
      if (!q) return true
      const text = `${c.invoice_number} ${c.lines.map((l) => `${l.description ?? ''} ${l.serial_number ?? ''} ${l.vehicle_info}`).join(' ')}`.toLowerCase()
      return text.includes(q)
    })
  }, [query.data?.contracts, contractSearch, contractFilter])

  if (query.isLoading) {
    return (
      <div dir="rtl" className="min-h-screen bg-surface p-md" aria-busy="true" aria-label="جاري تحميل بوابة العميل">
        <div className="mx-auto max-w-4xl space-y-md">
          <div className="h-14 animate-pulse rounded-xl bg-surface-container/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-surface-container/70" />
          <div className="h-44 animate-pulse rounded-2xl bg-surface-container/70" />
          <div className="h-12 animate-pulse rounded-xl bg-surface-container/70" />
          <div className="h-40 animate-pulse rounded-2xl bg-surface-container/70" />
        </div>
      </div>
    )
  }

  if (query.isError || !query.data) {
    return (
      <div dir="rtl" className="flex min-h-screen items-center justify-center bg-surface p-md">
        <div className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-lg text-center shadow-sm">
          <div className="mx-auto mb-md flex h-14 w-14 items-center justify-center rounded-full bg-error/10 text-error">
            <Icon name="link_off" size={28} />
          </div>
          <h1 className="text-lg font-bold text-on-surface">الرابط غير صالح</h1>
          <p className="mt-xs text-sm text-on-surface-variant">
            يرجى التأكد من الرابط المرسل إليك عبر واتساب أو التواصل مع خدمة العملاء.
          </p>
        </div>
      </div>
    )
  }

  const { organization, customer, summary, rewards, devices, payments, support } = query.data

  const safeProgress = Math.min(100, Math.max(0, Math.round(Number(summary.progress_percent ?? 0))))
  const totalDiscounts = Number(summary.total_discounts ?? 0)
  // Prefer truly upcoming installment over overdue item
  const nextUpcoming = summary.next_upcoming ?? (!summary.next_due?.is_overdue ? summary.next_due : null)

  // Collapsed by default
  const toggleContract = (contractId: number) => {
    setExpandedContracts((prev) => ({
      ...prev,
      [contractId]: !(prev[contractId] ?? false),
    }))
  }

  const tabs: { key: TabKey; label: string; icon: string; count?: number }[] = [
    { key: 'installments', label: 'العقود والأقساط', icon: 'calendar_month', count: query.data.contracts.length },
    { key: 'devices', label: 'الأجهزة', icon: 'gps_fixed', count: devices.length },
    { key: 'payments', label: 'المدفوعات', icon: 'receipt_long', count: payments.length },
    ...(rewards ? [{ key: 'rewards' as TabKey, label: 'المكافآت', icon: 'card_giftcard', count: rewards.available_count || rewards.credits.length }] : []),
    { key: 'info', label: 'بياناتي والدفع', icon: 'person' },
  ]

  return (
    <div dir="rtl" className="min-h-screen bg-surface pb-16 text-on-surface">
      {/* Compact Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-lowest/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-sm px-sm py-2 sm:px-md">
          <div className="flex min-w-0 items-center gap-2">
            {organization.logo_url ? (
              <img src={organization.logo_url} alt={organization.name ?? 'شعار'} className="h-8 w-8 shrink-0 rounded-lg object-contain" />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon name="verified_user" size={18} />
              </div>
            )}
            <ProfileAvatar
              name={customer.name}
              photoUrl={customer.profile_photo_url}
              variant="customer"
              size="sm"
              className="h-9 w-9 ring-1 ring-outline-variant"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-on-surface">{customer.name}</p>
              <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                <span className="truncate">{organization.name ?? 'بوابة العميل'}</span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    customer.status === 'blocked' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {customer.status === 'blocked' ? 'موقوف' : 'نشط'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {support.follow_up_phone && (
              <a
                href={`tel:${support.follow_up_phone}`}
                aria-label="اتصال هاتفي"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant text-on-surface hover:bg-surface-container sm:w-auto sm:gap-1 sm:px-2.5 sm:text-xs"
              >
                <Icon name="call" size={15} />
                <span className="hidden sm:inline">اتصال</span>
              </a>
            )}
            {support.whatsapp_url && (
              <a
                href={support.whatsapp_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
              >
                <Icon name="chat" size={15} />
                <span>واتساب</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-md px-sm pt-md sm:px-md">
        {/* Progress & Financial Equation Hero */}
        <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-md shadow-xs">
          <div className="mb-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-bold text-on-surface">ملخص الحساب والأقساط</h1>
              <p className="text-xs text-on-surface-variant tabular-nums">
                تم سداد <strong>{summary.paid_installments_count}</strong> من أصل <strong>{summary.total_installments_count}</strong> قسط
              </p>
            </div>
            <span
              dir="ltr"
              className="rounded-full bg-primary/10 px-3 py-1 text-sm font-bold tabular-nums text-primary"
            >
              {safeProgress}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuenow={safeProgress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="نسبة سداد الأقساط"
            className="h-3 w-full overflow-hidden rounded-full bg-surface-container-high"
          >
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${safeProgress}%` }}
            />
          </div>

          {/* Clear Total Equation */}
          <div className="mt-sm flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl bg-surface-container-low/70 px-sm py-2 text-xs text-on-surface-variant">
            <span>
              إجمالي العقود: <strong className="tabular-nums text-on-surface">{formatMoney(summary.total_contracts_amount)}</strong>
            </span>
            <span>=</span>
            <span>
              مدفوع: <strong className="tabular-nums text-emerald-700">{formatMoney(summary.total_paid)}</strong>
            </span>
            {totalDiscounts > 0.009 && (
              <>
                <span>+</span>
                <span>
                  خصومات/مكافآت: <strong className="tabular-nums text-amber-800">{formatMoney(totalDiscounts)}</strong>
                </span>
              </>
            )}
            <span>+</span>
            <span>
              متبقي: <strong className="tabular-nums text-primary">{formatMoney(summary.total_balance_due)}</strong>
            </span>
          </div>

          {/* KPIs */}
          <div className="mt-md grid grid-cols-2 gap-sm sm:grid-cols-4">
            <div className="rounded-xl border border-outline-variant bg-surface p-sm">
              <p className="text-[11px] text-on-surface-variant">المتبقي الكلي</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-on-surface sm:text-base">
                {formatMoney(summary.total_balance_due)}
              </p>
            </div>

            <div className="rounded-xl border border-outline-variant bg-surface p-sm">
              <p className="text-[11px] text-on-surface-variant">المدفوع</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-emerald-700 sm:text-base">
                {formatMoney(summary.total_paid)}
              </p>
            </div>

            <div className="rounded-xl border border-outline-variant bg-surface p-sm">
              <p className="text-[11px] text-on-surface-variant">القسط القادم</p>
              {nextUpcoming ? (
                <>
                  <p className="mt-1 text-sm font-bold tabular-nums text-on-surface sm:text-base">
                    {formatMoney(nextUpcoming.remaining_amount)}
                  </p>
                  <p className="text-[11px] tabular-nums text-on-surface-variant">
                    {formatDate(nextUpcoming.due_date)}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs font-semibold text-emerald-700">
                  {summary.overdue_installments_count > 0 ? 'توجد متأخرات مستحقة' : 'لا توجد أقساط قادمة'}
                </p>
              )}
            </div>

            <div
              className={`rounded-xl border p-sm ${
                summary.overdue_installments_count > 0
                  ? 'border-rose-200 bg-rose-50/70'
                  : 'border-outline-variant bg-surface'
              }`}
            >
              <p className="text-[11px] text-on-surface-variant">المتأخرات</p>
              <p
                className={`mt-1 text-sm font-bold tabular-nums sm:text-base ${
                  summary.overdue_installments_count > 0 ? 'text-rose-700' : 'text-on-surface'
                }`}
              >
                {formatMoney(summary.overdue_amount)}
              </p>
              <p className="text-[11px] tabular-nums text-on-surface-variant">
                {summary.overdue_installments_count > 0
                  ? `${summary.overdue_installments_count} قسط${summary.oldest_overdue_date ? ` · منذ ${formatDate(summary.oldest_overdue_date)}` : ''}`
                  : 'منتظم في السداد'}
              </p>
            </div>
          </div>

          {rewards && (rewards.available_cash_value > 0 || rewards.available_balance > 0) && (
            <div className="mt-sm flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-sm py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-on-surface">
                <Icon name="card_giftcard" size={16} className="text-primary" />
                لديك مكافآت متاحة بقيمة <strong className="tabular-nums text-primary">{formatMoney(rewards.available_cash_value + rewards.available_balance)}</strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('rewards')}
                className="font-semibold text-primary hover:underline"
              >
                عرض التفاصيل
              </button>
            </div>
          )}
        </section>

        {/* Compact Sticky Tabs */}
        <nav
          aria-label="أقسام بوابة العميل"
          className="sticky top-[51px] z-20 -mx-sm flex gap-1.5 overflow-x-auto border-b border-outline-variant bg-surface/95 px-sm py-2 backdrop-blur sm:mx-0 sm:px-0"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <Icon name={tab.icon} size={15} />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-surface-container-high text-on-surface'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Tab: Contracts & Installments (Collapsed by default + Search & Status Filter) */}
        {activeTab === 'installments' && (
          <section className="space-y-sm">
            <div className="flex flex-wrap items-center gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
              <div className="relative min-w-[180px] flex-1">
                <Icon name="search" size={16} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
                <input
                  id="portal-contract-search"
                  name="portal_contract_search"
                  type="text"
                  value={contractSearch}
                  onChange={(e) => setContractSearch(e.target.value)}
                  aria-label="بحث في العقود"
                  placeholder="بحث برقم العقد أو السيريال أو المركبة..."
                  className="w-full rounded-lg border border-outline-variant bg-surface py-1.5 pe-3 ps-8 text-xs"
                />
              </div>
              <select
                id="portal-contract-filter"
                name="portal_contract_filter"
                value={contractFilter}
                onChange={(e) => setContractFilter(e.target.value as 'all' | 'unpaid' | 'overdue' | 'paid')}
                aria-label="تصفية حالة العقد"
                className="rounded-lg border border-outline-variant bg-surface py-1.5 pe-7 ps-3 text-xs"
              >
                <option value="all">كل العقود</option>
                <option value="overdue">بها متأخرات</option>
                <option value="unpaid">بها متبقٍ</option>
                <option value="paid">مسددة بالكامل</option>
              </select>
            </div>

            {filteredContracts.length === 0 ? (
              <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-lg text-center text-sm text-on-surface-variant">
                لا توجد تعاقدات مطابقة.
              </div>
            ) : (
              filteredContracts.map((contract) => {
                const isExpanded = expandedContracts[contract.id] ?? false
                const hasOverdue = contract.installments.some((i) => i.status === 'overdue')
                return (
                  <article
                    key={contract.id}
                    className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-xs"
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleContract(contract.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-sm p-3.5 text-start hover:bg-surface-container/40 sm:p-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-on-surface sm:text-base">
                            {contract.invoice_number}
                          </span>
                          <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] tabular-nums text-on-surface-variant">
                            {formatDate(contract.invoice_date)}
                          </span>
                          {hasOverdue && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                              يوجد تأخير
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          الإجمالي: <strong className="tabular-nums text-on-surface">{formatMoney(contract.total)}</strong> ·
                          مدفوع: <strong className="tabular-nums text-emerald-700">{formatMoney(contract.paid_amount)}</strong>
                          {(contract.discount_amount ?? 0) > 0.009 && (
                            <> · خصم: <strong className="tabular-nums text-amber-800">{formatMoney(contract.discount_amount)}</strong></>
                          )} ·
                          متبقي: <strong className="tabular-nums text-primary">{formatMoney(contract.balance_due)}</strong>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {contract.installments_total_count > 0 && (
                          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-primary">
                            {contract.installments_paid_count}/{contract.installments_total_count}
                          </span>
                        )}
                        <Icon name={isExpanded ? 'expand_less' : 'expand_more'} size={20} className="text-on-surface-variant" />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="space-y-sm border-t border-outline-variant p-sm sm:p-md">
                        {contract.lines.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {contract.lines.map((line) => (
                              <div key={line.id} className="rounded-lg border border-outline-variant bg-surface px-2.5 py-1.5 text-xs text-on-surface-variant">
                                <span className="font-medium text-on-surface">{line.description ?? 'صنف'}</span>
                                {line.serial_number && <span className="ms-2 font-mono tabular-nums">({line.serial_number})</span>}
                                {line.vehicle_info && <span className="ms-2">· {localizeVehicleInfo(line.vehicle_info)}</span>}
                              </div>
                            ))}
                          </div>
                        )}

                        {contract.installments.length === 0 ? (
                          <p className="text-xs text-on-surface-variant">هذا التعاقد لا يحتوي على جدول أقساط.</p>
                        ) : (
                          <div className="max-h-[380px] overflow-auto rounded-lg border border-outline-variant">
                            <table className="w-full min-w-[620px] table-fixed border-collapse text-start text-xs">
                              <thead className="sticky top-0 z-10 border-b border-outline-variant bg-surface-container-low text-on-surface-variant">
                                <tr>
                                  <th className="w-12 p-2.5 text-start font-bold">#</th>
                                  <th className="w-28 p-2.5 text-start font-bold">الاستحقاق</th>
                                  <th className="w-24 p-2.5 text-start font-bold">القيمة</th>
                                  <th className="w-24 p-2.5 text-start font-bold">المدفوع</th>
                                  <th className="w-24 p-2.5 text-start font-bold">الخصم</th>
                                  <th className="w-24 p-2.5 text-start font-bold">المتبقي</th>
                                  <th className="w-32 p-2.5 text-start font-bold">تاريخ السداد</th>
                                  <th className="w-28 p-2.5 text-start font-bold">الحالة</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-outline-variant/60">
                                {contract.installments.map((item) => {
                                  const meta = installmentStatusMeta[item.status] ?? {
                                    label: item.status,
                                    badgeClass: 'bg-surface-container text-on-surface',
                                  }
                                  return (
                                    <tr key={item.id} className="hover:bg-surface-container-low/40">
                                      <td className="p-2.5 font-semibold tabular-nums">{item.sequence}</td>
                                      <td className="p-2.5 tabular-nums">{formatDate(item.due_date)}</td>
                                      <td className="p-2.5 tabular-nums">{formatMoney(item.amount)}</td>
                                      <td className="p-2.5 tabular-nums text-emerald-700">{formatMoney(item.paid_amount)}</td>
                                      <td className="p-2.5 tabular-nums text-amber-800">
                                        {(item.discount_amount ?? 0) > 0.009 ? formatMoney(item.discount_amount) : '—'}
                                      </td>
                                      <td className="p-2.5 font-medium tabular-nums">{formatMoney(item.remaining_amount)}</td>
                                      <td className="p-2.5 text-[11px] tabular-nums text-on-surface-variant">
                                        {item.paid_at ? formatDateTimeAmPm(item.paid_at) : '—'}
                                      </td>
                                      <td className="p-2.5">
                                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                                          {meta.label}
                                        </span>
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setActiveTab('info')}
                            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                          >
                            <Icon name="payments" size={14} />
                            طرق الدفع
                          </button>
                          {support.whatsapp_url && (
                            <a
                              href={support.whatsapp_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                            >
                              <Icon name="chat" size={14} />
                              تواصل بخصوص العقد
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                )
              })
            )}
          </section>
        )}

        {/* Tab: Devices */}
        {activeTab === 'devices' && (
          <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-md shadow-xs">
            {devices.length === 0 ? (
              <p className="py-md text-center text-sm text-on-surface-variant">لا توجد أجهزة مسجلة حاليًا.</p>
            ) : (
              <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                {devices.map((device) => (
                  <div key={device.id} className="rounded-xl border border-outline-variant bg-surface p-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-on-surface">{device.model_name}</p>
                      {device.sold_at && <span className="text-xs tabular-nums text-on-surface-variant">{formatDate(device.sold_at)}</span>}
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-on-surface-variant">
                      {device.serial_number && <p className="tabular-nums">السيريال: {device.serial_number}</p>}
                      {device.imei && <p className="tabular-nums">IMEI: {device.imei}</p>}
                      {device.sim_number && <p className="tabular-nums">رقم الشريحة: {device.sim_number}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: Payments */}
        {activeTab === 'payments' && (
          <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-md shadow-xs">
            {payments.length === 0 ? (
              <p className="py-md text-center text-sm text-on-surface-variant">لا توجد مدفوعات مسجلة حتى الآن.</p>
            ) : (
              <div className="divide-y divide-outline-variant/60">
                {payments.map((payment) => (
                  <div key={payment.id} className="flex flex-wrap items-center justify-between gap-sm py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-semibold text-on-surface">
                        <span className="tabular-nums">{formatMoney(payment.amount)}</span>
                        {payment.invoice_number && (
                          <span className="ms-2 font-mono text-xs font-normal text-on-surface-variant">— {payment.invoice_number}</span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        {paymentMethodLabels[payment.payment_method ?? ''] ?? payment.payment_method ?? 'سداد'}
                        {payment.transaction_number && ` · إيصال ${payment.transaction_number}`}
                      </p>
                    </div>
                    <span className="text-xs tabular-nums text-on-surface-variant">
                      {formatDateTimeAmPm(payment.paid_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: Rewards (Privacy-safe, zero extra PII) */}
        {activeTab === 'rewards' && rewards && (
          <section className="space-y-md">
            <div className="grid grid-cols-2 gap-sm sm:grid-cols-3">
              <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
                <p className="text-xs text-on-surface-variant">أرصدة متاحة</p>
                <p className="mt-1 text-base font-bold tabular-nums text-primary">{formatMoney(rewards.available_cash_value)}</p>
                <p className="text-[11px] text-on-surface-variant">{rewards.available_count} مكافأة</p>
              </div>
              <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
                <p className="text-xs text-on-surface-variant">رصيد نقدي صالح</p>
                <p className="mt-1 text-base font-bold tabular-nums text-on-surface">{formatMoney(rewards.available_balance)}</p>
              </div>
              <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
                <p className="text-xs text-on-surface-variant">مخصوم على الأقساط</p>
                <p className="mt-1 text-base font-bold tabular-nums text-emerald-700">{formatMoney(rewards.total_applied_to_installments)}</p>
              </div>
            </div>

            {rewards.credits.length > 0 && (
              <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-md">
                <h2 className="mb-sm text-sm font-bold">سجل المكافآت</h2>
                <div className="divide-y divide-outline-variant/60 text-xs">
                  {rewards.credits.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold text-on-surface">{c.promotion_name || `مكافأة #${c.id}`}</p>
                        <p className="text-[11px] tabular-nums text-on-surface-variant">
                          تاريخ المنح: {formatDate(c.earned_at)} · الانتهاء: {formatDate(c.expires_at)}
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="font-bold tabular-nums">{formatMoney(c.value)}</p>
                        <span className="text-[11px] text-on-surface-variant">{rewardStatusLabels[c.status] ?? c.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {rewards.applications.length > 0 && (
              <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-md">
                <h2 className="mb-sm text-sm font-bold">المكافآت المطبقة على الأقساط</h2>
                <div className="divide-y divide-outline-variant/60 text-xs">
                  {rewards.applications.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold text-on-surface">
                          عقد <span className="font-mono">{a.invoice_number || '—'}</span> · قسط #{a.installment_number ?? '—'}
                        </p>
                        <p className="text-[11px] tabular-nums text-on-surface-variant">
                          {a.remaining_before != null ? formatMoney(a.remaining_before) : '—'} ← {a.remaining_after != null ? formatMoney(a.remaining_after) : '—'} · {formatDateTimeAmPm(a.applied_at)}
                        </p>
                      </div>
                      <span className="font-bold tabular-nums text-emerald-700">{formatMoney(a.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Tab: Info & Payment Accounts */}
        {activeTab === 'info' && (
          <section className="grid grid-cols-1 gap-md sm:grid-cols-2">
            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-md shadow-xs">
              <div className="mb-md flex items-center gap-sm border-b border-outline-variant/60 pb-sm">
                <ProfileAvatar
                  name={customer.name}
                  photoUrl={customer.profile_photo_url}
                  variant="customer"
                  size="md"
                  className="h-14 w-14 ring-2 ring-outline-variant"
                />
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-on-surface">{customer.name}</h3>
                  <p className="text-xs text-on-surface-variant">
                    {customer.status === 'blocked' ? 'حساب موقوف' : 'عميل نشط'}
                  </p>
                </div>
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-on-surface-variant">الاسم</dt>
                  <dd className="font-medium text-on-surface">{customer.name}</dd>
                </div>
                {customer.phone && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-on-surface-variant">الهاتف الأساسي</dt>
                    <dd className="font-medium tabular-nums text-on-surface" dir="ltr">{customer.phone}</dd>
                  </div>
                )}
                {customer.phone_2 && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-on-surface-variant">هاتف إضافي</dt>
                    <dd className="font-medium tabular-nums text-on-surface" dir="ltr">{customer.phone_2}</dd>
                  </div>
                )}
                {customer.national_id_masked && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-on-surface-variant">الرقم القومي</dt>
                    <dd className="font-medium tabular-nums text-on-surface" dir="ltr">{customer.national_id_masked}</dd>
                  </div>
                )}
                {customer.address && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-on-surface-variant">العنوان</dt>
                    <dd className="font-medium text-on-surface">{customer.address}</dd>
                  </div>
                )}
                {customer.branch_name && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-on-surface-variant">الفرع</dt>
                    <dd className="font-medium text-on-surface">{customer.branch_name}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-md shadow-xs">
              <h3 className="mb-sm text-sm font-bold text-on-surface">طرق الدفع والتواصل</h3>
              {support.payment_accounts.length > 0 ? (
                <div className="space-y-2">
                  {support.payment_accounts.map((acc) => (
                    <div key={acc.id} className="rounded-xl border border-outline-variant bg-surface p-sm text-xs">
                      <p className="font-semibold text-on-surface">
                        {paymentMethodLabels[acc.payment_method] ?? acc.payment_method}
                        {acc.bank_name ? ` — ${acc.bank_name}` : ''}
                      </p>
                      {acc.phone && <p className="mt-1 tabular-nums text-on-surface-variant" dir="ltr">رقم: {acc.phone}</p>}
                      {acc.account_number && <p className="mt-1 tabular-nums text-on-surface-variant" dir="ltr">رقم الحساب: {acc.account_number}</p>}
                      {acc.beneficiary_name && <p className="mt-0.5 text-on-surface-variant">باسم: {acc.beneficiary_name}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-on-surface-variant">يمكنك السداد في الفرع أو التواصل معنا عبر واتساب لمعرفة وسائل الدفع المتاحة.</p>
              )}

              {support.follow_up_phone && (
                <div className="mt-md border-t border-outline-variant pt-sm text-xs text-on-surface-variant">
                  هاتف المتابعة والتحصيل:{' '}
                  <a href={`tel:${support.follow_up_phone}`} dir="ltr" className="font-semibold tabular-nums text-primary hover:underline">
                    {support.follow_up_phone}
                  </a>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
