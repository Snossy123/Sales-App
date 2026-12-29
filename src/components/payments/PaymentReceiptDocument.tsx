import { forwardRef } from 'react'
import type { PaymentTransactionReceipt } from '../../api/types'
import { CUSTOMER_SUPPORT_PHONE } from '../../lib/companyContacts'
import { paymentMethodLabels } from '../../lib/paymentSources'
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

function receivingAccountLabel(payment: PaymentTransactionReceipt): string | null {
  const parts: string[] = []
  if (payment.beneficiary_name) parts.push(payment.beneficiary_name)
  if (payment.bank_name) parts.push(payment.bank_name)
  if (payment.account_number) parts.push(payment.account_number)
  if (parts.length === 0 && payment.collection_payment_account?.phone) {
    parts.push(payment.collection_payment_account.phone)
  }
  return parts.length > 0 ? parts.join(' — ') : null
}

function CornerNotch({ className }: { className: string }) {
  return (
    <svg className={`pr-corner ${className}`} viewBox="-1 -1 18 18" aria-hidden="true">
      <path d="M-1,-1 L16,-1 L16,0 A16,16 0 0 1 0,16 L-1,16 Z" fill="#fff" />
      <path d="M16,0 A16,16 0 0 1 0,16" fill="none" stroke="#0f2042" strokeWidth="1.8" />
    </svg>
  )
}

export const PaymentReceiptDocument = forwardRef<HTMLElement, Props>(function PaymentReceiptDocument(
  { payment },
  ref,
) {
  const organization = useOrgSettingsStore((s) => s.organization)
  const general = useOrgSettingsStore((s) => s.general)
  const logoUrl = resolvePublicStorageUrl(general?.logo_url)
  const orgName = organization?.name_ar || organization?.name || 'مؤسسة العراقي'
  const branchName =
    payment.sales_invoice?.branch?.name_ar ||
    payment.sales_invoice?.branch?.name ||
    null
  const accountLabel = receivingAccountLabel(payment)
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
            {logoUrl ? <img src={logoUrl} alt="" className="pr-logo" /> : null}
            <p className="pr-org-name">{orgName}</p>
            {organization?.phone ? (
              <p className="pr-org-phone" dir="ltr">
                {organization.phone}
              </p>
            ) : null}
          </header>

          <div className="pr-ribbon-wrap">
            <span className="pr-ribbon-tail pr-ribbon-tail-right" aria-hidden="true" />
            <h1 className="pr-ribbon">إيصال تحصيل</h1>
            <span className="pr-ribbon-tail pr-ribbon-tail-left" aria-hidden="true" />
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
            {accountLabel ? (
              <div className="pr-row">
                <dt>حساب الاستلام :</dt>
                <dd>{accountLabel}</dd>
              </div>
            ) : null}
            {payment.sender_transfer_number ? (
              <div className="pr-row">
                <dt>رقم تحويل العميل :</dt>
                <dd dir="ltr">{payment.sender_transfer_number}</dd>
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

          {(isInstallmentPayment && payment.installment_remaining_after != null) ||
          payment.contract_balance_after != null ? (
            <div className="pr-remaining-box">
              {isInstallmentPayment && payment.installment_remaining_after != null ? (
                <div className="pr-remaining-row">
                  <span>المتبقي على القسط :</span>
                  <strong className="pr-nowrap">
                    {formatMoney(Number(payment.installment_remaining_after))}
                  </strong>
                </div>
              ) : null}
              {payment.contract_balance_after != null ? (
                <div className="pr-remaining-row">
                  <span>المتبقي على العقد :</span>
                  <strong className="pr-nowrap">
                    {formatMoney(Number(payment.contract_balance_after))}
                  </strong>
                </div>
              ) : null}
            </div>
          ) : null}

          <footer className="pr-footer">
            <p className="pr-footer-highlight">
              <span className="pr-star" aria-hidden="true">★</span> شكراً لتعاملكم معنا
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
