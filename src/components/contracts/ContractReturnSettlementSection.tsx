import type { ContractReturnSettlement } from '../../api/types'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { openPaymentReceiptPrint } from '../../lib/paymentReceipt'
import { localizeAuditNoteLine } from '../../lib/relativeTimeAr'

function fmtMoney(value?: number | null): string {
  if (value == null || Number.isNaN(Number(value))) return 'غير مسجّل'
  return `${Number(value).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`
}

function basisLabel(label?: string | null): string {
  if (label === 'cash_annual_price') return 'سعر الكاش السنوي'
  if (label === 'cash_price') return 'سعر الكاش'
  if (label === 'sell_price') return 'سعر البيع'
  return 'غير مسجّل'
}

function disbursementStatusLabel(status?: string | null): string {
  if (!status) return 'لا يوجد استرداد'
  if (status === 'active' || status === 'recorded') return 'تم صرف استرداد الاسترجاع'
  if (status === 'void' || status === 'voided' || status === 'refunded') return 'ملغي / معكوس'
  return status
}

function collectionStatusLabel(status?: string | null): string {
  if (!status) return 'لا يوجد تحصيل'
  if (status === 'collected') return 'تم التحصيل بالكامل'
  if (status === 'partial') return 'تحصيل جزئي'
  if (status === 'scheduled') return 'مجدول للتحصيل'
  if (status === 'partial_scheduled') return 'مقدم ومجدول المتبقي'
  if (status === 'pending') return 'بانتظار التحصيل'
  return status
}

function paymentMethodLabel(method?: string | null): string {
  if (!method) return '—'
  const map: Record<string, string> = {
    cash: 'نقدي',
    wallet: 'محفظة',
    instapay: 'انستا',
    bank_transfer: 'تحويل بنكي',
  }
  return map[method] ?? method
}

export function ContractReturnSettlementSection({
  settlement,
}: {
  settlement: ContractReturnSettlement
}) {
  const b = settlement.breakdown ?? null
  const totalPaid = Number(settlement.total_paid ?? 0)
  const deviceDebt = Number(settlement.device_debt_amount ?? 0)
  const disb = Number(settlement.disbursement_amount ?? 0)
  const coll = Number(settlement.debt_collection_amount ?? 0)
  const hasDisbursement = disb > 0.009
  const hasCollection = coll > 0.009
  const net = totalPaid - deviceDebt

  return (
    <section
      className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm"
      aria-label="تسوية الاسترجاع"
    >
      <div className="flex flex-wrap items-center justify-between gap-sm border-b border-outline-variant/60 bg-surface-container-low/60 px-md py-sm">
        <div>
          <h2 className="text-base font-bold text-on-surface">تسوية الاسترجاع</h2>
          <p className="text-[13px] text-on-surface-variant">
            سجل حالة <span dir="ltr" className="tabular-nums font-medium">#{settlement.contract_case_id}</span> · للقراءة فقط
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-md text-[13px] text-on-surface-variant">
          <span>
            تاريخ التسوية:{' '}
            <strong className="tabular-nums text-on-surface">
              {settlement.executed_at ? formatDatetime12hDisplay(settlement.executed_at) : 'غير مسجّل'}
            </strong>
          </span>
          <span>
            المنفّذ:{' '}
            <strong className="text-on-surface">
              {settlement.executed_by?.name ?? 'غير مسجّل'}
            </strong>
          </span>
        </div>
      </div>

      {/* Readable equation strip */}
      <div className="flex flex-wrap items-center gap-xs border-b border-outline-variant/50 bg-surface-container-lowest px-md py-2.5 text-sm">
        <span className="font-semibold tabular-nums text-on-surface">المدفوع {fmtMoney(settlement.total_paid)}</span>
        <span className="text-on-surface-variant">−</span>
        <span className="font-semibold tabular-nums text-on-surface">المديونية {fmtMoney(settlement.device_debt_amount)}</span>
        <span className="text-on-surface-variant">=</span>
        <span
          className={`font-bold tabular-nums ${
            net > 0.009 ? 'text-emerald-800' : net < -0.009 ? 'text-red-800' : 'text-on-surface-variant'
          }`}
        >
          {net > 0.009
            ? `صرف للعميل ${fmtMoney(disb)}`
            : net < -0.009
              ? `تحصيل من العميل ${fmtMoney(coll)}`
              : 'متوازن (0 ج.م)'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] text-sm">
          <thead className="border-b border-outline-variant/60 bg-surface-container-low text-xs font-bold text-on-surface">
            <tr>
              <th className="px-md py-2 text-start">البند</th>
              <th className="px-md py-2 text-start">المبلغ</th>
              <th className="px-md py-2 text-start">الاتجاه / الملاحظة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant/40 text-[13px]">
            <tr>
              <td className="px-md py-2 font-medium text-on-surface">المدفوع المحسوب</td>
              <td className="px-md py-2 font-semibold tabular-nums text-on-surface">{fmtMoney(settlement.total_paid)}</td>
              <td className="px-md py-2 text-on-surface-variant">دائن للعميل</td>
            </tr>
            <tr>
              <td className="px-md py-2 text-on-surface">رسوم الفك</td>
              <td className="px-md py-2 tabular-nums text-on-surface">{b ? fmtMoney(b.uninstall_fee) : 'غير مسجّل'}</td>
              <td className="px-md py-2 text-on-surface-variant">{b ? 'تُخصم ضمن مديونية الجهاز' : 'غير مسجّل للحالة القديمة'}</td>
            </tr>
            <tr>
              <td className="px-md py-2 text-on-surface">رسوم السوفت وير</td>
              <td className="px-md py-2 tabular-nums text-on-surface">{b ? fmtMoney(b.software_fee) : 'غير مسجّل'}</td>
              <td className="px-md py-2 text-on-surface-variant">{b ? 'تُخصم ضمن مديونية الجهاز' : 'غير مسجّل للحالة القديمة'}</td>
            </tr>
            <tr>
              <td className="px-md py-2 text-on-surface">25% من كاش اشتراك سنوي</td>
              <td className="px-md py-2 tabular-nums text-on-surface">{b ? fmtMoney(b.cash_annual_portion) : 'غير مسجّل'}</td>
              <td className="px-md py-2 text-on-surface-variant">
                {b
                  ? `القاعدة: ${basisLabel(b.cash_annual_basis_label)}${b.cash_annual_base_amount != null ? ` (${fmtMoney(b.cash_annual_base_amount)})` : ''}`
                  : 'غير مسجّل للحالة القديمة'}
              </td>
            </tr>
            <tr>
              <td className="px-md py-2 text-on-surface">الفوائد</td>
              <td className="px-md py-2 tabular-nums text-on-surface">{b ? fmtMoney(b.interest_total) : 'غير مسجّل'}</td>
              <td className="px-md py-2 text-on-surface-variant">
                {b
                  ? `${Number(b.months ?? 0)} شهر × ${fmtMoney(b.monthly_interest_amount)}${b.installation_executed_at ? ` · تركيب ${b.installation_executed_at}` : ' · لم يُنفذ تركيب'}`
                  : 'غير مسجّل للحالة القديمة'}
              </td>
            </tr>
            <tr className="bg-surface-container-low/40">
              <td className="px-md py-2 font-semibold text-on-surface">إجمالي مديونية الجهاز</td>
              <td className="px-md py-2 font-bold tabular-nums text-on-surface">{fmtMoney(settlement.device_debt_amount)}</td>
              <td className="px-md py-2 text-on-surface-variant">
                {b?.calculated_device_debt != null && Number(b.calculated_device_debt) !== deviceDebt
                  ? `المحسوبة قبل التعديل: ${fmtMoney(b.calculated_device_debt)}`
                  : 'مدين على العميل'}
              </td>
            </tr>
            <tr>
              <td className="px-md py-2 font-medium text-on-surface">استرداد الاسترجاع للعميل</td>
              <td className={`px-md py-2 font-bold tabular-nums ${hasDisbursement ? 'text-emerald-800' : 'text-on-surface-variant'}`}>
                {hasDisbursement ? fmtMoney(disb) : '0 ج.م'}
              </td>
              <td className="px-md py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      hasDisbursement
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                        : 'bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    {hasDisbursement
                      ? [
                          disbursementStatusLabel(settlement.disbursement_status),
                          settlement.disbursement_payment_method
                            ? paymentMethodLabel(settlement.disbursement_payment_method)
                            : null,
                          settlement.disbursement_transaction_number ?? null,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : 'لا يوجد استرداد'}
                  </span>
                  {hasDisbursement && settlement.disbursement_transaction_id ? (
                    <button
                      type="button"
                      onClick={() =>
                        openPaymentReceiptPrint(settlement.disbursement_transaction_id!, {
                          reprint: true,
                        })
                      }
                      className="rounded border border-primary/40 bg-primary/5 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/10"
                    >
                      إعادة طباعة مستند الاسترداد
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
            <tr>
              <td className="px-md py-2 font-medium text-on-surface">التحصيل من العميل</td>
              <td className={`px-md py-2 font-bold tabular-nums ${hasCollection ? 'text-red-800' : 'text-on-surface-variant'}`}>
                {hasCollection ? fmtMoney(coll) : '0 ج.م'}
              </td>
              <td className="px-md py-2">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    hasCollection
                      ? 'bg-red-50 text-red-800 border border-red-300'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {hasCollection
                    ? [
                        collectionStatusLabel(settlement.collection_status),
                        settlement.debt_settlement_term === 'installment'
                          ? 'تقسيط'
                          : settlement.debt_settlement_term === 'cash'
                            ? 'كاش'
                            : null,
                        settlement.debt_payment_method ? paymentMethodLabel(settlement.debt_payment_method) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : 'لا يوجد تحصيل'}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {settlement.sub_reason || settlement.reason || settlement.notes ? (
        <div className="space-y-1 border-t border-outline-variant/60 bg-surface-container-low/30 px-md py-sm text-[13px] text-on-surface-variant">
          {settlement.sub_reason ? (
            <p>السبب الفرعي: <strong className="text-on-surface">{settlement.sub_reason}</strong></p>
          ) : null}
          {settlement.reason ? <p>الوصف: {settlement.reason}</p> : null}
          {settlement.notes ? (
            <p className="whitespace-pre-line">{localizeAuditNoteLine(settlement.notes)}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
