import { forwardRef } from 'react'
import type { GeneralSettings, OrganizationProfile, PaymentTransactionReceipt } from '../../api/types'
import { CUSTOMER_SUPPORT_PHONE } from '../../lib/companyContacts'
import { contractKindLabel } from '../../lib/contractKinds'
import { extractTransferDetail } from '../../lib/paymentSources'
import {
  resolvePaymentMethodLabel,
  resolveReceiptOperationLabel,
} from '../../lib/paymentReceiptConsolidation'
import { resolvePublicStorageUrl } from '../../lib/storageUrl'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'

const reviewStatusLabels: Record<string, string> = {
  pending: 'قيد المراجعة',
  approved: 'معتمد',
  rejected: 'مرفوض',
  cancelled: 'ملغى',
}

const transactionStatusLabels: Record<string, string> = {
  active: 'سارٍ',
  void: 'ملغى / معكوس',
  voided: 'ملغى / معكوس',
  refunded: 'مُسترد',
}

interface Props {
  payment: PaymentTransactionReceipt
  organization?: OrganizationProfile | null
  general?: GeneralSettings | null
  reprint?: boolean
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
  { payment, organization: organizationProp, general: generalProp, reprint = false },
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
  const rawTotalAmount =
    typeof payment.batch_total === 'number' && payment.batch_total > 0
      ? payment.batch_total
      : Number(payment.amount ?? 0)
  const isVoided = payment.status === 'void' || payment.status === 'voided'
  const isReturnRefund = payment.payment_source === 'contract_disbursement'
  const isRefundDoc = payment.refund_of_id != null || rawTotalAmount < 0 || isReturnRefund
  const isRefunded = payment.status === 'refunded'
  const isReversal = isVoided || isRefundDoc || isRefunded
  const totalAmount = Math.abs(rawTotalAmount)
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
        ? multiAllocationSequences.join('، ')
        : null
      : singleInstallmentSeq != null
        ? String(singleInstallmentSeq)
        : null
  const remainingInstallmentsCount =
    typeof payment.remaining_installments_count === 'number'
      ? Math.max(0, payment.remaining_installments_count)
      : null
  const txnNumbers =
    payment.batch_transaction_numbers && payment.batch_transaction_numbers.length > 1
      ? payment.batch_transaction_numbers.join('، ')
      : payment.transaction_number
  const invoiceNumber = payment.sales_invoice?.invoice_number ?? null
  const contractTypeText = payment.sales_invoice?.contract_kind
    ? contractKindLabel(payment.sales_invoice.contract_kind)
    : null
  const contractLineText = [contractTypeText, invoiceNumber ? `#${invoiceNumber}` : null]
    .filter(Boolean)
    .join(' — ')
  const deviceSerial = payment.device_serial?.trim() || null
  const batchLines = payment.batch_lines && payment.batch_lines.length > 1 ? payment.batch_lines : null
  const hasMixedMethods = Boolean(payment.has_mixed_payment_methods)
  const paymentMethodLabel = payment.payment_method_summary
    ? payment.payment_method_summary
    : resolvePaymentMethodLabel(payment.payment_method)
  const referenceText = !batchLines
    ? (payment.reference?.trim() || transferDetail?.sender_transfer_number?.trim() || null)
    : null
  const remainingBalance =
    typeof payment.contract_balance_after === 'number'
      ? Math.max(0, payment.contract_balance_after)
      : payment.sales_invoice?.balance_due != null
        ? Math.max(0, Number(payment.sales_invoice.balance_due))
        : null
  const reviewStatusText = payment.sales_invoice?.review_status
    ? (reviewStatusLabels[payment.sales_invoice.review_status] ?? payment.sales_invoice.review_status)
    : null
  const txnStatusText = isReturnRefund
    ? payment.status === 'void' || payment.status === 'voided'
      ? 'ملغى / معكوس'
      : 'تم الصرف — سارٍ'
    : payment.status
      ? (transactionStatusLabels[payment.status] ?? payment.status)
      : null
  const ribbonTitle = isVoided
    ? 'مستند عكسي — إلغاء دفعة'
    : isReturnRefund
      ? 'مستند عكسي — استرداد استرجاع'
      : isRefundDoc
        ? 'مستند عكسي — استرداد'
        : isRefunded
          ? 'إيصال دفعة مستردة'
          : batchLines
            ? 'إيصال دفع مجمع'
            : isInstallmentPayment
              ? 'إيصال تحصيل'
              : 'إيصال دفع'
  const amountLabel = isVoided
    ? 'المبلغ الملغى / المعكوس'
    : isReturnRefund
      ? 'مبلغ الاسترداد'
      : isRefundDoc
        ? 'المبلغ المسترد'
        : batchLines
          ? 'الإجمالي المدفوع'
          : displayAllocations.length > 1
            ? 'إجمالي الدفعة المحصّلة'
            : 'المبلغ المدفوع'

  return (
    <article ref={ref} className={`payment-receipt${isReversal ? ' payment-receipt--reversal' : ''}`}>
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
              <span className={`pr-ribbon-tail pr-ribbon-tail-right${isReversal ? ' pr-ribbon-tail--reversal' : ''}`} aria-hidden="true" />
              <h1 className={`pr-ribbon${isReversal ? ' pr-ribbon--reversal' : ''}`}>{ribbonTitle}</h1>
              <span className={`pr-ribbon-tail pr-ribbon-tail-left${isReversal ? ' pr-ribbon-tail--reversal' : ''}`} aria-hidden="true" />
            </div>
            {reprint ? <div className="pr-copy-badge">نسخة — إعادة طباعة</div> : null}
          </div>

          <dl className="pr-meta">
            <div className="pr-row">
              <dt>رقم الإيصال / العملية :</dt>
              <dd dir="ltr">{txnNumbers}</dd>
            </div>
            <div className="pr-row">
              <dt>التاريخ والوقت :</dt>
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
            {contractLineText ? (
              <div className="pr-row">
                <dt>العقد / الفاتورة :</dt>
                <dd>{contractLineText}</dd>
              </div>
            ) : null}
            {deviceSerial ? (
              <div className="pr-row">
                <dt>الجهاز / السريال :</dt>
                <dd dir="ltr">{deviceSerial}</dd>
              </div>
            ) : null}
            {batchLines ? (
              <div className="pr-alloc-block pr-lines-block">
                <div className="pr-alloc-heading">تفاصيل البنود المدفوعة :</div>
                {batchLines.map((line) => {
                  const showMethodOrRef = hasMixedMethods || Boolean(line.reference) || Boolean(line.account_number)
                  const recipientInfo = [line.beneficiary_name, line.bank_name].filter(Boolean).join(' — ')
                  return (
                    <div key={line.id} className="pr-line-item">
                      <div className="pr-line-top">
                        <span>
                          {line.label} (<span dir="ltr">{line.transaction_number}</span>)
                        </span>
                        <span className="pr-nowrap">{formatMoney(Number(line.amount))}</span>
                      </div>
                      {showMethodOrRef ? (
                        <div className="pr-line-sub">
                          <span>{line.payment_method_label}</span>
                          {line.reference ? (
                            <span dir="ltr"> · مرجع: {line.reference}</span>
                          ) : null}
                          {line.account_number ? (
                            <span dir="ltr"> · إلى: {line.account_number}</span>
                          ) : null}
                          {recipientInfo ? <span> ({recipientInfo})</span> : null}
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="pr-row">
                <dt>نوع العملية :</dt>
                <dd>{resolveReceiptOperationLabel(payment)}</dd>
              </div>
            )}
            {isInstallmentPayment && installmentNumberText ? (
              <div className="pr-row">
                <dt>رقم القسط :</dt>
                <dd>{installmentNumberText}</dd>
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
              <dd>{paymentMethodLabel}</dd>
            </div>
            {referenceText ? (
              <div className="pr-row">
                <dt>المرجع :</dt>
                <dd dir="ltr">{referenceText}</dd>
              </div>
            ) : null}
            {!batchLines && transferDetail ? (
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
            {payment.refund_of?.transaction_number ? (
              <div className="pr-row">
                <dt>العملية الأصلية :</dt>
                <dd dir="ltr">{payment.refund_of.transaction_number}</dd>
              </div>
            ) : null}
            {payment.refund_reason ? (
              <div className="pr-row">
                <dt>سبب الإلغاء / الاسترداد :</dt>
                <dd>{payment.refund_reason}</dd>
              </div>
            ) : null}
            {reviewStatusText ? (
              <div className="pr-row">
                <dt>حالة الاعتماد :</dt>
                <dd>{reviewStatusText}</dd>
              </div>
            ) : null}
            {txnStatusText ? (
              <div className="pr-row">
                <dt>حالة الإيصال :</dt>
                <dd>{txnStatusText}</dd>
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

          <div className={`pr-amount-badge${isReversal ? ' pr-amount-badge--reversal' : ''}`}>
            <div className={`pr-amount-badge-inner${isReversal ? ' pr-amount-badge-inner--reversal' : ''}`}>
              <p className="pr-amount-label">{amountLabel}</p>
              <p className="pr-amount-value">{isRefundDoc ? `-${formatMoney(totalAmount)}` : formatMoney(totalAmount)}</p>
            </div>
          </div>

          {remainingBalance != null && !isReversal ? (
            <div className="pr-remaining-box">
              <div className="pr-remaining-row">
                <span>المتبقي على العقد :</span>
                <strong>{formatMoney(remainingBalance)}</strong>
              </div>
            </div>
          ) : null}

          <footer className="pr-footer">
            <p className="pr-footer-highlight">
              شكراً لاختياركم شركة العراقي <span className="pr-star" aria-hidden="true">★</span>
            </p>
            <p className="pr-footer-note">
              {isReversal
                ? 'هذا المستند العكسي دليل على إلغاء أو استرداد العملية المذكورة'
                : 'هذا الإيصال دليل على استلام المبلغ المذكور'}
            </p>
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
