import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { InstallmentItem } from '../../api/types'
import {
  formatContractMoney,
  getInstallmentNumber,
  installmentDiscountAmount,
  installmentRemainingAmount,
} from '../../lib/customerContracts'
import { Modal } from '../Modal'

interface InstallmentDiscountModalProps {
  invoiceId: number
  item: InstallmentItem | null
  onClose: () => void
  onSuccess: (message: string) => void
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `disc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function InstallmentDiscountForm({
  invoiceId,
  item,
  onClose,
  onSuccess,
}: {
  invoiceId: number
  item: InstallmentItem
  onClose: () => void
  onSuccess: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const [discountType, setDiscountType] = useState<'fixed' | 'percent'>('fixed')
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [idempotencyKey] = useState(() => generateIdempotencyKey())
  const [localError, setLocalError] = useState<string | null>(null)

  const requiredAmount = Number(item.amount ?? 0)
  const paidAmount = Number(item.paid_amount ?? 0)
  const existingDiscount = installmentDiscountAmount(item)
  const remainingBefore = installmentRemainingAmount(item)

  const parsedValue = Number(value)
  const computedDiscount = useMemo(() => {
    if (!value.trim() || Number.isNaN(parsedValue) || parsedValue <= 0) return 0
    if (discountType === 'percent') {
      return Math.round(remainingBefore * (parsedValue / 100) * 100) / 100
    }
    return Math.round(parsedValue * 100) / 100
  }, [discountType, parsedValue, remainingBefore, value])

  const remainingAfter = Math.max(0, Math.round((remainingBefore - computedDiscount) * 100) / 100)
  const isPercentInvalid =
    discountType === 'percent' && value.trim() !== '' && (Number.isNaN(parsedValue) || parsedValue <= 0 || parsedValue > 100)
  const isAmountInvalid =
    value.trim() !== '' && (Number.isNaN(computedDiscount) || computedDiscount <= 0 || computedDiscount > remainingBefore + 0.009)
  const isReasonValid = reason.trim().length >= 3

  const mutation = useMutation({
    mutationFn: async () => {
      const payload =
        discountType === 'percent'
          ? {
              discount_type: 'percent' as const,
              discount_percent: parsedValue,
              reason: reason.trim(),
              idempotency_key: idempotencyKey,
            }
          : {
              discount_type: 'fixed' as const,
              amount: computedDiscount,
              reason: reason.trim(),
              idempotency_key: idempotencyKey,
            }
      const { data } = await api.post(`/installments/${item.id}/discount`, payload)
      return data
    },
    onSuccess: async () => {
      const seq = getInstallmentNumber(item)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', String(invoiceId)] }),
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', invoiceId] }),
        queryClient.invalidateQueries({ queryKey: ['sales-invoice'] }),
        queryClient.invalidateQueries({ queryKey: ['installments'] }),
        queryClient.invalidateQueries({ queryKey: ['installment-discounts'] }),
      ])
      onSuccess(
        remainingAfter <= 0.009
          ? `تم تطبيق خصم ${formatContractMoney(computedDiscount)} على القسط ${seq} (أصبح مسددًا بخصم — غير نقدي).`
          : `تم تطبيق خصم ${formatContractMoney(computedDiscount)} على القسط ${seq} (المتبقي الآن ${formatContractMoney(remainingAfter)}).`,
      )
      onClose()
    },
    onError: (err) => setLocalError(getErrorMessage(err)),
  })

  const installmentNum = getInstallmentNumber(item)

  return (
    <Modal
      open
      size="md"
      onClose={() => {
        if (!mutation.isPending) onClose()
      }}
      title={
        <span>
          خصم إداري على القسط <span dir="ltr" className="tabular-nums">#{installmentNum || item.id}</span>
        </span>
      }
    >
      <form
        className="space-y-md"
        onSubmit={(e) => {
          e.preventDefault()
          setLocalError(null)
          if (isPercentInvalid) {
            setLocalError('نسبة الخصم يجب أن تكون أكبر من 0% ولا تتجاوز 100%.')
            return
          }
          if (computedDiscount <= 0) {
            setLocalError('أدخل مبلغ خصم أكبر من صفر.')
            return
          }
          if (computedDiscount > remainingBefore + 0.009) {
            setLocalError('مبلغ الخصم يتجاوز المتبقي على القسط.')
            return
          }
          if (!isReasonValid) {
            setLocalError('سبب الخصم إلزامي (3 أحرف على الأقل).')
            return
          }
          mutation.mutate()
        }}
        noValidate
      >
        <div className="grid grid-cols-2 gap-sm rounded-xl border border-outline-variant bg-surface-container-low/60 p-sm text-[13px] sm:grid-cols-4">
          <div>
            <p className="text-xs text-on-surface-variant">المطلوب</p>
            <p className="font-bold tabular-nums text-on-surface">{formatContractMoney(requiredAmount)}</p>
          </div>
          <div>
            <p className="text-xs text-on-surface-variant">المسدد نقدًا</p>
            <p className="font-bold tabular-nums text-emerald-800">{formatContractMoney(paidAmount)}</p>
          </div>
          <div>
            <p className="text-xs text-on-surface-variant">خصم سابق</p>
            <p className="font-bold tabular-nums text-amber-800">{formatContractMoney(existingDiscount)}</p>
          </div>
          <div>
            <p className="text-xs text-on-surface-variant">المتبقي قبل الخصم</p>
            <p className="font-extrabold tabular-nums text-on-surface">{formatContractMoney(remainingBefore)}</p>
          </div>
        </div>

        <p className="rounded-lg border border-amber-300/70 bg-amber-50 px-sm py-2 text-xs text-amber-950">
          الخصم الإداري <strong>غير نقدي</strong> ولا يُحسب ضمن التحصيل أو الخزنة، ويُسجّل باسمك في التدقيق وTimeline العميل.
        </p>

        <div className="flex gap-xs">
          <button
            type="button"
            onClick={() => {
              setDiscountType('fixed')
              setValue('')
              setLocalError(null)
            }}
            className={`flex-1 rounded-lg border px-sm py-2 text-sm font-medium ${
              discountType === 'fixed'
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            مبلغ بالجنيه (ج.م)
          </button>
          <button
            type="button"
            onClick={() => {
              setDiscountType('percent')
              setValue('')
              setLocalError(null)
            }}
            className={`flex-1 rounded-lg border px-sm py-2 text-sm font-medium ${
              discountType === 'percent'
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            نسبة مئوية (%) من المتبقي
          </button>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-on-surface">
            {discountType === 'percent' ? 'نسبة الخصم (%) *' : 'مبلغ الخصم (ج.م) *'}
          </label>
          <input
            type="number"
            inputMode="decimal"
            dir="ltr"
            step="0.01"
            min="0.01"
            max={discountType === 'percent' ? 100 : remainingBefore}
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setLocalError(null)
            }}
            placeholder={discountType === 'percent' ? 'مثال: 10' : `حد أقصى ${remainingBefore}`}
            className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
          />
          {isPercentInvalid ? (
            <p className="mt-1 text-xs text-error">النسبة يجب أن تكون بين 0.01% و 100%.</p>
          ) : isAmountInvalid ? (
            <p className="mt-1 text-xs text-error">مبلغ الخصم يجب أن يكون أكبر من صفر ولا يتجاوز المتبقي.</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest px-sm py-2 text-[13px]">
          <span>
            مبلغ الخصم النهائي:{' '}
            <strong className="tabular-nums text-amber-800">{formatContractMoney(computedDiscount)}</strong>
          </span>
          <span>
            المتبقي بعد الخصم:{' '}
            <strong className="tabular-nums text-on-surface">{formatContractMoney(remainingAfter)}</strong>
          </span>
          {computedDiscount > 0 && computedDiscount <= remainingBefore + 0.009 ? (
            <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-xs font-semibold text-on-surface">
              الحالة بعد التأكيد: {remainingAfter <= 0.009 ? 'مسدد بخصم' : 'جزئي'}
            </span>
          ) : null}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-on-surface">سبب الخصم *</label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value)
              setLocalError(null)
            }}
            placeholder="اكتب سبب منح الخصم الإداري بوضوح..."
            className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-xs text-on-surface-variant">
            مطلوب (3 أحرف على الأقل) — سيظهر في سجل العقد وTimeline العميل.
          </p>
        </div>

        {localError ? (
          <p role="alert" className="rounded-lg border border-error/30 bg-error/10 px-sm py-2 text-xs text-error">
            {localError}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-sm pt-xs">
          <button
            type="button"
            disabled={mutation.isPending}
            onClick={onClose}
            className="rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={
              mutation.isPending ||
              isPercentInvalid ||
              isAmountInvalid ||
              computedDiscount <= 0 ||
              !isReasonValid
            }
            className="rounded-lg bg-primary px-md py-sm text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:opacity-50"
          >
            {mutation.isPending ? 'جاري التطبيق…' : 'تأكيد الخصم'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function InstallmentDiscountModal({
  invoiceId,
  item,
  onClose,
  onSuccess,
}: InstallmentDiscountModalProps) {
  if (!item) return null

  return (
    <InstallmentDiscountForm
      key={item.id}
      invoiceId={invoiceId}
      item={item}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  )
}
