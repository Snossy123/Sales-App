import { forwardRef } from 'react'
import type { GeneralSettings, OrganizationProfile, PaymentTransactionReceipt } from '../../api/types'
import { CUSTOMER_SUPPORT_PHONE } from '../../lib/companyContacts'
import { extractTransferDetail, paymentMethodLabels } from '../../lib/paymentSources'
import { resolvePublicStorageUrl } from '../../lib/storageUrl'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'

const paymentSourceLabels: Record<string, string> = {
  installment: 'قسط',
  external: 'تحصيل خارجي',
  down_payment: 'مقدم',
  pos_cash: 'دفعة تعاقد كاش',
  transportation_fee: 'رسوم تنقلات',
  contract_disbursement: 'أمر دفع',
}

interface Props {
  payment: PaymentTransactionReceipt
  organization?: OrganizationProfile | null
  general?: GeneralSettings | null
}

function formatPaidAt(value?: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('ar-EG', {
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatMoney(value: number): string {
  return `${value.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`
}

function formatRemainingInstallmentsCount(count: number): string {
  if (count <= 0) return 'لا يوجد (مكتمل)'
  if (count === 1) return 'قسط واحد'
  if (count === 2) return 'قسطان'
  if (count <= 10) return `${count} أقساط`
  return `${count} قسط`
}

function resolveContractRemaining(payment: PaymentTransactionReceipt): number | null {
  if (payment.contract_balance_after != null) {
    return Math.max(0, Number(payment.contract_balance_after))
  }
  const invoice = payment.sales_invoice
  if (!invoice) return null
  if (invoice.balance_due != null) {
    const balance = Number(invoice.balance_due)
    if (!Number.isNaN(balance)) {
      return Math.max(0, Math.round(balance * 100) / 100)
    }
  }
  if (invoice.total != null) {
    const total = Number(invoice.total)
    const paid = Number(invoice.paid_amount ?? 0)
    const discount = Number(invoice.installment_discount_total ?? 0)
    if (!Number.isNaN(total)) {
      return Math.max(0, Math.round((total - paid - discount) * 100) / 100)
    }
  }
  return null
}

function resolveInstallmentsRemainingTotal(
  payment: PaymentTransactionReceipt,
  contractRemaining: number | null,
): number | null {
  if (payment.installments_remaining_total != null) {
    return Math.max(0, Number(payment.installments_remaining_total))
  }
  return contractRemaining
}

function CornerNotch({ className }: { className: string }) {
  return (
    <svg className={`pr-corner ${className}`} viewBox="0 0 6 6" aria-hidden="true">
      <path
        d="M -0.2,-0.2 H 5.5 V 1.68 H 4.725 V 1.525 A 3.2,3.2 0 0 1 1.525,4.725 H 1.68 V 5.5 H -0.2 Z"
        fill="#fff"
      />
      <path
        d="M 5.8,0.35 H 3.55 A 3.2,3.2 0 0 1 0.35,3.55 V 5.8"
        fill="none"
        stroke="#e30613"
        strokeWidth="0.7"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />
      <path
        d="M 5.8,1.525 H 4.725 A 3.2,3.2 0 0 1 1.525,4.725 V 5.8"
        fill="none"
        stroke="#000"
        strokeWidth="0.25"
        strokeLinecap="butt"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

export const PaymentReceiptDocument = forwardRef<HTMLElement, Props>(function PaymentReceiptDocument(
  { payment, organization: organizationProp, general: generalProp },
  ref,
) {
  const storeOrganization = useOrgSettingsStore((s) => s.organization)
  const storeGeneral = useOrgSettingsStore((s) => s.general)
  const organization = organizationProp !== undefined ? organizationProp : storeOrganization
  const general = generalProp !== undefined ? generalProp : storeGeneral
  const logoUrl = resolvePublicStorageUrl(general?.logo_url) || '/contract/logo.png'
  const orgName = organization?.name_ar || organization?.name || 'مؤسسة العراقي'
  const branchName =
    payment.sales_invoice?.branch?.name_ar ||
    payment.sales_invoice?.branch?.name ||
    null
  const transferDetail = extractTransferDetail(payment)
  const recipientMeta = transferDetail
    ? [transferDetail.beneficiary_name, transferDetail.bank_name].filter(Boolean).join(' — ')
    : ''
  const installmentNumber = payment.installment_item?.sequence ?? payment.installment_item?.installment_number
  const installmentCount =
    typeof payment.installment_count === 'number' && payment.installment_count > 0
      ? payment.installment_count
      : null
  const totalAmount =
    typeof payment.batch_total === 'number' && payment.batch_total > 0
      ? payment.batch_total
      : Number(payment.amount ?? 0)
  const displayAllocations =
    payment.batch_allocations && payment.batch_allocations.length > 0
      ? payment.batch_allocations
      : (payment.active_installment_allocations ?? []).map((allocation) => ({
          id: allocation.id,
          sequence: allocation.installment_item?.sequence ?? null,
          amount: Number(allocation.principal) + Number(allocation.late_fee),
        }))
  const isInstallmentPayment =
    payment.payment_source === 'installment' ||
    displayAllocations.length > 0 ||
    installmentNumber != null
  const multiAllocationSequences = displayAllocations
    .map((allocation) => allocation.sequence)
    .filter((seq): seq is number => seq != null)
  const singleInstallmentSeq =
    installmentNumber ?? (multiAllocationSequences.length === 1 ? multiAllocationSequences[0] : null)
  const installmentNumberText =
    displayAllocations.length > 1
      ? multiAllocationSequences.length > 0
        ? multiAllocationSequences.map((seq) => `#${seq}`).join('، ')
        : null
      : singleInstallmentSeq != null
        ? installmentCount
          ? `#${singleInstallmentSeq} من ${installmentCount}`
          : `#${singleInstallmentSeq}`
        : null
  const contractRemaining = resolveContractRemaining(payment)
  const installmentsRemainingTotal = resolveInstallmentsRemainingTotal(payment, contractRemaining)
  const showContractRemainingBox =
    contractRemaining != null &&
    (!isInstallmentPayment ||
      (installmentsRemainingTotal != null && Math.abs(contractRemaining - installmentsRemainingTotal) > 0.01))
  const remainingInstallmentsCount =
    typeof payment.remaining_installments_count === 'number'
      ? Math.max(0, payment.remaining_installments_count)
      : null
  const txnNumbers =
    payment.batch_transaction_numbers && payment.batch_transaction_numbers.length > 1
      ? payment.batch_transaction_numbers.join('، ')
      : payment.transaction_number

  return (
    <article ref={ref} className="payment-receipt">
      <div className="pr-frame">
        <CornerNotch className="pr-corner-tr" />
        <CornerNotch className="pr-corner-tl" />
        <CornerNotch className="pr-corner-br" />
        <CornerNotch className="pr-corner-bl" />

        <div className="pr-inner-frame">
          <header className="pr-header">
            <img src={logoUrl} alt="" className="pr-logo" />
            <p className="pr-org-name">{orgName}</p>
            {organization?.phone ? (
              <p className="pr-org-phone" dir="ltr">
                {organization.phone}
              </p>
            ) : null}
          </header>

          <div className="pr-ribbon-wrap">
            <div className="pr-ribbon-group">
              <span className="pr-ribbon-tail pr-ribbon-tail-right" aria-hidden="true" />
              <h1 className="pr-ribbon">إيصال تحصيل</h1>
              <span className="pr-ribbon-tail pr-ribbon-tail-left" aria-hidden="true" />
            </div>
          </div>

          <dl className="pr-meta">
            <div className="pr-row">
              <dt>رقم العملية :</dt>
              <dd dir="ltr">{txnNumbers}</dd>
            </div>
            <div className="pr-row">
              <dt>التاريخ :</dt>
              <dd>{formatPaidAt(payment.paid_at)}</dd>
            </div>
            <div className="pr-row">
              <dt>العميل :</dt>
              <dd>{payment.customer?.name ?? '—'}</dd>
            </div>
            {payment.customer?.phone ? (
              <div className="pr-row">
                <dt>الهاتف :</dt>
                <dd dir="ltr">{payment.customer.phone}</dd>
              </div>
            ) : null}
            <div className="pr-row">
              <dt>نوع العملية :</dt>
              <dd>{paymentSourceLabels[payment.payment_source ?? ''] ?? payment.payment_source ?? '—'}</dd>
            </div>
            {isInstallmentPayment && installmentNumberText ? (
              <div className="pr-row">
                <dt>رقم القسط :</dt>
                <dd>{installmentNumberText}</dd>
              </div>
            ) : null}
            {isInstallmentPayment && installmentsRemainingTotal != null ? (
              <div className="pr-row">
                <dt>المتبقي من الأقساط :</dt>
                <dd className="pr-nowrap">{formatMoney(installmentsRemainingTotal)}</dd>
              </div>
            ) : null}
            {isInstallmentPayment && remainingInstallmentsCount != null ? (
              <div className="pr-row">
                <dt>الأقساط المتبقية :</dt>
                <dd>{formatRemainingInstallmentsCount(remainingInstallmentsCount)}</dd>
              </div>
            ) : null}
            {displayAllocations.length > 1 ? (
              <div className="pr-alloc-block">
                <div className="pr-alloc-heading">توزيع الأقساط :</div>
                {displayAllocations.map((allocation) => (
                  <div
                    key={`${allocation.id}-${allocation.sequence ?? 'x'}`}
                    className="pr-alloc-item"
                  >
                    <span>قسط #{allocation.sequence ?? '—'}</span>
                    <span className="pr-nowrap">{formatMoney(Number(allocation.amount))}</span>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="pr-row">
              <dt>طريقة الدفع :</dt>
              <dd>{paymentMethodLabels[payment.payment_method ?? ''] ?? payment.payment_method ?? '—'}</dd>
            </div>
            {transferDetail ? (
              <div className="pr-transfer-block">
                <div className="pr-transfer-heading">تفاصيل الدفع :</div>
                {transferDetail.sender_transfer_number ? (
                  <div className="pr-transfer-row">
                    <span className="pr-transfer-label">من :</span>
                    <span dir="ltr" className="pr-nowrap">{transferDetail.sender_transfer_number}</span>
                  </div>
                ) : null}
                {transferDetail.account_number || recipientMeta ? (
                  <div className="pr-transfer-row">
                    <span className="pr-transfer-label">إلى :</span>
                    <span className="pr-transfer-val">
                      {transferDetail.account_number ? (
                        <span dir="ltr" className="pr-nowrap">{transferDetail.account_number}</span>
                      ) : null}
                      {recipientMeta ? (
                        <span className="pr-transfer-sub">{recipientMeta}</span>
                      ) : null}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
            {payment.user?.name ? (
              <div className="pr-row">
                <dt>الموظف :</dt>
                <dd>{payment.user.name}</dd>
              </div>
            ) : null}
            {branchName ? (
              <div className="pr-row">
                <dt>الفرع :</dt>
                <dd>{branchName}</dd>
              </div>
            ) : null}
          </dl>

          <div className="pr-amount-badge">
            <div className="pr-amount-badge-inner">
              <p className="pr-amount-label">
                {displayAllocations.length > 1 ? 'إجمالي الدفعة المحصّلة' : 'المبلغ المحصّل'}
              </p>
              <p className="pr-amount-value">{formatMoney(totalAmount)}</p>
            </div>
          </div>

          {showContractRemainingBox ? (
            <div className="pr-remaining-box">
              <div className="pr-remaining-row">
                <span>المتبقي على العقد :</span>
                <strong className="pr-nowrap">{formatMoney(contractRemaining)}</strong>
              </div>
            </div>
          ) : null}

          <footer className="pr-footer">
            <p className="pr-footer-highlight">
              <span className="pr-star" aria-hidden="true">★</span> شكراً لاختياركم شركة العراقي
            </p>
            <p className="pr-footer-note">هذا الإيصال دليل على استلام المبلغ المذكور</p>
            <div className="pr-support-line">
              <span>خدمة العملاء :</span>
              <span dir="ltr" className="pr-support-num">
                {CUSTOMER_SUPPORT_PHONE}
              </span>
            </div>
          </footer>
        </div>
      </div>
    </article>
  )
})
