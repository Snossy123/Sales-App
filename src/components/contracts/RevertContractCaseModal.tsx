import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Modal } from '../Modal'
import { contractCaseStatusLabels, contractCaseTypeLabels } from '../../lib/contractStatus'

const revertSchema = z.object({
  note: z
    .string()
    .trim()
    .min(2, 'يرجى كتابة سبب/ملاحظة واضحة لإرجاع الحالة (حرفان على الأقل).')
    .max(1000, 'الملاحظة طويلة جدًا (الحد الأقصى 1000 حرف).'),
})

type RevertFormValues = z.infer<typeof revertSchema>

export interface RevertCaseTarget {
  id: number
  case_type: string
  status: string
  execution_stage?: string | null
}

interface RevertContractCaseModalProps {
  target: RevertCaseTarget | null
  pending: boolean
  apiError?: string | null
  onClose: () => void
  onSubmit: (caseId: number, note: string) => void
}

export function RevertContractCaseModal({
  target,
  pending,
  apiError,
  onClose,
  onSubmit,
}: RevertContractCaseModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isValid },
  } = useForm<RevertFormValues>({
    resolver: zodResolver(revertSchema),
    mode: 'onChange',
    defaultValues: { note: '' },
  })

  useEffect(() => {
    if (target) {
      reset({ note: '' })
    }
  }, [target, reset])

  if (!target) return null

  const isReopenSupport = target.case_type === 'support' && target.status === 'completed'
  const isOpenSupport = target.case_type === 'support' && !isReopenSupport

  return (
    <Modal
      open
      size="sm"
      onClose={() => {
        if (!pending) onClose()
      }}
      title={
        <span>
          إرجاع الحالة <span dir="ltr" className="tabular-nums">#{target.id}</span>
        </span>
      }
    >
      <form
        className="space-y-sm"
        onSubmit={handleSubmit((values) => onSubmit(target.id, values.note))}
        noValidate
      >
        <p className="text-[13px] text-on-surface-variant">
          النوع:{' '}
          <strong className="text-on-surface">
            {contractCaseTypeLabels[target.case_type] ?? target.case_type}
          </strong>
          {' · '}
          الحالة الحالية:{' '}
          <strong className="text-on-surface">
            {contractCaseStatusLabels[target.status] ?? target.status}
          </strong>
        </p>
        <p className="text-sm text-on-surface-variant">
          {isReopenSupport
            ? 'سيتم إعادة فتح مشكلة الدعم وإعادة فتح مهمتها المرتبطة لتعديلها وإعادة إكمالها مع الاحتفاظ بالسجل.'
            : isOpenSupport
              ? 'سيتم إلغاء مشكلة الدعم المفتوحة وإلغاء مهمتها المرتبطة، وإرجاع العقد نشطًا والجهاز للعميل واستئناف الأقساط.'
              : 'سيتم إلغاء الحالة الحالية وإرجاع العقد نشطًا والجهاز للعميل واستئناف الأقساط.'}
        </p>
        <div>
          <label className="mb-1 block text-sm font-medium text-on-surface">
            سبب الإرجاع *
          </label>
          <textarea
            {...register('note')}
            rows={3}
            placeholder="اكتب سبب الإرجاع وما تم فعليًا..."
            aria-invalid={Boolean(errors.note)}
            className={`w-full rounded-lg border px-sm py-2 text-sm text-on-surface focus:outline-none ${
              errors.note
                ? 'border-error focus:border-error'
                : 'border-outline-variant focus:border-primary'
            }`}
          />
          {errors.note ? (
            <p role="alert" className="mt-1 text-xs font-medium text-error">
              {errors.note.message}
            </p>
          ) : (
            <p className="mt-1 text-xs text-on-surface-variant">
              مطلوب — سيظهر في سجل التدقيق وTimeline العميل.
            </p>
          )}
        </div>
        {apiError ? (
          <p role="alert" className="rounded-lg border border-error/30 bg-error/10 px-sm py-2 text-xs text-error">
            {apiError}
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-sm pt-xs">
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            className="rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={pending || !isValid}
            className="rounded-lg bg-error px-md py-sm text-sm font-semibold text-on-error hover:bg-error/90 disabled:opacity-50"
          >
            {pending ? 'جاري التنفيذ…' : 'تأكيد إرجاع الحالة'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
