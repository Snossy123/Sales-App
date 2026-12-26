import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, getErrorMessage } from '../api/client'
import type { Customer, Distributor, SalesInvoice } from '../api/types'
import { CustomerAttachmentsSection } from '../components/customers/CustomerAttachmentsSection'
import { CustomerCallTimelineSection } from '../components/customers/CustomerCallTimelineSection'
import { CustomerComplaintsSection } from '../components/customers/CustomerComplaintsSection'
import { CustomerContractsSection } from '../components/customers/CustomerContractsSection'
import { CustomerProblemsTimelineSection } from '../components/customers/CustomerProblemsTimelineSection'
import { CustomerRewardsTab } from '../components/customers/CustomerRewardsTab'
import { CustomerDeviceHistorySection } from '../components/customers/CustomerDeviceHistorySection'
import { CustomerInstallationsSection } from '../components/customers/CustomerInstallationsSection'
import { CustomerOwnershipTransfersSection } from '../components/customers/CustomerOwnershipTransfersSection'
import { CustomerEvaluationsSection } from '../components/customers/CustomerEvaluationsSection'
import { CustomerReferralsSection } from '../components/customers/CustomerReferralsSection'
import { CustomerWarrantySection } from '../components/customers/CustomerWarrantySection'
import { PaymentOriginLink } from '../components/payments/PaymentOriginLink'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { Icon } from '../components/Icon'
import { ProfilePhotoUploader } from '../components/ProfilePhotoUploader'
import { StatusBadge } from '../components/StatusBadge'
import { DeleteConfirmDialog } from '../components/crud/DeleteConfirmDialog'
import { getEntityCrudConfig } from '../lib/crud/entityCrudRegistry'
import { useSoftDelete } from '../lib/crud/useSoftDelete'
import { userCanCrud, userCanPerform } from '../lib/access'
import { getUserRole } from '../lib/permissions'
import {
  distributorLabel,
  distributorTypeLabel,
  formatDistributorAgreedAmount,
} from '../lib/sales'
import { useAuthStore } from '../stores/authStore'
import { customerToPhoneEntries } from '../lib/customerForm'
import { canViewFullPii, displayAddress, displayNationalId, displayPhone } from '../lib/pii'
import { listCustomerEvaluations } from '../modules/review/api'

function getCustomerDistributorProfile(customer: Customer): Distributor | undefined {
  return (
    customer.distributor_profile ??
    (customer as Customer & { distributorProfile?: Distributor }).distributorProfile ??
    undefined
  )
}

interface PaymentRow {
  id: number
  transaction_number?: string
  amount: string | number
  refunded_amount?: string | number
  status: string
  payment_source?: string
  paid_at?: string
  sales_invoice?: { id?: number; invoice_number?: string }
}

const sourceLabels: Record<string, string> = {
  installment: 'قسط',
  external: 'تحصيل خارجي',
  down_payment: 'مقدم',
  pos_cash: 'دفعة تعاقد كاش',
  transportation_fee: 'رسوم تنقلات',
  contract_disbursement: 'أمر دفع',
}

const acquisitionLabels: Record<string, string> = {
  customer_referral: 'ترشيح عميل',
  social: 'سوشيال',
}

const PROFILE_TABS = [
  { id: 'profile', label: 'البيانات' },
  { id: 'calls', label: 'المكالمات' },
  { id: 'contracts', label: 'العقود' },
  { id: 'payments', label: 'المدفوعات' },
  { id: 'installations', label: 'التركيبات' },
  { id: 'complaints', label: 'الشكاوى' },
  { id: 'warranty', label: 'الضمان' },
  { id: 'rewards', label: 'المكافآت' },
  { id: 'referrals', label: 'الترشيحات' },
  { id: 'evaluations', label: 'التقييم' },
  { id: 'attachments', label: 'الملفات' },
] as const

type ProfileTabId = (typeof PROFILE_TABS)[number]['id']

function isProfileTabId(value: string | null): value is ProfileTabId {
  return PROFILE_TABS.some((tab) => tab.id === value)
}

function ProfileDetailItem({
  icon,
  label,
  value,
  className = '',
}: {
  icon: string
  label: string
  value?: string | null
  className?: string
}) {
  return (
    <div className={`flex items-start gap-sm ${className}`}>
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-on-surface-variant">
        <Icon name={icon} size={18} />
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-on-surface-variant">{label}</dt>
        <dd className="mt-0.5 font-medium text-on-surface tabular-nums">{value?.trim() || '—'}</dd>
      </div>
    </div>
  )
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const deviceWarning =
    typeof (location.state as { deviceWarning?: string } | null)?.deviceWarning === 'string'
      ? (location.state as { deviceWarning: string }).deviceWarning
      : null
  const [searchParams, setSearchParams] = useSearchParams()
  const user = useAuthStore((s) => s.user)
  const crudConfig = getEntityCrudConfig('customers')
  const queryClient = useQueryClient()
  const canManage = ['super_admin', 'admin', 'sales'].includes(getUserRole(user))
  const canSeeFullPii = canViewFullPii(user)
  const canCreateDistributor = userCanPerform(user, 'distributors.add') || userCanPerform(user, 'distributors.manage')
  const canDelete = userCanCrud(user, 'customers', 'delete')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [revealedPii, setRevealedPii] = useState<{
    phone?: string | null
    national_id?: string | null
    address?: string | null
  } | null>(null)
  const [distributorEnableError, setDistributorEnableError] = useState('')

  const tabParam = searchParams.get('tab')
  const activeTab: ProfileTabId = isProfileTabId(tabParam) ? tabParam : 'profile'

  const setActiveTab = (tab: ProfileTabId) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (tab === 'profile') next.delete('tab')
        else next.set('tab', tab)
        return next
      },
      { replace: true },
    )
  }

  const deleteMutation = useSoftDelete({
    resource: 'customers',
    queryKeys: [['customers']],
    onSuccess: () => navigate('/customers'),
    onError: (message) => setDeleteError(message),
  })

  const query = useQuery({
    queryKey: ['customer', id],
    queryFn: async () => {
      const { data } = await api.get<Customer>(`/customers/${id}`, {
        params: {
          include:
            'guarantors,distributorProfile,salesInvoices.lines.productUnit,salesInvoices.lines.installmentPlan.items,salesInvoices.installmentPlans.items,ownershipTransfersFrom,ownershipTransfersTo,referredCustomers,referralLeads',
          sales_invoice_status: 'all',
        },
      })
      return data
    },
    enabled: Boolean(id),
  })

  const paymentsQuery = useQuery({
    queryKey: ['payment-transactions', 'customer', id],
    queryFn: async () => {
      const { data } = await api.get<{ data: PaymentRow[] }>('/payment-transactions', {
        params: { customer_id: id, per_page: 50 },
      })
      return (data as { data?: PaymentRow[] }).data ?? []
    },
    enabled: Boolean(id) && activeTab === 'payments',
  })

  const evaluationsQuery = useQuery({
    queryKey: ['customer', id, 'evaluations-summary'],
    queryFn: () => listCustomerEvaluations(Number(id)),
    enabled: Boolean(id),
  })

  const profileLinkQuery = useQuery({
    queryKey: ['customer', id, 'public-profile-link'],
    queryFn: async () => {
      const { data } = await api.get<{ url: string; public_token: string; expires_at: string | null }>(
        `/customers/${id}/public-profile-link`,
      )
      return data
    },
    enabled: Boolean(id),
  })

  const customer = query.data
  const distributorProfile = customer ? getCustomerDistributorProfile(customer) : undefined
  const hasGuarantor = (customer?.guarantors?.length ?? 0) > 0
  const guarantor = customer?.guarantors?.[0]
  const invoices =
    customer?.sales_invoices ??
    (customer as Customer & { salesInvoices?: SalesInvoice[] })?.salesInvoices ??
    []
  const ownershipTransfersFrom =
    customer?.ownership_transfers_from ??
    (customer as Customer & { ownershipTransfersFrom?: Customer['ownership_transfers_from'] })
      ?.ownershipTransfersFrom ??
    []
  const ownershipTransfersTo =
    customer?.ownership_transfers_to ??
    (customer as Customer & { ownershipTransfersTo?: Customer['ownership_transfers_to'] })
      ?.ownershipTransfersTo ??
    []

  const referrer =
    customer?.referred_by_customer ??
    (customer as Customer & { referredByCustomer?: Customer['referred_by_customer'] } | undefined)
      ?.referredByCustomer

  const completedRatings = (evaluationsQuery.data ?? [])
    .map((e) => e.overall_rating)
    .filter((r): r is number => r != null)
  const avgRating =
    completedRatings.length > 0
      ? completedRatings.reduce((a, b) => a + b, 0) / completedRatings.length
      : null

  const [copiedProfileLink, setCopiedProfileLink] = useState(false)

  const revealPiiMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<{ phone?: string | null; national_id?: string | null; address?: string | null }>(
        `/customers/${id}/reveal-pii`,
        { reason: 'عرض البيانات الشخصية من ملف العميل' },
      )
      return data
    },
    onSuccess: (data) => setRevealedPii(data),
  })

  const enableDistributorMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<Distributor>(`/customers/${id}/distributor-profile`)
      return data
    },
    onSuccess: () => {
      setDistributorEnableError('')
      void queryClient.invalidateQueries({ queryKey: ['customer', id] })
    },
    onError: (err) => setDistributorEnableError(getErrorMessage(err)),
  })

  const handleCopyProfileLink = async () => {
    const url = profileLinkQuery.data?.url
    if (!url) return
    await navigator.clipboard.writeText(url)
    setCopiedProfileLink(true)
    setTimeout(() => setCopiedProfileLink(false), 2500)
  }

  return (
    <div>
      <Link
        to="/customers"
        className="mb-md inline-flex items-center gap-1 text-sm text-primary hover:underline"
      >
        <Icon name="arrow_forward" size={18} />
        العودة للعملاء
      </Link>

      <AsyncState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
      >
        {customer && (
          <>
            {distributorProfile && (
              <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-lg border border-primary/30 bg-primary/5 p-md">
                <div className="flex items-start gap-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <Icon name="local_shipping" size={22} />
                  </span>
                  <div>
                    <p className="font-semibold text-on-surface">هذا العميل مسجّل كموزّع</p>
                    <p className="mt-xs text-sm text-on-surface-variant">
                      {distributorProfile.code} — {distributorLabel(distributorProfile)}
                      {' · '}
                      {distributorTypeLabel(distributorProfile.type)}
                      {' · '}
                      {formatDistributorAgreedAmount(distributorProfile.agreed_amount)}
                      {' · رصيد: '}
                      {formatDistributorAgreedAmount(distributorProfile.commission_balance)}
                    </p>
                  </div>
                </div>
                <Link
                  to={`/distributors/${distributorProfile.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-surface-container-lowest px-md py-sm text-sm font-medium text-primary hover:bg-surface-container"
                >
                  <Icon name="visibility" size={18} />
                  عرض ملف الموزع
                </Link>
              </div>
            )}

            <section className="mb-md overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
              <div className="flex flex-col gap-md p-md sm:flex-row sm:items-start">
                <ProfilePhotoUploader
                  entityType="customer"
                  entityId={customer.id}
                  name={customer.name}
                  photoUrl={customer.profile_photo_url}
                  variant="customer"
                  layout="vertical"
                  canEdit={canManage}
                  queryKeys={[['customer', id ?? ''], ['customers']]}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-sm">
                    <div className="flex min-w-0 flex-wrap items-center gap-sm">
                      <h1 className="text-2xl font-bold text-on-surface">{customer.name}</h1>
                      <StatusBadge status={customer.status} />
                    </div>
                    <div className="flex max-w-full flex-col items-stretch gap-xs sm:items-end">
                      {profileLinkQuery.isError ? (
                        <p className="text-xs text-error">{getErrorMessage(profileLinkQuery.error)}</p>
                      ) : profileLinkQuery.data?.url ? (
                        <div className="flex max-w-full flex-wrap items-center justify-end gap-xs">
                          <a
                            href={profileLinkQuery.data.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-primary px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/5"
                          >
                            <Icon name="open_in_new" size={16} />
                            عرض ما يراه العميل
                          </a>
                          <span dir="ltr" className="max-w-64 truncate text-xs text-on-surface-variant">
                            {profileLinkQuery.data.url}
                          </span>
                        </div>
                      ) : profileLinkQuery.isLoading ? (
                        <p className="text-xs text-on-surface-variant">جارٍ تحميل رابط العميل...</p>
                      ) : null}
                      <div className="flex flex-wrap items-center justify-end gap-md">
                      <button
                        type="button"
                        onClick={() => void handleCopyProfileLink()}
                        disabled={!profileLinkQuery.data?.url}
                        className="inline-flex items-center gap-1 rounded-lg border border-outline-variant bg-surface px-2.5 py-1 text-xs font-medium text-on-surface hover:bg-surface-container disabled:opacity-50"
                      >
                        <Icon name={copiedProfileLink ? 'check' : 'link'} size={16} />
                        {copiedProfileLink ? 'تم نسخ الرابط' : 'نسخ رابط البروفايل'}
                      </button>
                      {canManage && (
                        <>
                          {!distributorProfile && canCreateDistributor && (
                            <button
                              type="button"
                              onClick={() => enableDistributorMutation.mutate()}
                              disabled={enableDistributorMutation.isPending}
                              className="inline-flex items-center gap-1 text-sm text-primary hover:underline disabled:opacity-60"
                            >
                              <Icon name="local_shipping" size={16} />
                              {enableDistributorMutation.isPending ? 'جاري التفعيل...' : 'تفعيل كموزّع'}
                            </button>
                          )}
                          <Link
                            to={`/customers/${customer.id}/edit`}
                            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                          >
                            <Icon name="edit" size={18} />
                            تعديل
                        </Link>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteOpen(true)}
                            className="inline-flex items-center gap-1 text-sm text-error hover:underline"
                          >
                            <Icon name="delete" size={18} />
                            حذف
                          </button>
                        )}
                        </>
                      )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-sm flex flex-wrap gap-x-md gap-y-1 text-sm text-on-surface-variant">
                    {referrer && (
                      <span>
                        رشّحه:{' '}
                        <Link
                          to={`/customers/${referrer.id}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {referrer.name}
                        </Link>
                      </span>
                    )}
                    {customer.acquisition_source && (
                      <span>
                        المصدر:{' '}
                        <span className="font-medium text-on-surface">
                          {acquisitionLabels[customer.acquisition_source] ??
                            customer.acquisition_source}
                        </span>
                      </span>
                    )}
                    {customer.credit_score != null && (
                      <span>
                        الائتمان:{' '}
                        <span className="font-medium tabular-nums text-on-surface">
                          {customer.credit_score}/100
                        </span>
                      </span>
                    )}
                    {avgRating != null && (
                      <span>
                        التقييم:{' '}
                        <span className="font-medium tabular-nums text-on-surface">
                          {avgRating.toFixed(1)}/5
                        </span>
                      </span>
                    )}
                  </div>
                  {deleteError && <p className="mt-xs text-xs text-error">{deleteError}</p>}
                  {distributorEnableError && <p className="mt-xs text-xs text-error">{distributorEnableError}</p>}
                </div>
              </div>
            </section>

            <div className="mb-md overflow-x-auto border-b border-outline-variant">
              <div className="flex min-w-max gap-xs" role="tablist" aria-label="أقسام صفحة العميل">
                {PROFILE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`border-b-2 px-md py-sm text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'border-primary text-primary'
                        : 'border-transparent text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === 'profile' && (
              <>
                <section className="mb-md overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
                  <div className="flex flex-wrap items-center justify-between gap-sm border-b border-outline-variant/60 px-lg py-sm">
                    <h2 className="text-lg font-semibold">بيانات العميل</h2>
                    {canSeeFullPii && (
                      <button
                        type="button"
                        onClick={() => (revealedPii ? setRevealedPii(null) : revealPiiMutation.mutate())}
                        disabled={revealPiiMutation.isPending}
                        className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-sm py-1 text-xs font-medium text-primary hover:bg-surface-container-low disabled:opacity-60"
                      >
                        <Icon name={revealedPii ? 'visibility_off' : 'visibility'} size={15} />
                        {revealedPii
                          ? 'إخفاء البيانات الشخصية'
                          : revealPiiMutation.isPending
                            ? 'جارٍ الإظهار...'
                            : 'إظهار البيانات الشخصية (مسجَّل في التدقيق)'}
                      </button>
                    )}
                  </div>
                  <dl className="grid gap-md p-lg sm:grid-cols-2 lg:grid-cols-3">
                    {customerToPhoneEntries(customer)
                      .filter((entry) => entry.number.trim())
                      .map((entry, index) => (
                        <ProfileDetailItem
                          key={`${entry.number}-${index}`}
                          icon="call"
                          label={(entry.label ?? '').trim() || `رقم الهاتف ${index + 1}`}
                          value={
                            index === 0 && revealedPii?.phone
                              ? revealedPii.phone
                              : displayPhone(entry.number, Boolean(revealedPii))
                          }
                        />
                      ))}
                    <ProfileDetailItem
                      icon="badge"
                      label="الرقم القومي"
                      value={revealedPii?.national_id ?? displayNationalId(customer.national_id, Boolean(revealedPii))}
                    />
                    <ProfileDetailItem
                      icon="location_on"
                      label="العنوان"
                      value={revealedPii?.address ?? displayAddress(customer.address, Boolean(revealedPii))}
                      className="sm:col-span-2"
                    />
                    {customer.distinctive_mark && (
                      <ProfileDetailItem
                        icon="place"
                        label="علامة مميزة"
                        value={customer.distinctive_mark}
                      />
                    )}
                    {customer.city && (
                      <ProfileDetailItem icon="map" label="المدينة" value={customer.city} />
                    )}
                    {customer.notes && (
                      <ProfileDetailItem
                        icon="notes"
                        label="ملاحظات"
                        value={customer.notes}
                        className="sm:col-span-2 lg:col-span-3"
                      />
                    )}
                  </dl>
                </section>

                {hasGuarantor && guarantor ? (
                  <section className="mb-md overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
                    <div className="border-b border-outline-variant/60 bg-surface-container/40 px-lg py-md">
                      <p className="text-xs font-medium text-on-surface-variant">بيانات الضامن</p>
                      <div className="mt-xs flex flex-wrap items-center gap-sm">
                        <h2 className="text-xl font-bold text-on-surface">{guarantor.name}</h2>
                        {guarantor.relationship && (
                          <span className="rounded-full bg-secondary/10 px-sm py-0.5 text-xs font-medium text-secondary">
                            {guarantor.relationship}
                          </span>
                        )}
                      </div>
                    </div>

                    <dl className="grid gap-md p-lg sm:grid-cols-2 lg:grid-cols-3">
                      <ProfileDetailItem icon="call" label="رقم الهاتف" value={displayPhone(guarantor.phone, canSeeFullPii)} />
                      <ProfileDetailItem
                        icon="badge"
                        label="الرقم القومي"
                        value={displayNationalId(guarantor.national_id, canSeeFullPii)}
                      />
                      <ProfileDetailItem
                        icon="group"
                        label="الصلة"
                        value={guarantor.relationship}
                      />
                      <ProfileDetailItem
                        icon="location_on"
                        label="العنوان"
                        value={displayAddress(guarantor.address, canSeeFullPii)}
                        className="sm:col-span-2 lg:col-span-3"
                      />
                    </dl>
                  </section>
                ) : (
                  <section className="mb-md rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-lg text-center">
                    <Icon
                      name="person_off"
                      size={28}
                      className="mx-auto mb-sm text-on-surface-variant"
                    />
                    <p className="text-sm font-medium text-on-surface-variant">بدون ضامن</p>
                  </section>
                )}

                <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-xl border border-primary/25 bg-primary/5 px-md py-sm text-sm">
                  <span className="font-medium text-on-surface">
                    لإدارة أرصدة التركيبات والصرف وخصومات الأقساط وسلسلة الترشيح الكاملة:
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rewards')}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-sm py-1 text-xs font-semibold text-on-primary"
                  >
                    فتح تبويب المكافآت
                  </button>
                </div>
                <CustomerProblemsTimelineSection customerId={customer.id} />
                <CustomerDeviceHistorySection
                  customerId={customer.id}
                  invoices={invoices}
                  initialWarning={deviceWarning}
                />
                <CustomerOwnershipTransfersSection
                  transfersFrom={ownershipTransfersFrom}
                  transfersTo={ownershipTransfersTo}
                />
              </>
            )}

            {activeTab === 'calls' && <CustomerCallTimelineSection customerId={customer.id} />}

            {activeTab === 'contracts' && <CustomerContractsSection invoices={invoices} />}

            {activeTab === 'payments' && (
              <section className="mb-md">
                <h2 className="mb-sm text-lg font-semibold">سجل المدفوعات</h2>
                <AsyncState
                  isLoading={paymentsQuery.isLoading}
                  isError={paymentsQuery.isError}
                  error={paymentsQuery.error}
                >
                  <DataTable<PaymentRow>
                    data={paymentsQuery.data ?? []}
                    keyExtractor={(r) => r.id}
                    pageSize={10}
                    emptyMessage="لا توجد مدفوعات"
                    columns={[
                      { key: 'transaction_number', header: 'رقم العملية' },
                      {
                        key: 'invoice',
                        header: 'فاتورة',
                        render: (r) => (
                          <PaymentOriginLink invoiceId={r.sales_invoice?.id}>
                            {r.sales_invoice?.invoice_number ?? '—'}
                          </PaymentOriginLink>
                        ),
                      },
                      {
                        key: 'source',
                        header: 'المصدر',
                        render: (r) => (
                          <PaymentOriginLink invoiceId={r.sales_invoice?.id}>
                            {sourceLabels[r.payment_source ?? ''] ?? r.payment_source ?? '—'}
                          </PaymentOriginLink>
                        ),
                      },
                      {
                        key: 'amount',
                        header: 'المبلغ',
                        render: (r) =>
                          Number(r.amount).toLocaleString('ar-EG', { numberingSystem: 'latn' }),
                      },
                      { key: 'status', header: 'الحالة' },
                    ]}
                  />
                </AsyncState>
              </section>
            )}

            {activeTab === 'installations' && (
              <CustomerInstallationsSection customerId={customer.id} />
            )}

            {activeTab === 'complaints' && (
              <CustomerComplaintsSection customerId={customer.id} />
            )}

            {activeTab === 'warranty' && <CustomerWarrantySection invoices={invoices} />}

            {activeTab === 'rewards' && (
              <CustomerRewardsTab
                customerId={customer.id}
                canManage={canManage || userCanCrud(user, 'customers', 'edit')}
              />
            )}

            {activeTab === 'referrals' && <CustomerReferralsSection customer={customer} />}

            {activeTab === 'evaluations' && (
              <CustomerEvaluationsSection customerId={customer.id} />
            )}

            {activeTab === 'attachments' && (
              <CustomerAttachmentsSection
                mode="view"
                customerId={customer.id}
                canManage={canManage}
              />
            )}
          </>
        )}
      </AsyncState>

      {customer && (
        <DeleteConfirmDialog
          open={deleteOpen}
          message={crudConfig.deleteConfirmMessage?.(customer) ?? `حذف "${customer.name}"؟`}
          isPending={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(customer.id)}
          onCancel={() => setDeleteOpen(false)}
        />
      )}
    </div>
  )
}
