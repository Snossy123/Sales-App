import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { Customer, PaginatedResponse, SalesInvoice } from '../../api/types'
import { Icon } from '../Icon'
import { Modal } from '../Modal'
import { TextArea } from '../ui/TextArea'

interface CorrectContractCustomerModalProps {
  invoice: SalesInvoice
  open: boolean
  onClose: () => void
  onSuccess: () => void
}

interface CorrectionResponse {
  invoice: SalesInvoice
  transferred: Record<string, number>
  warnings: string[]
}

interface PreviewResponse {
  counts: Record<string, number>
  old_has_other_contracts: boolean
  old_customer_documents: Array<{
    id: number
    file_name: string
    description?: string | null
    mime_type?: string | null
    created_at?: string | null
  }>
}

const TRANSFER_LABELS: Record<string, string> = {
  payment_transactions: 'سندات/مدفوعات',
  custody_vouchers: 'سندات صرف وعهدة',
  product_units: 'أجهزة (ملكية بالسيريال)',
  installment_items: 'أقساط مرتبطة بالعقد',
  support_tasks: 'مهام دعم/تركيب',
  service_evaluation_requests: 'طلبات تقييم',
  customer_collection_actions: 'إجراءات تحصيل',
  customer_message_logs: 'سجل رسائل',
  documents: 'مستندات/مرفقات',
  referral_leads: 'روابط ترشيح',
}

export function CorrectContractCustomerModal({
  invoice,
  open,
  onClose,
  onSuccess,
}: CorrectContractCustomerModalProps) {
  const [search, setSearch] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | ''>('')
  const [reason, setReason] = useState('')
  const [transferReferral, setTransferReferral] = useState(true)
  const [selectedMediaIds, setSelectedMediaIds] = useState<number[]>([])
  const [result, setResult] = useState<CorrectionResponse | null>(null)
  const [errorText, setErrorText] = useState('')

  const previewQuery = useQuery({
    queryKey: ['sales-invoice', invoice.id, 'correct-customer-preview'],
    enabled: open,
    queryFn: async () => {
      const { data } = await api.get<PreviewResponse>(
        `/sales-invoices/${invoice.id}/correct-customer-preview`,
      )
      return data
    },
  })

  const customersQuery = useQuery({
    queryKey: ['customers', 'correct-contract-customer', search],
    enabled: open,
    queryFn: async () => {
      const params: Record<string, string | number> = { per_page: 25 }
      const trimmed = search.trim()
      if (trimmed) params['filter[search]'] = trimmed
      const { data } = await api.get<PaginatedResponse<Customer>>('/customers', { params })
      return (data.data ?? []).filter((c) => c.id !== invoice.customer_id)
    },
  })

  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<CorrectionResponse>(
        `/sales-invoices/${invoice.id}/correct-customer`,
        {
          customer_id: Number(selectedCustomerId),
          reason: reason.trim(),
          transfer_referral_link: transferReferral,
          media_ids: selectedMediaIds,
        },
      )
      return data
    },
    onSuccess: (res) => {
      setErrorText('')
      setResult(res)
      onSuccess()
    },
    onError: (err) => setErrorText(getErrorMessage(err)),
  })

  const handleClose = () => {
    setResult(null)
    setErrorText('')
    setSearch('')
    setSelectedCustomerId('')
    setReason('')
    setSelectedMediaIds([])
    onClose()
  }

  const toggleMedia = (mediaId: number) => {
    setSelectedMediaIds((prev) =>
      prev.includes(mediaId) ? prev.filter((id) => id !== mediaId) : [...prev, mediaId],
    )
  }

  return (
    <Modal open={open} onClose={handleClose} title={`تصحيح عميل العقد ${invoice.invoice_number}`}>
      <div className="space-y-3 text-sm" dir="rtl">
        {result ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-secondary/40 bg-secondary/10 p-3 text-xs text-secondary">
              <p className="font-bold">تم تصحيح العميل ونقل السندات المرتبطة بنجاح</p>
              <p className="mt-1">العميل الجديد: <strong>{result.invoice.customer?.name}</strong></p>
            </div>
            <div className="rounded-lg border border-outline-variant p-3 text-xs">
              <p className="mb-1.5 font-bold">ملخص السجلات المنقولة (دون استرداد أو إعادة إصدار):</p>
              <ul className="grid grid-cols-2 gap-1">
                {Object.entries(result.transferred).map(([key, count]) => (
                  <li key={key} className="flex justify-between gap-2">
                    <span className="text-on-surface-variant">{TRANSFER_LABELS[key] ?? key}:</span>
                    <strong className="tabular-nums">{count}</strong>
                  </li>
                ))}
              </ul>
            </div>
            {result.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900">
                <p className="mb-1 font-bold">تنبيهات للمراجعة:</p>
                <ul className="list-disc space-y-0.5 pr-4">
                  {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </div>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary"
            >
              إغلاق وتحديث الصفحة
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (selectedCustomerId && reason.trim()) mutation.mutate()
            }}
            className="space-y-3"
          >
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
              <p><strong>العميل الحالي (الخطأ):</strong> {invoice.customer?.name ?? `#${invoice.customer_id}`}</p>
              <p className="mt-1 text-on-surface-variant">
                سيُنقل هذا العقد ذريًا مع جميع السندات والمدفوعات والأقساط وسندات الصرف وملكية الأجهزة (بنفس السيريال والتاريخ) ومهام الدعم إلى العميل الصحيح دون استرداد يدوي، مع تسجيل تدقيق كامل.
              </p>
              {previewQuery.data?.counts && (
                <div className="mt-2 grid grid-cols-3 gap-1 border-t border-primary/20 pt-2">
                  <span>السندات: <strong>{previewQuery.data.counts.payment_transactions ?? 0}</strong></span>
                  <span>الأقساط: <strong>{previewQuery.data.counts.installment_items ?? 0}</strong></span>
                  <span>الصرف/العهدة: <strong>{previewQuery.data.counts.custody_vouchers ?? 0}</strong></span>
                  <span>الأجهزة: <strong>{previewQuery.data.counts.product_units ?? 0}</strong></span>
                  <span>المهام: <strong>{previewQuery.data.counts.support_tasks ?? 0}</strong></span>
                  <span>الترشيح: <strong>{previewQuery.data.counts.referral_leads ?? 0}</strong></span>
                </div>
              )}
            </div>

            {previewQuery.data?.old_customer_documents && previewQuery.data.old_customer_documents.length > 0 && (
              <div className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-500/5 p-2.5 text-xs">
                <p className="font-bold text-amber-900">
                  مستندات على ملف العميل السابق (حدد فقط ما يخص هذا العقد لنقله):
                </p>
                <div className="max-h-28 space-y-1 overflow-y-auto">
                  {previewQuery.data.old_customer_documents.map((doc) => (
                    <label key={doc.id} className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedMediaIds.includes(doc.id)}
                        onChange={() => toggleMedia(doc.id)}
                      />
                      <span className="truncate">{doc.description || doc.file_name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold">ابحث واختر العميل الصحيح *</label>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ابحث بالاسم أو جزء من رقم الهاتف..."
                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
              />
              <div className="max-h-44 overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest p-1.5">
                {customersQuery.isLoading ? (
                  <p className="py-3 text-center text-xs text-on-surface-variant">جاري البحث...</p>
                ) : (customersQuery.data ?? []).length === 0 ? (
                  <p className="py-3 text-center text-xs text-on-surface-variant">لا توجد نتائج مطابقة</p>
                ) : (
                  (customersQuery.data ?? []).map((cust) => (
                    <label
                      key={cust.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-surface-container-low ${
                        selectedCustomerId === cust.id ? 'bg-primary/10 font-bold' : ''
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correct_customer_id"
                          checked={selectedCustomerId === cust.id}
                          onChange={() => setSelectedCustomerId(cust.id)}
                        />
                        <span>{cust.name}</span>
                      </span>
                      <span dir="ltr" className="font-mono text-[11px] text-on-surface-variant">{cust.phone}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-bold">سبب تصحيح العميل (إلزامي للتدقيق) *</span>
              <TextArea
                mode="arabic"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثال: تم اختيار عميل متشابه في الاسم عن طريق الخطأ أثناء التسجيل"
                required
                rows={2}
                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={transferReferral}
                onChange={(e) => setTransferReferral(e.target.checked)}
              />
              نقل رابط الترشيح للعميل الصحيح (إن لم يكن للعميل السابق عقود أخرى مؤكدة)
            </label>

            {errorText && (
              <p className="rounded-lg border border-error/30 bg-error/5 px-3 py-2 text-xs text-error">{errorText}</p>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={mutation.isPending || !selectedCustomerId || !reason.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary disabled:opacity-50"
              >
                <Icon name="swap_horiz" size={16} />
                {mutation.isPending ? 'جاري النقل...' : 'تأكيد التصحيح ونقل السندات'}
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-outline-variant px-4 py-2 text-sm"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  )
}
