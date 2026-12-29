import { Link, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { CollectionFollowUpLog, InstallmentItem, PaymentTransaction, SalesInvoice } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import {
  CollectionActionsHistorySection,
  type CollectionActionHistory,
} from '../components/installments/CollectionActionsHistorySection'
import { ContractCollectionActions } from '../components/installments/CustomerCollectionActions'
import { Icon } from '../components/Icon'
import { SalesPageShell } from '../components/SalesPageShell'
import { StatusBadge } from '../components/StatusBadge'
import { userHasPermission } from '../lib/access'
import { extractTransferDetail, paymentMethodLabels } from '../lib/paymentSources'
import { formatMoney } from '../lib/theme'
import { useAuthStore } from '../stores/authStore'

export function ReviewCollectionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canConfirm = userHasPermission(user, 'review.confirm_collections')
  const canManageActions = canConfirm || userHasPermission(user, 'installments.collect')
  const [notes, setNotes] = useState('')
  const [passwordChangeChecked, setPasswordChangeChecked] = useState(false)

  const query = useQuery({
    queryKey: ['review-collection', id],
    queryFn: async () => {
      const { data } = await api.get<SalesInvoice & { collection_follow_ups: CollectionFollowUpLog[]; collection_actions: CollectionActionHistory[] }>(`/review/collections/${id}`)
      return data
    },
    enabled: Boolean(id),
  })

  const confirmMutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<SalesInvoice>(`/review/collections/${id}/confirm`, {
        notes: notes || undefined,
        password_change_checked: passwordChangeChecked || undefined,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['review-collections'] })
      navigate('/review/collections')
    },
  })

  const invoice = query.data
  const payments = (invoice?.payment_transactions ?? []) as PaymentTransaction[]
  const installments = (invoice?.installment_items ?? []) as InstallmentItem[]
  const isPending = invoice?.collection_review_status === 'pending'

  return (
    <SalesPageShell
      title="تفاصيل مراجعة التحصيل"
      subtitle={invoice ? `عقد ${invoice.invoice_number}` : undefined}
      actions={
        <Link to="/review/collections" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
          <Icon name="arrow_forward" className="text-base" />
          العودة للقائمة
        </Link>
      }
    >
      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        {invoice && (
          <div className="space-y-6">
            <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge
                  status={invoice.collection_review_status === 'reviewed' ? 'success' : 'warning'}
                  label={invoice.collection_review_status === 'reviewed' ? 'تمت المراجعة' : isPending ? 'بانتظار المراجعة' : 'لم تتم المراجعة'}
                />
                <span className="text-sm text-on-surface-variant">
                  العميل: {invoice.customer?.name ?? '—'} · الفرع: {invoice.branch?.name ?? '—'}
                </span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <div className="text-xs text-on-surface-variant">إجمالي العقد</div>
                  <div className="font-medium">
                    {formatMoney(
                      Math.max(
                        0,
                        Number(invoice.total ?? 0) - Number(invoice.transportation_fee ?? 0),
                      ),
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-on-surface-variant">المحصّل</div>
                  <div className="font-medium">{formatMoney(Number(invoice.paid_amount))}</div>
                </div>
                <div>
                  <div className="text-xs text-on-surface-variant">المتبقي</div>
                  <div className="font-medium">{formatMoney(Number(invoice.balance_due))}</div>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
              <h2 className="mb-3 text-base font-semibold">الأقساط</h2>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant text-on-surface-variant">
                      <th className="px-2 py-2 text-start">#</th>
                      <th className="px-2 py-2 text-start">تاريخ الاستحقاق</th>
                      <th className="px-2 py-2 text-start">المبلغ</th>
                      <th className="px-2 py-2 text-start">المدفوع</th>
                      <th className="px-2 py-2 text-start">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {installments.map((item) => (
                      <tr key={item.id} className="border-b border-outline-variant/50">
                        <td className="px-2 py-2">{item.sequence}</td>
                        <td className="px-2 py-2">{item.due_date?.slice(0, 10) ?? '—'}</td>
                        <td className="px-2 py-2">{formatMoney(Number(item.amount))}</td>
                        <td className="px-2 py-2">{formatMoney(Number(item.paid_amount ?? 0))}</td>
                        <td className="px-2 py-2">{item.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
              <h2 className="mb-3 text-base font-semibold">سجل المدفوعات</h2>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant text-on-surface-variant">
                      <th className="px-2 py-2 text-start">التاريخ</th>
                      <th className="px-2 py-2 text-start">المبلغ</th>
                      <th className="px-2 py-2 text-start">طريقة الدفع</th>
                      <th className="px-2 py-2 text-start">بيانات التحويل</th>
                      <th className="px-2 py-2 text-start">المحصّل</th>
                      <th className="px-2 py-2 text-start">ملاحظات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => {
                      const transfer = extractTransferDetail(payment)
                      const recipientParts = transfer ? [transfer.beneficiary_name, transfer.bank_name].filter(Boolean) : []
                      return (
                        <tr key={payment.id} className="border-b border-outline-variant/50">
                          <td className="px-2 py-2">{payment.paid_at?.slice(0, 10) ?? '—'}</td>
                          <td className="px-2 py-2">{formatMoney(Number(payment.amount))}</td>
                          <td className="px-2 py-2">
                            {payment.payment_method ? paymentMethodLabels[payment.payment_method] ?? payment.payment_method : '—'}
                          </td>
                          <td className="px-2 py-2 text-xs">
                            {transfer ? (
                              <div className="space-y-0.5">
                                {transfer.sender_transfer_number && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="text-on-surface-variant">من:</span>
                                    <span dir="ltr" className="font-medium tabular-nums">{transfer.sender_transfer_number}</span>
                                  </div>
                                )}
                                {(transfer.account_number || recipientParts.length > 0) && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="text-on-surface-variant">إلى:</span>
                                    {transfer.account_number && (
                                      <span dir="ltr" className="font-medium tabular-nums">{transfer.account_number}</span>
                                    )}
                                    {recipientParts.length > 0 && (
                                      <span className="text-on-surface-variant">({recipientParts.join(' — ')})</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-2 py-2">{payment.user?.name ?? '—'}</td>
                          <td className="px-2 py-2">{payment.notes ?? '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {canManageActions && (
              <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                <h2 className="mb-3 text-base font-semibold">إجراءات التحصيل</h2>
                <p className="mb-3 text-xs text-on-surface-variant">رسيت متأخر وفقد إشارة الجهاز إجراءات على مستوى العميل وتشمل كل عقوده. إلغاء تسجيل التحذير لا يسحب رسالة واتساب المرسلة.</p>
                <ContractCollectionActions customerId={invoice.customer_id} invoiceId={invoice.id} hasPhone={Boolean(invoice.customer?.phone)} />
              </section>
            )}

            <CollectionActionsHistorySection
              invoice={invoice}
              collectionActions={invoice.collection_actions ?? []}
              followUps={invoice.collection_follow_ups ?? []}
              payments={payments}
            />

            {invoice.password_change_check?.action_id && (
              <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4 text-sm">
                <h2 className="font-semibold">إلغاء رسيت متأخر</h2>
                <p className="mt-1 text-on-surface-variant">
                  {invoice.password_change_check.cancelled_by ?? '—'} · {invoice.password_change_check.cancelled_at ? new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short' }).format(new Date(invoice.password_change_check.cancelled_at)) : '—'}
                </p>
                {invoice.password_change_check.checked && (
                  <p className="mt-2 text-primary">تم التأكد من تغيير الباسورد في مراجعة هذا العقد</p>
                )}
              </section>
            )}

            {isPending && canConfirm && (
              <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                <h2 className="mb-3 text-base font-semibold">تأكيد المراجعة</h2>
                {invoice.password_change_check?.required && (
                  <label className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={passwordChangeChecked} onChange={(e) => setPasswordChangeChecked(e.target.checked)} />
                    تم التأكد من تغيير باسورد العميل بعد إلغاء رسيت متأخر
                  </label>
                )}
                <textarea
                  className="mb-3 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
                  rows={3}
                  placeholder="ملاحظات المراجعة (اختياري)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                {confirmMutation.isError && (
                  <p className="mb-2 text-sm text-error">{getErrorMessage(confirmMutation.error)}</p>
                )}
                <button
                  type="button"
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary disabled:opacity-50"
                  disabled={confirmMutation.isPending || (invoice.password_change_check?.required && !passwordChangeChecked)}
                  onClick={() => confirmMutation.mutate()}
                >
                  {confirmMutation.isPending ? 'جاري التأكيد...' : 'تأكيد المراجعة'}
                </button>
              </section>
            )}

            {invoice.collection_review_status === 'reviewed' && (
              <section className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
                <h2 className="mb-3 text-base font-semibold">نتيجة المراجعة</h2>
                <dl className="space-y-2 text-sm">
                  {invoice.collection_reviewed_at && (
                    <div className="flex justify-between gap-sm">
                      <dt className="text-on-surface-variant">تاريخ التأكيد</dt>
                      <dd dir="ltr">{invoice.collection_reviewed_at.slice(0, 10)}</dd>
                    </div>
                  )}
                  {invoice.collection_reviewer?.name && (
                    <div className="flex justify-between gap-sm">
                      <dt className="text-on-surface-variant">المراجع</dt>
                      <dd>{invoice.collection_reviewer.name}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="mb-1 text-on-surface-variant">ملاحظات المراجعة</dt>
                    <dd className="rounded-lg bg-surface-container-lowest px-3 py-2 text-on-surface">
                      {invoice.collection_review_notes?.trim() || '—'}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
          </div>
        )}
      </AsyncState>
    </SalesPageShell>
  )
}
