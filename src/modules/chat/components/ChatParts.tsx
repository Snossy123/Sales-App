import { useInfiniteQuery, useMutation } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { getErrorMessage } from '../../../api/client'
import type { ChatContact, ChatConversationSummary, ChatMessage } from '../../../api/types'
import { Icon } from '../../../components/Icon'
import { downloadAttachment, messageWindow } from '../chatApi'

export const fieldClass = 'min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus-visible:outline-2 focus-visible:outline-primary'
export const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50'
export const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-on-primary hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50'
export const panelClass = 'min-h-0 min-w-0 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest'

export function ChatIconButton({ icon, label, className = '', ...props }: ComponentProps<'button'> & { icon: string; label: string }) {
  return <button type="button" title={label} aria-label={label} className={`${actionClass} min-w-11 px-0 ${className}`} {...props}><Icon name={icon} size={21} /></button>
}

export function Avatar({ contact, large = false }: { contact?: ChatContact | null; large?: boolean }) {
  return (
    <span aria-hidden="true" className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-primary-fixed font-bold text-on-primary-fixed ${large ? 'size-16 text-xl' : 'size-10 text-sm'}`}>
      {contact?.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('') || '؟'}
      {contact?.photo_url && <img alt="" src={contact.photo_url} className="absolute inset-0 size-full object-cover" onError={(event) => { event.currentTarget.hidden = true }} />}
    </span>
  )
}

export function ChatSkeleton() {
  return <div aria-busy="true" aria-label="جارٍ التحميل" className="space-y-4 p-4">{[0, 1, 2].map((item) => <div key={item} className="h-12 rounded-xl bg-surface-container motion-safe:animate-pulse" />)}</div>
}

export function ChatError({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div role="alert" className="rounded-xl bg-error/10 p-3 text-sm text-error">{getErrorMessage(error)} {retry && <button type="button" className="underline" onClick={retry}>إعادة المحاولة</button>}</div>
}

const recordTypes: Record<string, string> = { customers: 'عميل', invoices: 'فاتورة', contracts: 'عقد', 'daily-reports': 'بيان يومي' }

function messageLinks(body: string) {
  const candidates = body.match(/https?:\/\/[^\s<>]+|\/(?:customers|invoices|contracts|daily-reports)\/\d+\b/g) ?? []
  return [...new Set(candidates.map((value) => value.replace(/[.,،;!?؟)\]]+$/, '')))].flatMap((value) => {
    if (value.startsWith('/')) return [{ value, internal: true }]
    try {
      const url = new URL(value)
      const internal = url.origin === window.location.origin && /^\/(customers|invoices|contracts|daily-reports)\/\d+$/.test(url.pathname)
      return url.username || url.password ? [] : [{ value: internal ? url.pathname : url.href, internal }]
    } catch {
      return []
    }
  })
}

export function MessageLinks({ body }: { body: string }) {
  return messageLinks(body).map(({ value, internal }) => {
    const [, category, id] = value.split('/')
    return internal
      ? <Link key={value} to={value} className="my-1 flex items-center gap-2 rounded-lg border border-current/25 px-3 py-2 underline"><Icon name="description" size={18} />{recordTypes[category]} #{id}<span className="ms-auto">فتح السجل</span></Link>
      : <a key={value} href={value} target="_blank" rel="noopener noreferrer" dir="ltr" className="my-1 block break-all underline">{value}</a>
  })
}

export function Attachment({ message }: { message: ChatMessage }) {
  const download = useMutation({ mutationFn: () => downloadAttachment(message) })
  return (
    <div>
      <button type="button" onClick={() => download.mutate()} disabled={download.isPending} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-low px-3 py-2 text-start text-on-surface hover:bg-surface-container">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon name={message.attachment_mime?.startsWith('image/') ? 'image' : 'description'} size={20} /></span>
        <span className="min-w-0 flex-1">
          <b className="block break-all text-sm" dir="auto">{message.attachment_name}</b>
          <span className="text-xs text-on-surface-variant">{message.attachment_size ? `${Math.max(1, Math.round(message.attachment_size / 1024))} KB` : ''}</span>
        </span>
        <Icon name={download.isPending ? 'hourglass_empty' : 'download'} size={20} />
      </button>
      {download.isError && <ChatError error={download.error} />}
    </div>
  )
}

export function ConversationDetails({ conversation, userId, onClose, onPreference, busy }: {
  conversation: ChatConversationSummary
  userId: number
  onClose: () => void
  onPreference: (patch: Partial<Pick<ChatConversationSummary, 'muted'>>) => void
  busy: boolean
}) {
  const contact = conversation.other_user
  const shared = useInfiniteQuery({
    queryKey: ['chat', userId, 'shared', conversation.id],
    queryFn: ({ pageParam, signal }) => messageWindow(conversation.id, { mode: 'shared', before: pageParam }, signal),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.has_more ? page.data[0]?.id : undefined,
    staleTime: 3000,
  })
  const messages = shared.data?.pages.flatMap((page) => [...page.data].reverse()) ?? []
  const files = messages.filter((message) => message.attachment_name)
  const links = messages.filter((message) => messageLinks(message.body).length)
  const details = [
    ['groups', 'القسم', contact?.department],
    ['mail', 'البريد الإلكتروني', contact?.email],
    ['call', 'الهاتف', contact?.phone],
    ['location_on', 'الفرع', contact?.branch],
  ]
  return (
    <div className="flex h-full min-h-0 flex-col text-on-surface">
      <div className="flex items-center justify-between px-4 pt-2"><h2 className="font-bold">تفاصيل المحادثة</h2><ChatIconButton icon="close" label="إغلاق التفاصيل" onClick={onClose} /></div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 pt-2">
        <div className="rounded-2xl bg-surface-container-low p-4">
          <div className="flex items-center gap-3">
            <Avatar contact={contact} large />
            <div className="min-w-0"><p className="break-words text-lg font-bold"><bdi>{contact?.name ?? 'محادثة'}</bdi></p><p className="text-sm text-on-surface-variant"><bdi>{contact?.job_title ?? contact?.department}</bdi></p></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {contact?.employee_id && <Link className={actionClass} to={`/hrm/employees/${contact.employee_id}`}><Icon name="badge" size={18} />عرض الملف</Link>}
            <button type="button" className={actionClass} disabled={busy} aria-pressed={!!conversation.muted} onClick={() => onPreference({ muted: !conversation.muted })}><Icon name={conversation.muted ? 'notifications_off' : 'notifications'} size={18} />{conversation.muted ? 'إلغاء الكتم' : 'كتم المحادثة'}</button>
          </div>
        </div>
        {details.some(([, , value]) => value) && <section className="border-t border-outline-variant pt-3">
          <h3 className="mb-2 font-bold">معلومات الموظف</h3>
          <dl className="divide-y divide-outline-variant/50">
            {details.map(([icon, label, value]) => value && <div key={label} className="flex items-start justify-between gap-2 py-2 text-sm"><dt className="flex shrink-0 items-center gap-1 text-on-surface-variant"><Icon name={icon ?? ''} size={17} />{label}</dt><dd dir="auto" className="min-w-0 break-words text-end">{value}</dd></div>)}
          </dl>
        </section>}
        <section className="space-y-2 border-t border-outline-variant pt-3">
          <h3 className="flex items-center gap-2 font-bold"><Icon name="attach_file" size={19} />المرفقات المشتركة</h3>
          {shared.isPending && <ChatSkeleton />}
          {shared.isError && <ChatError error={shared.error} retry={() => void shared.refetch()} />}
          {shared.isSuccess && !files.length && <p className="text-sm text-on-surface-variant">لا توجد مرفقات مشتركة.</p>}
          {files.map((message) => <Attachment key={message.id} message={message} />)}
          {links.length > 0 && <h3 className="pt-3 font-bold">الروابط المشتركة</h3>}
          {links.map((message) => <div key={message.id} className="text-sm text-primary"><MessageLinks body={message.body} /></div>)}
          {shared.hasNextPage && <button type="button" className={actionClass} disabled={shared.isFetchingNextPage} onClick={() => void shared.fetchNextPage()}>عرض المزيد</button>}
        </section>
      </div>
    </div>
  )
}
