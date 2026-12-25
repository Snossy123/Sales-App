import { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { CollectionPaymentAccount, PaginatedResponse, ProductUnit } from '../../api/types'
import { Modal } from '../Modal'
import { NumericInput } from '../ui/NumericInput'
import { AppDatePicker } from '../AppDatePicker'
import { CashInstallmentScheduleEditor } from '../pos/CashInstallmentScheduleEditor'
import { CashScheduleSelector } from '../pos/CashScheduleSelector'
import { PosMoneyInput } from '../pos/PosMoneyInput'
import {
  posInputClass,
  posLabelClass,
  posModeToggle,
  posModeToggleGroupClass,
  posStaticFieldClass,
} from '../pos/posFormStyles'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { cashRemainder, isCustomCashSchedule, type CashSchedule, type CashScheduleItem } from '../../lib/cashSchedule'
import { nextInstallmentInterval } from '../../lib/installmentSchedule'
import {
  applyReturnCashSchedule,
  buildReturnDebtSettlementPayload,
  defaultReturnDebtSettlement,
  returnDebtPaidNow,
  returnDebtRemainder,
  todayDateOnly,
  validateReturnDebtSettlement,
  type ReturnDebtSettlementDraft,
  type ReturnIntervalType,
  type ReturnSettlementTerm,
} from '../../lib/returnDebtSettlement'
import { validateNewSerial } from '../../lib/serialValidation'

export interface PreliminaryCaseTarget {
  id: number
  case_type: string
  status: string
  execution_stage?: string | null
  reason?: string | null
  sub_reason?: string | null
  sales_invoice_line_id?: number | null
  sales_invoice_line?: {
    id: number
    serial_number?: string | null
    sim_number?: string | null
    username?: string | null
    product_unit?: {
      id: number
      serial_number?: string | null
      sim_number?: string | null
      username?: string | null
      warehouse_id?: number | null
    } | null
  } | null
  sales_invoice?: {
    id: number
    invoice_number?: string
    warehouse_id?: number | null
    customer?: { id: number; name: string } | null
  }
}

interface ReturnPreview {
  total_paid: number
  device_debt_amount: number
  device_debt_cap?: number
  disbursement_amount: number
  breakdown?: {
    uninstall_fee: number
    software_fee: number
    cash_annual_portion: number
    cash_annual_base_amount?: number | null
    cash_annual_basis_label?: string | null
    monthly_interest_amount: number
    months: number
    interest_total: number
    installation_executed_at?: string | null
  }
}

const CANCEL_REASONS = [
  'تراجع العميل بعد التفاوض',
  'تم حل المشكلة بدون استرجاع/استبدال',
  'تبيّن أن المشكلة بالشريحة/الشبكة',
  'خطأ في فتح الطلب',
  'أخرى',
]

function basisLabelAr(label?: string | null): string {
  if (label === 'cash_annual_price') return 'سعر الكاش السنوي'
  if (label === 'cash_price') return 'سعر الكاش'
  if (label === 'sell_price') return 'سعر البيع'
  return 'غير محدد'
}

export function CancelPreliminaryModal({
  target,
  onClose,
  onSuccess,
}: {
  target: PreliminaryCaseTarget | null
  onClose: () => void
  onSuccess: () => Promise<void> | void
}) {
  const [cancelReason, setCancelReason] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (target) {
      setCancelReason('')
      setNotes('')
      setError(null)
    }
  }, [target])

  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) return
      await api.post(`/contract-cases/${target.id}/cancel-preliminary`, {
        cancel_reason: cancelReason,
        notes: notes.trim() || null,
      })
    },
    onSuccess: async () => {
      await onSuccess()
      onClose()
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  if (!target) return null
  const isReturn = target.case_type === 'return'

  return (
    <Modal
      open
      onClose={onClose}
      title={isReturn ? 'إلغاء الاسترجاع المبدئي' : 'إلغاء الاستبدال المبدئي'}
    >
      <form
        className="space-y-sm"
        onSubmit={(e) => {
          e.preventDefault()
          if (!cancelReason.trim()) {
            setError('يرجى اختيار سبب الإلغاء.')
            return
          }
          setError(null)
          mutation.mutate()
        }}
      >
        <p className="text-sm text-on-surface-variant">
          سيتم إغلاق الإجراء المبدئي بحالة ملغي بدون أي أثر على العقد أو الأقساط أو المخزون أو الحسابات.
        </p>
        <div>
          <label className="mb-xs block text-sm text-on-surface-variant">سبب الإلغاء *</label>
          <select
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            required
            className="w-full rounded-lg border border-outline-variant bg-surface px-sm py-2 text-sm"
          >
            <option value="">اختر سبب الإلغاء…</option>
            {CANCEL_REASONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-xs block text-sm text-on-surface-variant">ملاحظات</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="تفاصيل إضافية (اختياري)..."
            className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
          />
        </div>
        {error ? <p role="alert" className="text-xs text-error">{error}</p> : null}
        <div className="flex items-center gap-sm">
          <button
            type="submit"
            disabled={mutation.isPending || !cancelReason}
            className="rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error disabled:opacity-50"
          >
            {mutation.isPending ? 'جاري الإلغاء…' : 'تأكيد الإلغاء'}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg border px-md py-sm text-sm">
            رجوع
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function FinalizeReturnPreliminaryModal({
  target,
  onClose,
  onSuccess,
}: {
  target: PreliminaryCaseTarget | null
  onClose: () => void
  onSuccess: () => Promise<void> | void
}) {
  const maxInstallmentCount = useOrgSettingsStore((s) => s.sales?.max_installment_months ?? 24)
  const settlementDate = todayDateOnly()
  const [deviceDebt, setDeviceDebt] = useState('')
  const [notes, setNotes] = useState('')
  const [settlementTerm, setSettlementTerm] = useState<ReturnSettlementTerm>('cash')
  const [debtPaymentMethod, setDebtPaymentMethod] = useState<'cash' | 'wallet' | 'instapay' | 'bank_transfer'>('cash')
  const [debtAccountId, setDebtAccountId] = useState<number | ''>('')
  const [senderTransferNumber, setSenderTransferNumber] = useState('')
  const [cashSchedule, setCashSchedule] = useState<CashSchedule>('immediate')
  const [cashScheduleItems, setCashScheduleItems] = useState<CashScheduleItem[]>([])
  const [downPayment, setDownPayment] = useState('')
  const [installmentAmount, setInstallmentAmount] = useState('')
  const [intervalType, setIntervalType] = useState<ReturnIntervalType>('monthly')
  const [firstDueDate, setFirstDueDate] = useState('')

  useEffect(() => {
    if (target) {
      setDeviceDebt('')
      setNotes('')
      setSettlementTerm('cash')
      setDebtPaymentMethod('cash')
      setDebtAccountId('')
      setSenderTransferNumber('')
      setCashSchedule('immediate')
      setCashScheduleItems([])
      setDownPayment('')
      setInstallmentAmount('')
      setIntervalType('monthly')
      setFirstDueDate(nextInstallmentInterval(settlementDate, 'monthly'))
    }
  }, [target, settlementDate])

  const invoiceId = target?.sales_invoice?.id
  const previewQuery = useQuery({
    queryKey: ['contract-return-preview', 'finalize-prelim', invoiceId, target?.id, deviceDebt],
    queryFn: async () => {
      const params: Record<string, string | number> = {}
      if (target?.sales_invoice_line_id) params.sales_invoice_line_id = target.sales_invoice_line_id
      if (deviceDebt !== '') params.device_debt_amount = Number(deviceDebt)
      const { data } = await api.get<ReturnPreview>(
        `/sales-invoices/${invoiceId}/contract-return-preview`,
        { params },
      )
      return data
    },
    enabled: Boolean(target && invoiceId),
  })

  useEffect(() => {
    if (previewQuery.data && deviceDebt === '') {
      setDeviceDebt(String(previewQuery.data.device_debt_amount))
    }
  }, [previewQuery.data, deviceDebt])

  const paid = Number(previewQuery.data?.total_paid ?? 0)
  const debt = deviceDebt !== '' ? Number(deviceDebt) : Number(previewQuery.data?.device_debt_amount ?? 0)
  const returnCollectionAmount = Math.max(0, debt - paid)
  const disbursementAmount = Math.max(0, paid - debt)

  useEffect(() => {
    if (returnCollectionAmount <= 0.009) return
    if (settlementTerm === 'cash' && cashSchedule === 'immediate') {
      setDownPayment(String(returnCollectionAmount))
    }
    if (settlementTerm === 'installment' && installmentAmount === '') {
      setInstallmentAmount(String(Math.ceil((returnCollectionAmount * 100) / 6) / 100))
    }
  }, [returnCollectionAmount, settlementTerm, cashSchedule, installmentAmount])

  const accountsQuery = useQuery({
    queryKey: ['collection-accounts', 'active', 'finalize-return'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CollectionPaymentAccount[] }>('/collection-accounts/active')
      return data.data ?? []
    },
    enabled: Boolean(target && returnCollectionAmount > 0.009 && debtPaymentMethod !== 'cash'),
  })

  const draft: ReturnDebtSettlementDraft = {
    settlementTerm,
    cashSchedule,
    cashScheduleItems,
    downPayment: Number(downPayment) || 0,
    installmentAmount: Number(installmentAmount) || 0,
    intervalType,
    firstDueDate: firstDueDate || nextInstallmentInterval(settlementDate, intervalType),
  }

  const paidNow = returnDebtPaidNow(returnCollectionAmount, draft)
  const check = validateReturnDebtSettlement(returnCollectionAmount, draft, maxInstallmentCount)
  const settlementReady =
    returnCollectionAmount <= 0.009 ||
    (check.valid &&
      (paidNow <= 0.009 ||
        debtPaymentMethod === 'cash' ||
        (Boolean(debtAccountId) && senderTransferNumber.trim() !== '')))

  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) return
      const payload: Record<string, unknown> = {
        device_debt_amount: deviceDebt !== '' ? Number(deviceDebt) : undefined,
        notes: notes.trim() || undefined,
      }
      if (returnCollectionAmount > 0.009) {
        Object.assign(payload, buildReturnDebtSettlementPayload(draft, returnCollectionAmount))
        payload.payment_method = debtPaymentMethod
        if (paidNow > 0.009 && debtPaymentMethod !== 'cash') {
          payload.collection_payment_account_id = debtAccountId || undefined
          payload.sender_transfer_number = senderTransferNumber.trim() || undefined
        }
      }
      await api.post(`/contract-cases/${target.id}/finalize-preliminary`, payload)
    },
    onSuccess: async () => {
      await onSuccess()
      onClose()
    },
  })

  if (!target) return null

  return (
    <Modal open onClose={onClose} title="تنفيذ الاسترجاع النهائي" size="lg">
      <div className="space-y-md">
        <p className="text-sm text-on-surface-variant">
          تمت إعادة حساب التسوية بتاريخ التنفيذ الفعلي ({settlementDate}). عند التأكيد سيتم إرجاع الجهاز للمخزون وإغلاق العقد وتعليق/إلغاء الأقساط وتنفيذ الصرف/التحصيل.
        </p>

        {previewQuery.isLoading ? (
          <p className="text-sm text-on-surface-variant">جاري حساب التسوية…</p>
        ) : previewQuery.isError ? (
          <p role="alert" className="text-sm text-error">{getErrorMessage(previewQuery.error)}</p>
        ) : previewQuery.data ? (
          <dl className="space-y-2 rounded-lg border border-outline-variant bg-surface-container-low p-sm text-sm">
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">إجمالي المدفوع</dt>
              <dd className="tabular-nums font-medium">{paid.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م</dd>
            </div>
            {previewQuery.data.breakdown && (
              <div className="space-y-1 rounded border border-outline-variant/60 bg-surface-container-lowest px-sm py-sm text-xs text-on-surface-variant">
                <p className="font-medium text-on-surface">تفصيل المديونية المحسوبة</p>
                <p>رسوم فك: {Number(previewQuery.data.breakdown.uninstall_fee).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م</p>
                <p>رسوم سوفت: {Number(previewQuery.data.breakdown.software_fee).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م</p>
                <p>
                  25% من كاش اشتراك سنوي: {Number(previewQuery.data.breakdown.cash_annual_portion).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  {previewQuery.data.breakdown.cash_annual_basis_label
                    ? ` (القاعدة: ${basisLabelAr(previewQuery.data.breakdown.cash_annual_basis_label)}${previewQuery.data.breakdown.cash_annual_base_amount != null ? ` — ${Number(previewQuery.data.breakdown.cash_annual_base_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م` : ''})`
                    : ''}
                </p>
                <p>
                  فائدة ({Number(previewQuery.data.breakdown.months)} شهر × {Number(previewQuery.data.breakdown.monthly_interest_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })}): {Number(previewQuery.data.breakdown.interest_total).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                </p>
                {previewQuery.data.breakdown.installation_executed_at ? (
                  <p>تاريخ تنفيذ التركيب: {previewQuery.data.breakdown.installation_executed_at}</p>
                ) : (
                  <p>لم يُسجَّل تنفيذ تركيب بعد — الفائدة = 0</p>
                )}
              </div>
            )}
            <div>
              <label className="mb-xs block text-on-surface-variant">مديونية الجهاز (ج.م)</label>
              <NumericInput
                type="number"
                min={0}
                value={deviceDebt}
                onChange={(e) => setDeviceDebt(e.target.value)}
                className="w-full rounded border border-outline-variant px-sm py-2 tabular-nums"
              />
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">أمر الصرف للعميل</dt>
              <dd className="tabular-nums font-bold text-secondary">
                {disbursementAmount.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
              </dd>
            </div>
            {returnCollectionAmount > 0.009 ? (
              <div className="space-y-sm border-t border-outline-variant pt-sm">
                <div className="flex justify-between">
                  <dt className="font-medium text-on-surface">المطلوب تحصيله من العميل</dt>
                  <dd className="tabular-nums font-bold text-error">
                    {returnCollectionAmount.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  </dd>
                </div>
                <div className={`${posModeToggleGroupClass} w-full sm:w-[11rem] text-xs`}>
                  {(['cash', 'installment'] as const).map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        const defaults = defaultReturnDebtSettlement(settlementDate, returnCollectionAmount)
                        setSettlementTerm(term)
                        if (term === 'cash') {
                          setCashSchedule('immediate')
                          setCashScheduleItems([])
                          setDownPayment(String(returnCollectionAmount))
                        } else {
                          setDownPayment('0')
                          setInstallmentAmount(String(Math.ceil((returnCollectionAmount * 100) / 6) / 100))
                          setIntervalType('monthly')
                          setFirstDueDate(defaults.firstDueDate)
                        }
                      }}
                      className={posModeToggle(settlementTerm === term)}
                    >
                      {term === 'cash' ? 'كاش' : 'تقسيط'}
                    </button>
                  ))}
                </div>
                {settlementTerm === 'installment' ? (
                  <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                    <div>
                      <label className={posLabelClass}>المقدم</label>
                      <PosMoneyInput min={0} step="0.01" value={downPayment} onChange={(e) => setDownPayment(e.target.value)} />
                    </div>
                    <div>
                      <label className={posLabelClass}>قيمة القسط</label>
                      <PosMoneyInput min={0} step="0.01" value={installmentAmount} onChange={(e) => setInstallmentAmount(e.target.value)} />
                    </div>
                    <div>
                      <label className={posLabelClass}>عدد الأقساط</label>
                      <div className={`${posStaticFieldClass} bg-surface-container-low font-medium tabular-nums`}>
                        {check.installmentCount > 0 ? check.installmentCount : '—'}
                      </div>
                    </div>
                    <div>
                      <label className={posLabelClass}>أول استحقاق</label>
                      <AppDatePicker value={firstDueDate} onChange={setFirstDueDate} className={posInputClass} />
                    </div>
                    <p className="text-xs text-on-surface-variant sm:col-span-2">
                      المتبقي بعد المقدم: {returnDebtRemainder(returnCollectionAmount, draft).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                    </p>
                  </div>
                ) : (
                  <div className="space-y-sm">
                    <CashScheduleSelector
                      schedule={cashSchedule}
                      contractDate={settlementDate}
                      lineTotal={returnCollectionAmount}
                      downPayment={Number(downPayment) || 0}
                      onChange={(nextSchedule) => {
                        const next = applyReturnCashSchedule(draft, nextSchedule, returnCollectionAmount, settlementDate)
                        setCashSchedule(next.cashSchedule)
                        setDownPayment(String(next.downPayment || ''))
                        setCashScheduleItems(next.cashScheduleItems)
                      }}
                    />
                    {isCustomCashSchedule(cashSchedule) ? (
                      <CashInstallmentScheduleEditor
                        items={cashScheduleItems}
                        remainder={cashRemainder(returnCollectionAmount, Number(downPayment) || 0)}
                        maxCount={maxInstallmentCount}
                        contractDate={settlementDate}
                        onChange={setCashScheduleItems}
                      />
                    ) : null}
                  </div>
                )}
                {check.errors.map((m) => (
                  <p key={m} className="text-xs text-error">{m}</p>
                ))}
                <select
                  value={debtPaymentMethod}
                  onChange={(e) => setDebtPaymentMethod(e.target.value as 'cash' | 'wallet' | 'instapay' | 'bank_transfer')}
                  className="w-full rounded border border-outline-variant px-sm py-2"
                >
                  <option value="cash">نقدي</option>
                  <option value="wallet">محفظة</option>
                  <option value="instapay">انستا</option>
                  <option value="bank_transfer">تحويل بنكي</option>
                </select>
                {paidNow > 0.009 && debtPaymentMethod !== 'cash' ? (
                  <>
                    <select
                      value={debtAccountId}
                      onChange={(e) => setDebtAccountId(e.target.value ? Number(e.target.value) : '')}
                      className="w-full rounded border border-outline-variant px-sm py-2"
                    >
                      <option value="">اختر حساب التحصيل</option>
                      {(accountsQuery.data ?? []).filter((a) => a.payment_method === debtPaymentMethod).map((a) => (
                        <option key={a.id} value={a.id}>{a.beneficiary_name}{a.phone ? ` — ${a.phone}` : ''}</option>
                      ))}
                    </select>
                    <input
                      value={senderTransferNumber}
                      onChange={(e) => setSenderTransferNumber(e.target.value)}
                      placeholder="رقم التحويل من العميل"
                      className="w-full rounded border border-outline-variant px-sm py-2"
                    />
                  </>
                ) : null}
              </div>
            ) : null}
          </dl>
        ) : null}

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="ملاحظات تنفيذ الاسترجاع النهائي (اختياري)..."
          className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
        />

        {mutation.isError ? <p role="alert" className="text-sm text-error">{getErrorMessage(mutation.error)}</p> : null}

        <div className="flex items-center gap-sm">
          <button
            type="button"
            disabled={mutation.isPending || !previewQuery.isSuccess || !settlementReady}
            onClick={() => mutation.mutate()}
            className="rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error disabled:opacity-50"
          >
            {mutation.isPending ? 'جاري التنفيذ…' : 'تأكيد الاسترجاع النهائي'}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg border px-md py-sm text-sm">
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function FinalizeExchangePreliminaryModal({
  target,
  onClose,
  onSuccess,
}: {
  target: PreliminaryCaseTarget | null
  onClose: () => void
  onSuccess: () => Promise<void> | void
}) {
  const [newSerial, setNewSerial] = useState('')
  const [physicalSerial, setPhysicalSerial] = useState('')
  const [disposition, setDisposition] = useState<'good' | 'faulty'>('faulty')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (target) {
      setNewSerial('')
      setPhysicalSerial('')
      setDisposition('faulty')
      setNotes('')
    }
  }, [target])

  const warehouseId = target?.sales_invoice?.warehouse_id ?? target?.sales_invoice_line?.product_unit?.warehouse_id
  const stockCountQuery = useQuery({
    queryKey: ['product-units', 'exchange-stock-prelim', warehouseId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ProductUnit>>('/product-units', {
        params: {
          per_page: 1,
          'filter[warehouse_id]': warehouseId,
          'filter[sellable_for_sale]': 1,
        },
      })
      return data.total ?? 0
    },
    enabled: Boolean(target && warehouseId),
  })

  const newSerialError = newSerial.trim() ? validateNewSerial(newSerial, { required: true }) : null
  const physicalSerialError = physicalSerial.trim() ? validateNewSerial(physicalSerial, { required: false }) : null
  const serialsValid = !validateNewSerial(newSerial, { required: true }) && !physicalSerialError

  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) return
      const err = validateNewSerial(newSerial, { required: true })
      if (err) throw new Error(err)
      const physErr = validateNewSerial(physicalSerial, { required: false })
      if (physErr) throw new Error(physErr)
      await api.post(`/contract-cases/${target.id}/finalize-preliminary`, {
        serial_number: newSerial.trim(),
        physical_serial: physicalSerial.trim() || undefined,
        disposition,
        notes: notes.trim() || undefined,
      })
    },
    onSuccess: async () => {
      await onSuccess()
      onClose()
    },
  })

  if (!target) return null
  const oldSerial =
    target.sales_invoice_line?.serial_number ||
    target.sales_invoice_line?.product_unit?.serial_number ||
    '—'

  return (
    <Modal open onClose={onClose} title="تنفيذ الاستبدال النهائي" size="lg">
      <div className="space-y-md">
        <p className="text-sm text-on-surface-variant">
          الجهاز الحالي: <strong dir="ltr">{oldSerial}</strong> — سيتم نقل اليوزر ورقم الشريحة للجهاز الجديد وخصم البديل من المخزون.
        </p>

        <div className="grid gap-sm sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-xs rounded-lg border border-outline-variant p-sm text-sm">
            <input type="radio" name="prelim_disposition" checked={disposition === 'good'} onChange={() => setDisposition('good')} />
            الجهاز سليم (يعود للمخزون)
          </label>
          <label className="flex cursor-pointer items-center gap-xs rounded-lg border border-outline-variant p-sm text-sm">
            <input type="radio" name="prelim_disposition" checked={disposition === 'faulty'} onChange={() => setDisposition('faulty')} />
            الجهاز به عطل (عهدة صيانة)
          </label>
        </div>

        <p className="text-xs text-on-surface-variant">
          {stockCountQuery.isLoading
            ? 'جاري التحقق من مخزون الفرع…'
            : warehouseId
              ? `الأجهزة المتاحة في المخزن: ${Number(stockCountQuery.data ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })}`
              : 'سيتم اختيار مخزن الفرع تلقائيًا عند التنفيذ.'}
        </p>

        <div className="grid gap-sm sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-xs block text-on-surface-variant">السيريال الجديد *</span>
            <input
              required
              dir="ltr"
              inputMode="numeric"
              value={newSerial}
              onChange={(e) => setNewSerial(e.target.value)}
              className={`w-full rounded-lg border px-sm py-2 text-sm ${newSerialError ? 'border-error' : 'border-outline-variant'}`}
            />
            {newSerialError ? <p role="alert" className="mt-1 text-xs text-error">{newSerialError}</p> : null}
          </label>
          <label className="block text-sm">
            <span className="mb-xs block text-on-surface-variant">السيريال الفعلي (اختياري)</span>
            <input
              dir="ltr"
              inputMode="numeric"
              value={physicalSerial}
              onChange={(e) => setPhysicalSerial(e.target.value)}
              className={`w-full rounded-lg border px-sm py-2 text-sm ${physicalSerialError ? 'border-error' : 'border-outline-variant'}`}
            />
            {physicalSerialError ? <p role="alert" className="mt-1 text-xs text-error">{physicalSerialError}</p> : null}
          </label>
        </div>

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="ملاحظات تنفيذ الاستبدال (اختياري)..."
          className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
        />

        {mutation.isError ? <p role="alert" className="text-sm text-error">{getErrorMessage(mutation.error)}</p> : null}

        <div className="flex items-center gap-sm">
          <button
            type="button"
            disabled={mutation.isPending || !serialsValid || stockCountQuery.data === 0}
            onClick={() => mutation.mutate()}
            className="rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary disabled:opacity-50"
          >
            {mutation.isPending ? 'جاري التنفيذ…' : 'تأكيد الاستبدال النهائي'}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg border px-md py-sm text-sm">
            إلغاء
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function ConvertToSupportPreliminaryModal({
  target,
  onClose,
  onSuccess,
}: {
  target: PreliminaryCaseTarget | null
  onClose: () => void
  onSuccess: () => Promise<void> | void
}) {
  const [oldSim, setOldSim] = useState('')
  const [newSim, setNewSim] = useState('')
  const [networkTestResult, setNetworkTestResult] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (target) {
      setOldSim(target.sales_invoice_line?.sim_number || target.sales_invoice_line?.product_unit?.sim_number || '')
      setNewSim('')
      setNetworkTestResult('')
      setNotes('')
    }
  }, [target])

  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) return
      await api.post(`/contract-cases/${target.id}/convert-to-support`, {
        old_sim: oldSim.trim() || null,
        new_sim: newSim.trim(),
        network_test_result: networkTestResult.trim() || null,
        notes: notes.trim() || null,
      })
    },
    onSuccess: async () => {
      await onSuccess()
      onClose()
    },
  })

  if (!target) return null
  const originalSerial =
    target.sales_invoice_line?.serial_number ||
    target.sales_invoice_line?.product_unit?.serial_number ||
    '—'

  return (
    <Modal open onClose={onClose} title="تحويل لدعم فني / تغيير شريحة">
      <form
        className="space-y-sm"
        onSubmit={(e) => {
          e.preventDefault()
          if (!newSim.trim()) return
          mutation.mutate()
        }}
      >
        <p className="text-sm text-on-surface-variant">
          سيتم قفل الاستبدال المبدئي بحالة ملغي وفتح مهمة دعم فني على السيريال الأصلي:{' '}
          <strong dir="ltr">{originalSerial}</strong>
        </p>
        <div className="grid gap-sm sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-xs block text-on-surface-variant">الشريحة القديمة</span>
            <input
              dir="ltr"
              value={oldSim}
              onChange={(e) => setOldSim(e.target.value)}
              className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-xs block text-on-surface-variant">الشريحة الجديدة *</span>
            <input
              required
              dir="ltr"
              value={newSim}
              onChange={(e) => setNewSim(e.target.value)}
              className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-xs block text-on-surface-variant">نتيجة اختبار الشبكة</span>
          <input
            value={networkTestResult}
            onChange={(e) => setNetworkTestResult(e.target.value)}
            placeholder="مثال: شبكة مستقرة / إشارة قوية / تم اختبار الاتصال"
            className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
          />
        </label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="ملاحظات إضافية (اختياري)..."
          className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
        />
        {mutation.isError ? <p role="alert" className="text-sm text-error">{getErrorMessage(mutation.error)}</p> : null}
        <div className="flex items-center gap-sm">
          <button
            type="submit"
            disabled={mutation.isPending || !newSim.trim()}
            className="rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary disabled:opacity-50"
          >
            {mutation.isPending ? 'جاري التحويل…' : 'تحويل لدعم الشريحة'}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg border px-md py-sm text-sm">
            إلغاء
          </button>
        </div>
      </form>
    </Modal>
  )
}
