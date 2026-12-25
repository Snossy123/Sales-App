import {
  CollectionActionsHistorySection,
  type CollectionActionHistory,
} from '../installments/CollectionActionsHistorySection'
import { ContractCollectionActions } from '../installments/CustomerCollectionActions'
import { userHasPermission } from '../../lib/access'
import { useAuthStore } from '../../stores/authStore'
import { AppDateTimePicker } from '../AppDateTimePicker'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { CollectionFollowUpLog, SalesInvoice } from '../../api/types'
import {
  buildCollectionFollowUpPayload,
  collectionStatusOptions,
} from '../../lib/collectionHelpers'
import { getInstallmentItems, getInstallmentNumber } from '../../lib/customerContracts'

interface ContractFollowUpTabProps {
  invoice: SalesInvoice
  active: boolean
}

function FollowUpForm({ invoice }: { invoice: SalesInvoice }) {
  const queryClient = useQueryClient()
  const items = getInstallmentItems(invoice)
  const [installmentId, setInstallmentId] = useState(items[0] ? String(items[0].id) : '')
  const [collectionStatus, setCollectionStatus] = useState('responded')
  const [collectionReminderAt, setCollectionReminderAt] = useState('')
  const [collectionNotes, setCollectionNotes] = useState('')
  const [error, setError] = useState('')

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = buildCollectionFollowUpPayload({
        collectionStatus,
        collectionReminderAt,
        collectionNotes,
      })
      if (!installmentId) throw new Error('اختر القسط')
      if (Object.keys(payload).length === 0) throw new Error('أضف حالة أو ميعاد تذكير أو ملاحظة')
      await api.patch(`/installments/${installmentId}/collection-metadata`, payload)
    },
    onSuccess: () => {
      setCollectionNotes('')
      setError('')
      void queryClient.invalidateQueries({ queryKey: ['collection-follow-ups', invoice.id] })
    },
    onError: (err: Error) => setError(err.message || 'تعذر حفظ المتابعة'),
  })

  if (items.length === 0) return null

  return (
    <form
      className="space-y-sm rounded-lg border border-outline-variant bg-surface-container-lowest p-md"
      onSubmit={(event) => {
        event.preventDefault()
        mutation.mutate()
      }}
    >
      <h3 className="text-sm font-semibold text-on-surface">تسجيل متابعة</h3>
      <div className="grid gap-sm sm:grid-cols-2">
        <label className="block text-xs text-on-surface-variant">
          القسط
          <select
            className="mt-xs w-full rounded-lg border border-outline-variant bg-surface px-sm py-sm text-sm text-on-surface"
            value={installmentId}
            onChange={(event) => setInstallmentId(event.target.value)}
          >
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                قسط {getInstallmentNumber(item) || item.id}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs text-on-surface-variant">
          الحالة
          <select
            className="mt-xs w-full rounded-lg border border-outline-variant bg-surface px-sm py-sm text-sm text-on-surface"
            value={collectionStatus}
            onChange={(event) => setCollectionStatus(event.target.value)}
          >
            {collectionStatusOptions
              .filter((option) => option.value)
              .map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
          </select>
        </label>
        <label className="block text-xs text-on-surface-variant">
          التذكير
          <AppDateTimePicker
            className="mt-xs w-full rounded-lg border border-outline-variant bg-surface px-sm py-sm text-sm text-on-surface"
            value={collectionReminderAt}
            onChange={(event) => setCollectionReminderAt(event)}
          />
        </label>
        <label className="block text-xs text-on-surface-variant sm:col-span-2">
          ملاحظة
          <textarea
            className="mt-xs w-full rounded-lg border border-outline-variant bg-surface px-sm py-sm text-sm text-on-surface"
            rows={2}
            value={collectionNotes}
            onChange={(event) => setCollectionNotes(event.target.value)}
          />
        </label>
      </div>
      {error ? <p className="text-sm text-error">{error}</p> : null}
      <button
        type="submit"
        disabled={mutation.isPending}
        className="rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary disabled:opacity-60"
      >
        حفظ المتابعة
      </button>
    </form>
  )
}

export function ContractFollowUpTab({ invoice, active }: ContractFollowUpTabProps) {
  const invoiceId = invoice.id
  const user = useAuthStore((s) => s.user)
  const canManageActions =
    userHasPermission(user, 'review.confirm_collections') ||
    userHasPermission(user, 'installments.collect')

  const query = useQuery({
    queryKey: ['collection-follow-ups', invoiceId],
    queryFn: async () => {
      const { data } = await api.get<{ data: CollectionFollowUpLog[] }>(
        `/sales-invoices/${invoiceId}/collection-follow-ups`,
      )
      return data.data
    },
    enabled: active && invoiceId > 0,
  })

  const actionsQuery = useQuery({
    queryKey: ['collection-actions-history', invoiceId],
    queryFn: async () => {
      const { data } = await api.get<{ data: CollectionActionHistory[] }>(
        `/sales-invoices/${invoiceId}/collection-actions`,
      )
      return data.data
    },
    enabled: active && invoiceId > 0,
  })

  const logs = query.data ?? []
  const collectionActions = actionsQuery.data ?? []
  const isLockedClosed = invoice.contract_status === 'returned' || invoice.contract_status === 'cancelled'

  if (query.isLoading || actionsQuery.isLoading) {
    return <p className="py-md text-center text-sm text-on-surface-variant">جاري التحميل...</p>
  }

  if (query.isError) {
    return <p className="text-sm text-error">تعذر تحميل سجل المتابعة</p>
  }

  const actionsSection = !isLockedClosed && canManageActions ? (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
      <h2 className="mb-3 text-base font-semibold">إجراءات التحصيل</h2>
      <p className="mb-3 text-xs text-on-surface-variant">
        رسيت متأخر وفقد إشارة الجهاز إجراءات على مستوى العميل وتشمل كل عقوده. إلغاء تسجيل التحذير لا يسحب رسالة واتساب المرسلة.
      </p>
      <ContractCollectionActions
        customerId={invoice.customer_id}
        invoiceId={invoice.id}
        hasPhone={Boolean(invoice.customer?.phone)}
      />
    </section>
  ) : null

  return (
    <div className="space-y-md">
      {isLockedClosed ? (
        <div className="rounded-lg border border-outline-variant bg-surface-container-low px-md py-sm text-sm text-on-surface-variant">
          {invoice.contract_status === 'returned'
            ? 'هذا العقد مسترجع — المتابعة وتحصيل الأقساط مقفولان، والسجل التالي للقراءة والتوثيق فقط.'
            : 'هذا العقد ملغي — المتابعة وتحصيل الأقساط مقفولان، والسجل التالي للقراءة والتوثيق فقط.'}
        </div>
      ) : (
        <>
          <FollowUpForm invoice={invoice} />
          <Link to="/installments" className="inline-flex text-sm font-medium text-primary hover:underline">
            تحصيل الأقساط
          </Link>
        </>
      )}
      {actionsSection}
      <CollectionActionsHistorySection
        invoice={invoice}
        collectionActions={collectionActions}
        followUps={logs}
      />
    </div>
  )
}
