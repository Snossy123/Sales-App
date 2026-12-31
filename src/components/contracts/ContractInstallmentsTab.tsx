import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { InstallmentDiscount, InstallmentItem, SalesInvoice } from '../../api/types'
import { userCanPerform } from '../../lib/access'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import {
  buildContractSummary,
  formatContractMoney,
  getInstallmentItems,
  getInstallmentNumber,
  installmentDiscountAmount,
  installmentRemainingAmount,
  installmentStatusLabel,
  legacyCreditForItem,
  normalizeInstallmentStatus,
  reconcileContractLedger,
  splitOwnershipTransferInstallmentItems,
} from '../../lib/customerContracts'
import { formatInvoiceDate } from '../../lib/sales'
import { useAuthStore } from '../../stores/authStore'
import { DataTable } from '../DataTable'
import { StatusBadge } from '../StatusBadge'
import { ToastBanner } from '../ToastBanner'
import { InstallmentDiscountModal } from './InstallmentDiscountModal'
import { ReverseInstallmentDiscountModal } from './ReverseInstallmentDiscountModal'

interface ContractInstallmentsTabProps {
  invoice: SalesInvoice
}

function sortInstallmentItems(rows: InstallmentItem[]): InstallmentItem[] {
  return [...rows].sort((a, b) => {
    const numA = getInstallmentNumber(a)
    const numB = getInstallmentNumber(b)
    if (numA !== numB) return numA - numB
    return new Date(a.due_date).getTime() - new Date(b.due_date).getTime()
  })
}

function OwnershipTransferSourceLink({ invoice }: { invoice: SalesInvoice }) {
  const sourceContractId =
    invoice.source_invoice?.id ?? invoice.source_sales_invoice_id ?? null
  const sourceInvoiceNumber =
    invoice.source_invoice?.invoice_number ??
    (sourceContractId ? `#${sourceContractId}` : null)

  if (!sourceContractId) return null

  return (
    <div className="rounded-lg border border-primary/25 bg-primary/5 px-md py-sm text-sm text-on-surface">
      <p>
        الأقساط المتبقية تُجمَّد على العقد السابق وتُنقل إلى عقد النقل عند التأكيد.
      </p>
      <Link
        to={`/contracts/${sourceContractId}?tab=installments`}
        className="mt-xs inline-flex font-medium text-primary hover:underline"
      >
        عرض أقساط العقد السابق
        {sourceInvoiceNumber ? ` (${sourceInvoiceNumber})` : ''}
      </Link>
    </div>
  )
}

function installmentBadgeStatus(row: InstallmentItem): string {
  if (row.status === 'cancelled') {
    return 'cancelled'
  }
  if (row.is_ownership_transferred || row.ownership_transferred_at) {
    return 'blocked'
  }
  if (row.is_suspended || row.suspended_at) {
    return 'blocked'
  }
  return normalizeInstallmentStatus(String(row.status), row.due_date)
}

function canDiscountRow(row: InstallmentItem, isLockedContract: boolean): boolean {
  if (isLockedContract) return false
  if (row.id <= 0) return false
  if (row.status === 'cancelled' || row.status === 'paid') return false
  if (row.is_suspended || row.suspended_at) return false
  if (row.is_ownership_transferred || row.ownership_transferred_at) return false
  return installmentRemainingAmount(row) > 0.009
}

function InstallmentsTable({
  items,
  emptyMessage,
  ledger,
  canDiscount,
  isLockedContract,
  onDiscount,
}: {
  items: InstallmentItem[]
  emptyMessage: string
  ledger: ReturnType<typeof reconcileContractLedger>
  canDiscount: boolean
  isLockedContract: boolean
  onDiscount: (item: InstallmentItem) => void
}) {
  const columns = [
    {
      key: 'installment_number',
      header: 'قسط رقم',
      render: (row: InstallmentItem) => getInstallmentNumber(row) || '—',
    },
    {
      key: 'due_date',
      header: 'الاستحقاق',
      render: (row: InstallmentItem) => formatInvoiceDate(row.due_date),
    },
    {
      key: 'amount',
      header: 'المطلوب سداده',
      render: (row: InstallmentItem) => formatContractMoney(Number(row.amount)),
    },
    {
      key: 'paid_amount',
      header: 'مسدد (نقدي)',
      render: (row: InstallmentItem) => formatContractMoney(Number(row.paid_amount ?? 0)),
    },
    {
      key: 'discount_amount',
      header: 'خصم / مكافأة',
      render: (row: InstallmentItem) => {
        const discount = installmentDiscountAmount(row)
        return discount > 0.009 ? (
          <span className="font-semibold tabular-nums text-amber-800">
            {formatContractMoney(discount)}
          </span>
        ) : (
          '—'
        )
      },
    },
    {
      key: 'remaining',
      header: 'متبقي',
      render: (row: InstallmentItem) =>
        row.status === 'cancelled'
          ? formatContractMoney(0)
          : row.is_suspended || row.suspended_at
            ? '—'
            : formatContractMoney(installmentRemainingAmount(row)),
    },
    {
      key: 'paid_at',
      header: 'تاريخ السداد',
      render: (row: InstallmentItem) => (row.paid_at ? formatInvoiceDate(row.paid_at) : '—'),
    },
    {
      key: 'status',
      header: 'الحالة',
      render: (row: InstallmentItem) => (
        <div className="flex flex-wrap items-center gap-xs">
          <StatusBadge
            status={installmentBadgeStatus(row)}
            label={installmentStatusLabel(String(row.status), row.due_date, row)}
          />
          {legacyCreditForItem(ledger, row.id) > 0 ? (
            <span className="text-xs text-on-surface-variant">سجل قديم غير مؤكد</span>
          ) : null}
        </div>
      ),
    },
    ...(canDiscount
      ? [
          {
            key: 'actions',
            header: 'إجراء',
            render: (row: InstallmentItem) =>
              canDiscountRow(row, isLockedContract) ? (
                <button
                  type="button"
                  onClick={() => onDiscount(row)}
                  className="inline-flex whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  خصم
                </button>
              ) : (
                <span className="text-xs text-on-surface-variant">—</span>
              ),
          },
        ]
      : []),
  ]

  return (
    <DataTable<InstallmentItem>
      data={items}
      keyExtractor={(row) => row.id}
      pageSize={12}
      emptyMessage={emptyMessage}
      columns={columns}
    />
  )
}

function SummaryCard({ label, value, tone = 'default' }: { label: string; value: string; tone?: 'default' | 'amber' | 'emerald' }) {
  const valueClass =
    tone === 'amber'
      ? 'text-amber-800'
      : tone === 'emerald'
        ? 'text-emerald-800'
        : 'text-on-surface'
  return (
    <div className="rounded-xl border border-outline-variant bg-surface-container-lowest px-md py-sm">
      <p className="text-xs text-on-surface-variant">{label}</p>
      <p className={`mt-xs whitespace-nowrap text-sm font-semibold tabular-nums ${valueClass}`}>
        {value}
      </p>
    </div>
  )
}

export function ContractInstallmentsTab({ invoice }: ContractInstallmentsTabProps) {
  const user = useAuthStore((s) => s.user)
  const canDiscount = userCanPerform(user, 'installments.discount')
  const isLockedContract = invoice.contract_status === 'returned' || invoice.contract_status === 'cancelled'
  const isOwnershipTransfer = invoice.contract_kind === 'ownership_transfer'
  const [discountTarget, setDiscountTarget] = useState<InstallmentItem | null>(null)
  const [reverseTarget, setReverseTarget] = useState<InstallmentDiscount | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const { feeItems, transferredBalanceItems } = useMemo(() => {
    if (isOwnershipTransfer) {
      const split = splitOwnershipTransferInstallmentItems(invoice)
      return {
        feeItems: sortInstallmentItems(split.feeItems),
        transferredBalanceItems: sortInstallmentItems(split.transferredBalanceItems),
      }
    }

    const source = getInstallmentItems(invoice)
    const rows = source.length > 0 ? source : (invoice.installment_items ?? [])
    return {
      feeItems: sortInstallmentItems(rows),
      transferredBalanceItems: [] as InstallmentItem[],
    }
  }, [invoice, isOwnershipTransfer])

  const summary = buildContractSummary(invoice)
  const ledger = reconcileContractLedger(invoice)
  const feeTotalDue = feeItems.reduce((sum, item) => sum + Number(item.amount ?? 0), 0)
  const transferredTotalDue = transferredBalanceItems.reduce(
    (sum, item) => sum + Number(item.amount ?? 0),
    0,
  )
  const discounts = invoice.installment_discounts ?? []
  const rewardApplications = invoice.reward_applications ?? []

  if (feeItems.length === 0 && transferredBalanceItems.length === 0) {
    if (isOwnershipTransfer) {
      return (
        <div className="space-y-md">
          <div className="rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-lg text-center text-sm text-on-surface-variant">
            <p>
              الأقساط المتبقية تُجمَّد على العقد السابق وتُنقل إلى عقد النقل عند التأكيد.
            </p>
          </div>
          <OwnershipTransferSourceLink invoice={invoice} />
        </div>
      )
    }

    return (
      <p className="rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-lg text-center text-sm text-on-surface-variant">
        لا توجد أقساط على هذا التعاقد
      </p>
    )
  }

  const isReturned = invoice.contract_status === 'returned'

  return (
    <section className="space-y-md">
      {toastMessage ? (
        <ToastBanner message={toastMessage} onDismiss={() => setToastMessage(null)} />
      ) : null}

      {isReturned ? (
        <div className="rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm text-error">
          تم استرجاع هذا العقد — الأقساط الأصلية ملغاة/موقوفة ولا تظهر كأقساط قادمة، وتحصيل واختيار وخصم الأقساط مقفولة.
        </div>
      ) : null}
      {isOwnershipTransfer ? <OwnershipTransferSourceLink invoice={invoice} /> : null}

      {isOwnershipTransfer && transferredBalanceItems.length > 0 ? (
        <div className="space-y-sm">
          <h3 className="text-sm font-bold text-on-surface">الأقساط المنقولة من العقد السابق</h3>
          <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-3">
            <SummaryCard label="عدد الأقساط" value={String(transferredBalanceItems.length)} />
            <SummaryCard
              label="إجمالي الأقساط"
              value={formatContractMoney(transferredTotalDue)}
            />
          </div>
          <InstallmentsTable
            items={transferredBalanceItems}
            emptyMessage="لا توجد أقساط منقولة"
            ledger={ledger}
            canDiscount={canDiscount}
            isLockedContract={isLockedContract}
            onDiscount={setDiscountTarget}
          />
        </div>
      ) : null}

      {feeItems.length > 0 ? (
        <div className="space-y-sm">
          {isOwnershipTransfer ? (
            <h3 className="text-sm font-bold text-on-surface">أقساط رسوم نقل الملكية</h3>
          ) : null}

          {!isOwnershipTransfer ? (
            <>
              <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-4">
                <SummaryCard
                  label="عدد الأقساط"
                  value={String(summary.installmentCount || feeItems.length)}
                />
                <SummaryCard label="المقدمة" value={formatContractMoney(summary.downPayment)} />
                <SummaryCard label="إجمالي الأقساط" value={formatContractMoney(feeTotalDue)} />
                <SummaryCard
                  label="مسدد نقدًا (مؤكد)"
                  value={formatContractMoney(ledger.confirmedInstallmentPaid)}
                  tone="emerald"
                />
                {ledger.confirmedRewardPaid > 0.009 ? (
                  <SummaryCard
                    label="مكافآت رصيد (غير نقدي مؤكد)"
                    value={formatContractMoney(ledger.confirmedRewardPaid)}
                    tone="amber"
                  />
                ) : null}
                <SummaryCard
                  label="إجمالي الخصومات (غير نقدي)"
                  value={formatContractMoney(ledger.installmentDiscountTotal)}
                  tone={ledger.installmentDiscountTotal > 0.009 ? 'amber' : 'default'}
                />
                <SummaryCard
                  label="متبقي مؤكد"
                  value={formatContractMoney(ledger.confirmedOutstanding)}
                />
                <SummaryCard
                  label="متأخر مؤكد"
                  value={formatContractMoney(ledger.confirmedOverdue)}
                />
                <SummaryCard
                  label="سجل قديم غير مؤكد"
                  value={formatContractMoney(ledger.legacyCredit)}
                />
              </div>
              <p className="text-xs text-on-surface-variant">
                الأقساط {formatContractMoney(feeTotalDue)} + المقدمة{' '}
                {formatContractMoney(summary.downPayment)} = إجمالي التعاقد{' '}
                {formatContractMoney(feeTotalDue + summary.downPayment)}
                {ledger.confirmedRewardPaid > 0.009
                  ? ` · مكافآت غير نقدية مؤكدة: ${formatContractMoney(ledger.confirmedRewardPaid)}`
                  : ''}
                {ledger.installmentDiscountTotal > 0.009
                  ? ` · خصومات غير نقدية (لا تدخل الخزنة): ${formatContractMoney(ledger.installmentDiscountTotal)}`
                  : ''}
                {!isReturned && ledger.downPaymentUnverified > 0
                  ? ` · المقدمة غير مؤكدة بسند: ${formatContractMoney(ledger.downPaymentUnverified)}`
                  : ''}
              </p>
            </>
          ) : (
            <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-3">
              <SummaryCard label="عدد الأقساط" value={String(feeItems.length)} />
              <SummaryCard label="إجمالي الأقساط" value={formatContractMoney(feeTotalDue)} />
            </div>
          )}

          <InstallmentsTable
            items={feeItems}
            emptyMessage="لا توجد أقساط على هذا التعاقد"
            ledger={ledger}
            canDiscount={canDiscount}
            isLockedContract={isLockedContract}
            onDiscount={setDiscountTarget}
          />
        </div>
      ) : null}

      {rewardApplications.length > 0 ? (
        <div className="space-y-sm rounded-xl border border-primary/25 bg-primary/5 p-md">
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <div>
              <h3 className="text-sm font-bold text-on-surface">
                تخصيص مكافآت العملاء (دفع/خصم غير نقدي مؤكد)
              </h3>
              <p className="text-xs text-on-surface-variant">
                مربوط مباشرة برصيد التركيبات وعملية الصرف — لا يدخل ضمن التحصيل النقدي ولا يظهر كـ legacy غير مؤكد.
              </p>
            </div>
            {invoice.customer_id ? (
              <Link
                to={`/customers/${invoice.customer_id}?tab=rewards`}
                className="text-xs font-semibold text-primary hover:underline"
              >
                فتح تبويب المكافآت للعميل
              </Link>
            ) : null}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-[13px]">
              <thead className="border-b border-outline-variant text-xs text-on-surface-variant">
                <tr>
                  <th className="py-2 pe-3 text-start font-medium">القسط</th>
                  <th className="py-2 pe-3 text-start font-medium">القيمة</th>
                  <th className="py-2 pe-3 text-start font-medium">قبل ← بعد</th>
                  <th className="py-2 pe-3 text-start font-medium">الترشيح / الصرف</th>
                  <th className="py-2 pe-3 text-start font-medium">الفاعل</th>
                  <th className="py-2 text-start font-medium">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {rewardApplications.map((app, idx) => (
                  <tr key={app.id ?? `ra-${idx}`}>
                    <td className="py-2 pe-3 tabular-nums">
                      #{app.installment_item?.sequence ?? app.installment_number ?? app.installment_item_id ?? '—'}
                    </td>
                    <td className="py-2 pe-3 whitespace-nowrap font-semibold tabular-nums text-primary">
                      {formatContractMoney(Number(app.amount))}
                    </td>
                    <td className="py-2 pe-3 whitespace-nowrap tabular-nums text-on-surface-variant">
                      {app.remaining_before != null ? formatContractMoney(Number(app.remaining_before)) : '—'} ←{' '}
                      <strong className="text-on-surface">
                        {app.remaining_after != null ? formatContractMoney(Number(app.remaining_after)) : '—'}
                      </strong>
                    </td>
                    <td className="py-2 pe-3 text-xs text-on-surface-variant">
                      {app.credit?.referral_lead_id ? `ترشيح #${app.credit.referral_lead_id}` : '—'}
                      {app.redemption?.id || app.redemption_id ? ` · صرف #${app.redemption?.id ?? app.redemption_id}` : ''}
                    </td>
                    <td className="py-2 pe-3 text-xs">
                      {app.is_auto || app.redemption?.is_auto_installment
                        ? 'تلقائي (النظام)'
                        : (app.applied_by_user?.name ?? app.redemption?.redeemed_by?.name ?? app.actor_name ?? 'يدوي')}
                    </td>
                    <td className="py-2 whitespace-nowrap">
                      <StatusBadge
                        status={app.reversed_at ? 'cancelled' : 'paid'}
                        label={app.reversed_at ? 'معكوس' : 'مؤكد'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {discounts.length > 0 ? (
        <div className="space-y-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
          <div>
            <h3 className="text-sm font-bold text-on-surface">سجل خصومات الأقساط (غير نقدية)</h3>
            <p className="text-xs text-on-surface-variant">
              لا تُحسب ضمن التحصيل النقدي ولا تدخل الخزنة. السجلات المعكوسة تبقى ظاهرة للتدقيق.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-[13px]">
              <thead className="border-b border-outline-variant text-xs text-on-surface-variant">
                <tr>
                  <th className="py-2 pe-3 text-start font-medium">القسط</th>
                  <th className="py-2 pe-3 text-start font-medium">القيمة</th>
                  <th className="py-2 pe-3 text-start font-medium">قبل ← بعد</th>
                  <th className="py-2 pe-3 text-start font-medium">السبب</th>
                  <th className="py-2 pe-3 text-start font-medium">المدير / الوقت</th>
                  <th className="py-2 pe-3 text-start font-medium">الحالة</th>
                  {canDiscount && !isLockedContract ? (
                    <th className="py-2 text-start font-medium">إجراء</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/60">
                {discounts.map((d) => {
                  const isReversed = Boolean(d.reversed_at)
                  return (
                    <tr key={d.id} className={isReversed ? 'opacity-70' : ''}>
                      <td className="py-2 pe-3 tabular-nums">
                        #{d.installment_item?.sequence ?? d.installment_item_id}
                      </td>
                      <td className="py-2 pe-3 whitespace-nowrap font-semibold tabular-nums text-amber-800">
                        {formatContractMoney(Number(d.amount))}
                        {d.discount_type === 'percent' && d.discount_percent ? (
                          <span className="ms-1 text-xs font-normal text-on-surface-variant">
                            ({Number(d.discount_percent)}%)
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 pe-3 whitespace-nowrap tabular-nums text-on-surface-variant">
                        {formatContractMoney(Number(d.remaining_before))} ←{' '}
                        <strong className="text-on-surface">{formatContractMoney(Number(d.remaining_after))}</strong>
                      </td>
                      <td className="py-2 pe-3 text-on-surface">
                        {d.reason}
                        {isReversed && d.reversal_reason ? (
                          <p className="mt-0.5 text-xs text-error">
                            سبب الإلغاء: {d.reversal_reason}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-2 pe-3 whitespace-nowrap text-xs text-on-surface-variant">
                        <div className="font-medium text-on-surface">{d.created_by_user?.name ?? '—'}</div>
                        <div>{d.created_at ? formatDatetime12hDisplay(d.created_at) : '—'}</div>
                        {isReversed ? (
                          <div className="mt-0.5 text-error">
                            أُلغي بواسطة {d.reversed_by_user?.name ?? '—'}{' '}
                            {d.reversed_at ? `· ${formatDatetime12hDisplay(d.reversed_at)}` : ''}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2 pe-3 whitespace-nowrap">
                        <StatusBadge
                          status={isReversed ? 'cancelled' : 'paid'}
                          label={isReversed ? 'معكوس' : 'مطبق'}
                        />
                      </td>
                      {canDiscount && !isLockedContract ? (
                        <td className="py-2">
                          {!isReversed ? (
                            <button
                              type="button"
                              onClick={() => setReverseTarget(d)}
                              className="whitespace-nowrap text-xs font-semibold text-error hover:underline"
                            >
                              إلغاء الخصم
                            </button>
                          ) : (
                            <span className="text-xs text-on-surface-variant">—</span>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <InstallmentDiscountModal
        invoiceId={invoice.id}
        item={discountTarget}
        onClose={() => setDiscountTarget(null)}
        onSuccess={(msg) => setToastMessage(msg)}
      />
      <ReverseInstallmentDiscountModal
        invoiceId={invoice.id}
        discount={reverseTarget}
        onClose={() => setReverseTarget(null)}
        onSuccess={(msg) => setToastMessage(msg)}
      />
    </section>
  )
}
