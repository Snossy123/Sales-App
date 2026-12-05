import { useState } from 'react'
import type { CollectionFollowUpLog, PaymentTransaction, SalesInvoice } from '../../api/types'
import { AppDatePicker } from '../AppDatePicker'
import { AppDateTimePicker } from '../AppDateTimePicker'
import { Icon } from '../Icon'
import { collectionStatusLabels } from '../../lib/collectionHelpers'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { formatMoney } from '../../lib/theme'

export interface CollectionActionHistory {
  id: number
  action_type: string
  notes?: string | null
  created_at?: string | null
  cancelled_at?: string | null
  user_name?: string | null
  sales_invoice_id?: number | null
}

const actionLabels: Record<string, string> = {
  device_disable_note: 'تسجيل فقد إشارة الجهاز',
  whatsapp_warning: 'إرسال رسالة تحذيرية',
  portal_login_disabled: 'تفعيل رسيت متأخر',
  portal_login_enabled: 'إلغاء رسيت متأخر',
  device_disable_note_cancelled: 'إلغاء تسجيل فقد إشارة الجهاز',
  whatsapp_warning_cancelled: 'إلغاء تسجيل الرسالة التحذيرية',
}

function cairoDateTime(value?: string | null) {
  if (!value || Number.isNaN(Date.parse(value))) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value))
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}`
}

interface CollectionActionsHistorySectionProps {
  invoice: SalesInvoice
  collectionActions: CollectionActionHistory[]
  followUps: CollectionFollowUpLog[]
  payments?: PaymentTransaction[]
}

export function CollectionActionsHistorySection({
  invoice,
  collectionActions,
  followUps,
  payments = (invoice.payment_transactions ?? []) as PaymentTransaction[],
}: CollectionActionsHistorySectionProps) {
  const [historyDay, setHistoryDay] = useState('')
  const [historyFrom, setHistoryFrom] = useState('')
  const [historyTo, setHistoryTo] = useState('')

  const history = [
    ...collectionActions.map((action) => ({
      id: `action-${action.id}`,
      date: action.created_at,
      user: action.user_name,
      title: `${actionLabels[action.action_type] ?? action.action_type}${action.cancelled_at ? ' (تم إلغاؤه)' : ''}`,
      installment: action.sales_invoice_id ? 'على مستوى العقد' : 'على مستوى العميل — يشمل كل عقوده',
      notes: action.notes,
      reminder: null,
    })),
    ...payments.map((payment) => ({
      id: `payment-${payment.id}`,
      date: payment.paid_at,
      user: payment.user?.name,
      title: `${Number(payment.amount) < 0 ? 'استرداد دفعة' : 'تسجيل تحصيل'} — ${formatMoney(Number(payment.amount ?? 0))}`,
      installment: payment.installment_item?.sequence != null ? `القسط #${payment.installment_item.sequence}` : 'على مستوى العقد',
      notes: payment.notes,
      reminder: null,
    })),
    ...followUps.map((log) => ({
      id: `follow-up-${log.id}`,
      date: log.created_at,
      user: log.user_name,
      title: `متابعة التحصيل — ${log.collection_status_label || (log.collection_status ? collectionStatusLabels[log.collection_status] ?? log.collection_status : 'تحديث المتابعة')}`,
      installment: log.installment_sequence != null ? `القسط #${log.installment_sequence}` : log.installment_item_id != null ? 'متابعة قسط' : 'على مستوى العقد',
      notes: log.collection_notes,
      reminder: log.collection_reminder_at,
    })),
    ...(invoice.collection_reviewed_at
      ? [{
          id: 'review',
          date: invoice.collection_reviewed_at,
          user: invoice.collection_reviewer?.name,
          title: 'تأكيد مراجعة التحصيل',
          installment: 'على مستوى العقد',
          notes: invoice.collection_review_notes,
          reminder: null,
        }]
      : []),
  ].sort((a, b) => (Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0))

  const invalidHistoryRange = Boolean(historyFrom && historyTo && historyFrom > historyTo)
  const filteredHistory = history.filter((event) => {
    if (invalidHistoryRange) return false
    const value = cairoDateTime(event.date)
    if (historyDay && value.slice(0, 10) !== historyDay) return false
    if (historyFrom && value < historyFrom) return false
    if (historyTo && value > historyTo) return false
    return true
  })

  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
        <Icon name="history" />
        سجل إجراءات التحصيل
      </h2>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-on-surface-variant">
          اليوم
          <AppDatePicker
            value={historyDay}
            onChange={(e) => {
              setHistoryDay(e)
              setHistoryFrom('')
              setHistoryTo('')
            }}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs text-on-surface-variant">
          من وقت (بتوقيت القاهرة)
          <AppDateTimePicker
            value={historyFrom}
            onChange={(e) => {
              setHistoryFrom(e)
              setHistoryDay('')
            }}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs text-on-surface-variant">
          إلى وقت (بتوقيت القاهرة)
          <AppDateTimePicker
            value={historyTo}
            onChange={(e) => {
              setHistoryTo(e)
              setHistoryDay('')
            }}
            className="mt-1 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm"
          />
        </label>
      </div>
      {(historyDay || historyFrom || historyTo) && (
        <button
          type="button"
          className="mb-3 text-sm text-primary hover:underline"
          onClick={() => {
            setHistoryDay('')
            setHistoryFrom('')
            setHistoryTo('')
          }}
        >
          عرض كل السجل
        </button>
      )}
      {invalidHistoryRange && (
        <p role="alert" className="mb-3 text-sm text-error">
          وقت النهاية يجب أن يكون بعد وقت البداية
        </p>
      )}
      {filteredHistory.length === 0 ? (
        <p className="text-sm text-on-surface-variant">لا توجد إجراءات في الفترة المحددة</p>
      ) : (
        <ol className="space-y-3">
          {filteredHistory.map((event) => (
            <li key={event.id} className="rounded-lg border border-outline-variant bg-surface-container-low/50 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                <span>{event.user || '—'}</span>
                <time dateTime={event.date ?? undefined}>{formatDatetime12hDisplay(cairoDateTime(event.date))}</time>
              </div>
              <p className="text-sm font-medium">{event.title}</p>
              <p className="mt-1 text-xs text-on-surface-variant">{event.installment}</p>
              {event.reminder && (
                <p className="mt-1 text-xs text-on-surface-variant">
                  التذكير: {formatDatetime12hDisplay(event.reminder)}
                </p>
              )}
              {event.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{event.notes}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
