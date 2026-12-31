import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { InstallmentDiscount, PaymentTransaction, SalesInvoice } from '../../api/types'
import { formatContractMoney, reconcileContractLedger } from '../../lib/customerContracts'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { openPaymentReceiptPrint, openPaymentReceiptsPrint } from '../../lib/paymentReceipt'
import { resolveReceiptOperationLabel } from '../../lib/paymentReceiptConsolidation'
import { userCanPerform } from '../../lib/access'
import { useAuthStore } from '../../stores/authStore'
import { PaymentVerificationPanel } from './PaymentVerificationPanel'
import { RefundPaymentModal, type RefundPaymentTarget } from '../payments/RefundPaymentModal'
import { formatInvoiceDate } from '../../lib/sales'
import { AsyncState } from '../AsyncState'
import { DataTable } from '../DataTable'

const paymentMethodLabels: Record<string, string> = {
  cash: 'نقدي',
  wallet: 'محفظة',
  instapay: 'إنستاباي',
  bank_transfer: 'تحويل بنكي',
  card: 'بطاقة',
  distributor_balance: 'رصيد موزع',
}

interface ContractPaymentsTabProps {
  invoice: SalesInvoice
  active: boolean
}

function recordedOrMissing(value?: string | null): string {
  return value?.trim() ? value.trim() : 'غير مسجّل'
}

function formatPaymentMethod(value?: string | null): string {
  if (!value?.trim()) return 'غير مسجّل'
  return value
    .split(',')
    .map((method) => method.trim())
    .filter(Boolean)
    .map((method) => paymentMethodLabels[method] ?? method)
    .join(' + ')
}

function installmentLabel(payment: PaymentTransaction): string | number {
  if (payment.active_installment_allocations?.length) {
    return payment.active_installment_allocations.map((allocation) =>
      `${allocation.installment_item?.sequence ?? '—'} (${formatContractMoney(Number(allocation.principal) + Number(allocation.late_fee))})`,
    ).join('، ')
  }
  const item = payment.installment_item
  return item?.installment_number ?? item?.sequence ?? '—'
}

export function ContractPaymentsTab({ invoice, active }: ContractPaymentsTabProps) {
  const user = useAuthStore((s) => s.user)
  const isLockedClosed = invoice.contract_status === 'returned' || invoice.contract_status === 'cancelled'
  const canRefund = !isLockedClosed && userCanPerform(user, 'payments.refund')
  const [refundTarget, setRefundTarget] = useState<RefundPaymentTarget | null>(null)
  const embeddedPayments = invoice.payment_transactions ?? []
  const shouldFetchFallback = active && embeddedPayments.length === 0

  const fallbackQuery = useQuery({
    queryKey: ['payment-transactions', 'contract', invoice.id],
    queryFn: async () => {
      const { data } = await api.get<{ data: PaymentTransaction[] }>('/payment-transactions', {
        params: { sales_invoice_id: invoice.id, per_page: 100 },
      })
      return data.data ?? []
    },
    enabled: shouldFetchFallback,
  })

  const ledgerSource = useMemo(
    () => (embeddedPayments.length > 0 ? invoice : { ...invoice, payment_transactions: fallbackQuery.data ?? [] }),
    [embeddedPayments.length, fallbackQuery.data, invoice],
  )
  const ledger = useMemo(() => reconcileContractLedger(ledgerSource), [ledgerSource])

  const payments = useMemo(() => {
    return [...(ledgerSource.payment_transactions ?? [])].sort((a, b) => {
      const dateA = a.paid_at ? new Date(a.paid_at).getTime() : 0
      const dateB = b.paid_at ? new Date(b.paid_at).getTime() : 0
      return dateB - dateA
    })
  }, [ledgerSource.payment_transactions])
  const reversedTotal = useMemo(() => {
    const voided = payments
      .filter(
        (payment) =>
          Number(payment.amount ?? 0) > 0 &&
          !payment.refund_of_id &&
          (payment.status === 'void' || payment.status === 'voided'),
      )
      .reduce((sum, payment) => sum + Number(payment.amount ?? 0), 0)
    const refunded = payments
      .filter((payment) => Number(payment.amount ?? 0) < 0 || Boolean(payment.refund_of_id))
      .reduce((sum, payment) => sum + Math.abs(Number(payment.amount ?? 0)), 0)
    return Math.round(Math.max(voided, refunded) * 100) / 100
  }, [payments])

  const activePositiveIds = useMemo(
    () =>
      payments
        .filter((payment) => payment.status === 'active' && Number(payment.amount ?? 0) > 0 && !payment.refund_of_id)
        .map((payment) => payment.id)
        .sort((a, b) => a - b),
    [payments],
  )
  const legacyCredits = ledger.legacyCredits
  const discounts = invoice.installment_discounts ?? []

  return (
    <section>
      <AsyncState
        isLoading={shouldFetchFallback && fallbackQuery.isLoading}
        isError={shouldFetchFallback && fallbackQuery.isError}
        error={fallbackQuery.error}
      >
        {activePositiveIds.length > 1 ? (
          <div className="mb-sm flex justify-end">
            <button
              type="button"
              onClick={() => openPaymentReceiptsPrint(activePositiveIds, { reprint: true })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-1.5 text-xs font-semibold text-primary hover:bg-primary/5"
            >
              إعادة طباعة الإيصال المجمع ({activePositiveIds.length})
            </button>
          </div>
        ) : null}
        {reversedTotal > 0 ? (
          <div className="mb-sm rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm text-error">
            إجمالي المبالغ المعكوسة / المستردة على هذا العقد: <strong>{formatContractMoney(reversedTotal)}</strong>
          </div>
        ) : null}
        <DataTable<PaymentTransaction>
          data={payments}
          keyExtractor={(row) => row.id}
          pageSize={12}
          emptyMessage="لا توجد مدفوعات على هذا التعاقد"
          columns={[
            {
              key: 'paid_at',
              header: 'التاريخ',
              render: (row) => (row.paid_at ? formatInvoiceDate(row.paid_at) : 'غير مسجّل'),
            },
            {
              key: 'amount',
              header: 'المبلغ',
              render: (row) => (
                <span className="whitespace-nowrap">{formatContractMoney(Number(row.amount ?? 0))}</span>
              ),
            },
            {
              key: 'payment_source',
              header: 'نوع العملية',
              render: (row) => {
                const isReturnRefund = row.payment_source === 'contract_disbursement'
                const label = isReturnRefund
                  ? 'استرداد استرجاع'
                  : (row.source_label || resolveReceiptOperationLabel(row))
                return (
                  <span className={isReturnRefund ? 'font-semibold text-error' : ''}>
                    {label}
                  </span>
                )
              },
            },
            {
              key: 'payment_method',
              header: 'طريقة الدفع',
              render: (row) => formatPaymentMethod(row.payment_method),
            },
            {
              key: 'installment',
              header: 'القسط',
              render: (row) => installmentLabel(row),
            },
            {
              key: 'collector',
              header: 'المحصّل',
              render: (row) => recordedOrMissing(row.user?.name),
            },
            {
              key: 'notes',
              header: 'ملاحظات / الحالة',
              render: (row) => [
                row.status === 'void' || row.status === 'voided' ? 'ملغى / معكوس' : null,
                row.payment_source === 'contract_disbursement'
                  ? (row.status === 'void' || row.status === 'voided' ? 'استرداد استرجاع ملغى' : 'تم الصرف — سارٍ')
                  : row.refund_of_id
                    ? 'استرداد'
                    : null,
                row.notes?.trim(),
                row.refund_of_id && row.reference ? `مرجع الصرف ${row.reference}` : null,
              ].filter(Boolean).join(' · ') || '—',
            },
            {
              key: 'actions',
              header: 'إجراءات',
              render: (row) => {
                const isReturnRefund = row.payment_source === 'contract_disbursement'
                const isReversal = row.status === 'void' || row.status === 'voided' || Boolean(row.refund_of_id) || row.status === 'refunded' || isReturnRefund
                return (
                  <div className="flex flex-wrap items-center gap-xs">
                    {Number(row.amount ?? 0) !== 0 ? (
                      <button
                        type="button"
                        onClick={() => openPaymentReceiptPrint(row.id, { reprint: true })}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        {isReturnRefund
                          ? 'إعادة طباعة مستند الاسترداد'
                          : isReversal
                            ? 'طباعة مستند عكسي'
                            : 'إعادة طباعة الإيصال'}
                      </button>
                    ) : null}
                    {canRefund && row.status === 'active' && Number(row.amount ?? 0) > 0 && !isReturnRefund ? (
                      <button
                        type="button"
                        onClick={() =>
                          setRefundTarget({
                            id: row.id,
                            amount: row.amount ?? 0,
                            refunded_amount: row.refunded_amount ?? 0,
                            transaction_number: row.transaction_number,
                          })
                        }
                        className="text-xs font-medium text-error hover:underline"
                      >
                        عكس التحصيل
                      </button>
                    ) : null}
                  </div>
                )
              },
            },
          ]}
        />
        <RefundPaymentModal
          payment={refundTarget}
          open={refundTarget !== null}
          onClose={() => setRefundTarget(null)}
        />
        {legacyCredits.length > 0 ? (
          <div className="mt-md">
            <h3 className="mb-sm text-sm font-semibold text-on-surface">سجل قديم غير مؤكد</h3>
            <p className="mb-sm text-xs text-on-surface-variant">
              مبالغ ظاهرة في جدول الأقساط بدون سند تحصيل. لا تُحسب ضمن المسدد المؤكد.
            </p>
            <DataTable
              data={legacyCredits}
              keyExtractor={(row) => row.installmentItemId}
              pageSize={12}
              columns={[
                {
                  key: 'label',
                  header: 'الحالة',
                  render: () => 'سجل قديم غير مؤكد',
                },
                {
                  key: 'installment',
                  header: 'القسط',
                  render: (row) => row.installmentNumber ?? '—',
                },
                {
                  key: 'amount',
                  header: 'المبلغ',
                  render: (row) => formatContractMoney(row.amount),
                },
                {
                  key: 'paidAt',
                  header: 'تاريخ الجدول',
                  render: (row) => (row.paidAt ? formatInvoiceDate(row.paidAt) : '—'),
                },
              ]}
            />
          </div>
        ) : null}
        {discounts.length > 0 ? (
          <div className="mt-md">
            <h3 className="mb-xs text-sm font-semibold text-on-surface">
              خصومات الأقساط الإدارية (غير نقدية — لا تدخل الخزنة)
            </h3>
            <p className="mb-sm text-xs text-on-surface-variant">
              تظهر هنا منفصلة عن التحصيل النقدي للتمييز الواضح بين المدفوع فعليًا والخصم الإداري.
            </p>
            <DataTable<InstallmentDiscount>
              data={discounts}
              keyExtractor={(row) => row.id}
              pageSize={12}
              columns={[
                {
                  key: 'created_at',
                  header: 'التاريخ',
                  render: (row) => (row.created_at ? formatDatetime12hDisplay(row.created_at) : '—'),
                },
                {
                  key: 'installment',
                  header: 'القسط',
                  render: (row) => row.installment_item?.sequence ?? row.installment_item_id,
                },
                {
                  key: 'amount',
                  header: 'مبلغ الخصم',
                  render: (row) => (
                    <span className="whitespace-nowrap font-semibold tabular-nums text-amber-800">
                      {formatContractMoney(Number(row.amount ?? 0))}
                      {row.discount_type === 'percent' && row.discount_percent ? ` (${Number(row.discount_percent)}%)` : ''}
                    </span>
                  ),
                },
                {
                  key: 'actor',
                  header: 'المدير',
                  render: (row) => row.created_by_user?.name ?? '—',
                },
                {
                  key: 'reason',
                  header: 'السبب / الحالة',
                  render: (row) => (
                    <span>
                      {row.reversed_at ? `[معكوس] ${row.reversal_reason ?? ''} — الأصل: ` : ''}
                      {row.reason}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        ) : null}
        {!isLockedClosed ? <PaymentVerificationPanel invoice={ledgerSource} ledger={ledger} /> : null}
      </AsyncState>
    </section>
  )
}
