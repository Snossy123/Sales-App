import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { InstallmentDiscount } from '../../api/types'
import { formatContractMoney } from '../../lib/customerContracts'
import { Modal } from '../Modal'

interface ReverseInstallmentDiscountModalProps {
  invoiceId: number
  discount: InstallmentDiscount | null
  onClose: () => void
  onSuccess: (message: string) => void
}

function ReverseInstallmentDiscountForm({
  invoiceId,
  discount,
  onClose,
  onSuccess,
}: {
  invoiceId: number
  discount: InstallmentDiscount
  onClose: () => void
  onSuccess: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [apiError, setApiError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post(`/installment-discounts/${discount.id}/reverse`, {
        reason: reason.trim(),
      })
      return data
    },
    onSuccess: async () => {
      const amount = Number(discount.amount ?? 0)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', String(invoiceId)] }),
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', invoiceId] }),
        queryClient.invalidateQueries({ queryKey: ['sales-invoice'] }),
        queryClient.invalidateQueries({ queryKey: ['installments'] }),
        queryClient.invalidateQueries({ queryKey: ['installment-discounts'] }),
      ])
      onSuccess(`تم إلغاء الخصم #${discount.id} (${formatContractMoney(amount)}) وإرجاع المتبقي مع الاحتفاظ بالسجل الأصلي.`)
      onClose()
    },
    onError: (err) => setApiError(getErrorMessage(err)),
  })

  return (
    <Modal
      open
      size="sm"
      onClose={() => {
        if (!mutation.isPending) onClose()
      }}
      title={
        <span>
          إلغاء الخصم <span dir="ltr" className="tabular-nums">#{discount.id}</span>
        </span>
      }
    >
      <form
        className="space-y-sm"
        onSubmit={(e) => {
          e.preventDefault()
          if (reason.trim().length < 3) {
            setApiError('سبب إلغاء الخصم إلزامي (3 أحرف على الأقل).')
            return
          }
          setApiError(null)
          mutation.mutate()
        }}
        noValidate
      >
        <p className="text-sm text-on-surface-variant">
          سيتم إلغاء خصم بقيمة{' '}
          <strong className="tabular-nums text-on-surface">{formatContractMoney(Number(discount.amount))}</strong>
          {' '}وإعادة إضافته إلى متبقي القسط. سيبقى السجل الأصلي ظاهرًا في التدقيق بحالة «معكوس».
        </p>
        <div>
          <label className="mb-1 block text-sm font-medium text-on-surface">سبب إلغاء الخصم *</label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value)
              setApiError(null)
            }}
            placeholder="اكتب سبب إلغاء الخصم..."
            className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
          />
        </div>
        {apiError ? (
          <p role="alert" className="rounded-lg border border-error/30 bg-error/10 px-sm py-2 text-xs text-error">
            {apiError}
          </p>
        ) : null}
        <div className="flex justify-end gap-sm pt-xs">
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
            disabled={mutation.isPending || reason.trim().length < 3}
            className="rounded-lg bg-error px-md py-sm text-sm font-semibold text-on-error hover:bg-error/90 disabled:opacity-50"
          >
            {mutation.isPending ? 'جاري التنفيذ…' : 'تأكيد إلغاء الخصم'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ReverseInstallmentDiscountModal({
  invoiceId,
  discount,
  onClose,
  onSuccess,
}: ReverseInstallmentDiscountModalProps) {
  if (!discount) return null

  return (
    <ReverseInstallmentDiscountForm
      key={discount.id}
      invoiceId={invoiceId}
      discount={discount}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  )
}
