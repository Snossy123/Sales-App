import type { ContractReturnSettlement } from '../../api/types'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'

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
  if (!status) return 'لا يوجد صرف'
  if (status === 'active' || status === 'recorded') return 'تم تسجيل أمر الصرف'
  if (status === 'void' || status === 'voided' || status === 'refunded') return 'ملغي / معكوس'
  return status
}

function collectionStatusLabel(status?: string | null): string {
  if (!status) return 'لا يوجد تحصيل'
  if (status === 'collected') return 'تم التحصيل بالكامل'
  if (status === 'partial') return 'تحصيل جزئي'
  if (status === 'scheduled') return 'مجدول للتحصيل'
  if (status === 'partial_scheduled') return 'مدفوع مقدم ومجدول المتبقي'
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
  const hasDisbursement = Number(settlement.disbursement_amount ?? 0) > 0.009
  const hasCollection = Number(settlement.debt_collection_amount ?? 0) > 0.009

  return (
    <section
      className="rounded-xl border border-error/30 bg-surface-container-lowest p-md shadow-sm"
      aria-label="تسوية الاسترجاع"
    >
      <div className="mb-sm flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 pb-sm">
        <div>
          <h2 className="text-base font-bold text-on-surface">تسوية الاسترجاع</h2>
          <p className="text-xs text-on-surface-variant">
            بيانات محفوظة من سجل الحالة #{settlement.contract_case_id} (للقراءة فقط)
          </p>
        </div>
        <div className="text-xs text-on-surface-variant">
          <div>
            التاريخ:{' '}
            <strong className="text-on-surface">
              {settlement.executed_at ? formatDatetime12hDisplay(settlement.executed_at) : 'غير مسجّل'}
            </strong>
          </div>
          <div>
            المنفّذ:{' '}
            <strong className="text-on-surface">
              {settlement.executed_by?.name ?? 'غير مسجّل'}
            </strong>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-sm text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
          <dt className="text-xs text-on-surface-variant">المدفوع المحسوب</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-on-surface">
            {fmtMoney(settlement.total_paid)}
          </dd>
        </div>

        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
          <dt className="text-xs text-on-surface-variant">رسوم الفك</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-on-surface">
            {b ? fmtMoney(b.uninstall_fee) : 'غير مسجّل للحالة القديمة'}
          </dd>
        </div>

        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
          <dt className="text-xs text-on-surface-variant">رسوم السوفت</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-on-surface">
            {b ? fmtMoney(b.software_fee) : 'غير مسجّل للحالة القديمة'}
          </dd>
        </div>

        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
          <dt className="text-xs text-on-surface-variant">25% من كاش اشتراك سنوي</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-on-surface">
            {b ? fmtMoney(b.cash_annual_portion) : 'غير مسجّل للحالة القديمة'}
          </dd>
          {b && (b.cash_annual_basis_label || b.cash_annual_base_amount != null) ? (
            <p className="mt-0.5 text-[11px] text-on-surface-variant">
              القاعدة: {basisLabel(b.cash_annual_basis_label)}
              {b.cash_annual_base_amount != null ? ` (${fmtMoney(b.cash_annual_base_amount)})` : ''}
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
          <dt className="text-xs text-on-surface-variant">الفوائد</dt>
          <dd className="mt-0.5 font-medium tabular-nums text-on-surface">
            {b ? fmtMoney(b.interest_total) : 'غير مسجّل للحالة القديمة'}
          </dd>
          {b && (b.months != null || b.monthly_interest_amount != null) ? (
            <p className="mt-0.5 text-[11px] text-on-surface-variant">
              {Number(b.months ?? 0)} شهر × {fmtMoney(b.monthly_interest_amount)}
              {b.installation_executed_at ? ` · تركيب: ${b.installation_executed_at}` : ' · لم يُنفذ تركيب'}
            </p>
          ) : null}
        </div>

        <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
          <dt className="text-xs text-on-surface-variant">مديونية الجهاز النهائية</dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-on-surface">
            {fmtMoney(settlement.device_debt_amount)}
          </dd>
          {b && b.calculated_device_debt != null ? (
            <p className="mt-0.5 text-[11px] text-on-surface-variant">
              المحسوبة قبل التعديل: {fmtMoney(b.calculated_device_debt)}
            </p>
          ) : null}
        </div>
      </dl>

      <div className="mt-sm grid grid-cols-1 gap-sm text-sm sm:grid-cols-2">
        <div className="rounded-lg border border-secondary/30 bg-secondary/5 p-sm">
          <p className="text-xs text-on-surface-variant">مبلغ وحالة الصرف للعميل</p>
          <p className="mt-0.5 font-bold tabular-nums text-secondary">
            {hasDisbursement ? fmtMoney(settlement.disbursement_amount) : '0 ج.م'}
          </p>
          <p className="text-xs text-on-surface-variant">
            {hasDisbursement ? disbursementStatusLabel(settlement.disbursement_status) : 'لا يوجد صرف'}
          </p>
        </div>

        <div className="rounded-lg border border-error/30 bg-error/5 p-sm">
          <p className="text-xs text-on-surface-variant">مبلغ وحالة التحصيل من العميل</p>
          <p className="mt-0.5 font-bold tabular-nums text-error">
            {hasCollection ? fmtMoney(settlement.debt_collection_amount) : '0 ج.م'}
          </p>
          <p className="text-xs text-on-surface-variant">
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
          </p>
        </div>
      </div>

      {settlement.sub_reason || settlement.reason || settlement.notes ? (
        <div className="mt-sm space-y-1 rounded-lg border border-outline-variant/60 bg-surface-container-low/30 p-sm text-xs text-on-surface-variant">
          {settlement.sub_reason ? <p>السبب الفرعي: <strong className="text-on-surface">{settlement.sub_reason}</strong></p> : null}
          {settlement.reason ? <p>السبب: {settlement.reason}</p> : null}
          {settlement.notes ? <p className="whitespace-pre-line">ملاحظات: {settlement.notes}</p> : null}
        </div>
      ) : null}
    </section>
  )
}
