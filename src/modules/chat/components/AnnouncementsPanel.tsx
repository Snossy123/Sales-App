import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../../api/client'
import type { PaginatedResponse } from '../../../api/types'
import { Icon } from '../../../components/Icon'
import { conversationKey, createMessageClientId } from '../chatApi'
import { ChatDialog } from './ChatDialog'
import { actionClass, ChatError, ChatSkeleton, fieldClass, panelClass, primaryClass } from './ChatParts'

type Audience = 'all' | 'branches' | 'employees'
type Box = 'inbox' | 'sent'
type Option = { id: number; name: string; name_ar?: string; email?: string }
type Announcement = {
  id: number
  title: string
  sender_name: string
  created_at: string
  opened_at?: string | null
  recipient_count?: number
  opened_count?: number
}

const audienceLabels: Record<Audience, string> = {
  all: 'الكل داخل نطاقي',
  branches: 'فروع محددة',
  employees: 'موظفون محددون',
}
const announcementsKey = (userId: number) => ['chat', userId, 'announcements'] as const
const announcementDate = (value: string) => new Date(value).toLocaleString(document.documentElement.lang || 'ar', {
  dateStyle: 'medium', timeStyle: 'short',
})

function RecipientPicker({ kind, userId, selected, onSelect }: {
  kind: Exclude<Audience, 'all'>; userId: number; selected: Option[]; onSelect: (next: Option[]) => void
}) {
  const [search, setSearch] = useState('')
  const query = useInfiniteQuery({
    queryKey: [...announcementsKey(userId), 'options', kind, search.trim()],
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await api.get<PaginatedResponse<Option>>('/chat/announcements/options', {
        params: { kind, q: search.trim(), page: pageParam }, signal, skipGlobalLoader: true,
      })
      return data
    },
    initialPageParam: 1,
    getNextPageParam: (page) => page.current_page < page.last_page ? page.current_page + 1 : undefined,
    staleTime: 20000,
  })
  const entries = query.data?.pages.flatMap((page) => page.data) ?? []

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-semibold">{kind === 'branches' ? 'اختر الفروع' : 'اختر الموظفين'}</legend>
      <input type="search" maxLength={100} className={`${fieldClass} w-full`}
        aria-label="البحث في الجمهور" placeholder={kind === 'branches' ? 'ابحث باسم الفرع…' : 'ابحث بالاسم أو البريد…'}
        value={search} onChange={(event) => setSearch(event.target.value)} />
      {!!selected.length && <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto" aria-label="الجمهور المحدد">
        {selected.map((option) => <button key={option.id} type="button" className={`${actionClass} max-w-full bg-primary/10 text-primary`}
          aria-label={`إزالة ${option.name_ar || option.name}`} onClick={() => onSelect(selected.filter((item) => item.id !== option.id))}>
          <bdi className="truncate">{option.name_ar || option.name}</bdi><Icon name="close" size={16} />
        </button>)}
      </div>}
      <div className="max-h-48 overflow-y-auto rounded-xl border border-outline-variant">
        {query.isPending && <ChatSkeleton />}
        {query.isError && <ChatError error={query.error} retry={() => void query.refetch()} />}
        {query.isSuccess && !entries.length && <p className="p-3 text-sm text-on-surface-variant">لا توجد نتائج ضمن نطاقك.</p>}
        <ul className="divide-y divide-outline-variant/60">
          {entries.map((option) => {
            const checked = selected.some((item) => item.id === option.id)
            return <li key={option.id}>
              <label className="flex min-h-11 items-center gap-2 px-3 py-1.5 hover:bg-surface-container-low">
                <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={checked} disabled={!checked && selected.length >= 500}
                  onChange={() => onSelect(checked ? selected.filter((item) => item.id !== option.id) : [...selected, option])} />
                <span className="min-w-0"><bdi className="block break-words text-sm">{option.name_ar || option.name}</bdi>
                  {option.email && <bdi className="block break-all text-xs text-on-surface-variant">{option.email}</bdi>}</span>
              </label>
            </li>
          })}
        </ul>
        {query.hasNextPage && <button type="button" className={`${actionClass} w-full`} disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>تحميل المزيد</button>}
      </div>
    </fieldset>
  )
}

function AnnouncementComposer({ userId, onClose, onPublished }: {
  userId: number; onClose: () => void; onPublished: (item: Announcement) => void
}) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState<Audience>('all')
  const [selected, setSelected] = useState<Option[]>([])
  const [confirmedCount, setConfirmedCount] = useState<number | null>(null)
  const [clientId, setClientId] = useState(createMessageClientId)
  const audiencePayload = audience === 'all' ? { audience } : { audience, ids: selected.map((option) => option.id) }

  const preview = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<{ recipient_count: number }>('/chat/announcements/preview', audiencePayload, { skipGlobalLoader: true })
      return data.recipient_count
    },
    onSuccess: setConfirmedCount,
  })
  const publish = useMutation({
    mutationFn: async (count: number) => {
      const { data } = await api.post<Announcement>('/chat/announcements', {
        ...audiencePayload,
        title: title.trim(),
        body: body.trim(),
        confirmed_count: count,
        client_id: clientId,
      }, { skipGlobalLoader: true })
      return data
    },
    onSuccess: onPublished,
  })
  const busy = preview.isPending || publish.isPending

  return (
    <ChatDialog open title="إعلان جديد" onClose={onClose} busy={busy}>
      <form className="min-h-0 space-y-4 overflow-y-auto p-4" onSubmit={(event) => {
        event.preventDefault()
        if (busy) return
        if (confirmedCount === null) preview.mutate()
        else if (confirmedCount > 0) publish.mutate(confirmedCount)
      }}>
        {confirmedCount === null ? <>
          <label className="block space-y-1 text-sm font-semibold">
            <span>عنوان الإعلان</span>
            <input required dir="auto" maxLength={160} className={`${fieldClass} block w-full`} value={title} disabled={busy}
              onChange={(event) => { setTitle(event.target.value); setClientId(createMessageClientId()) }} />
          </label>
          <label className="block space-y-1 text-sm font-semibold">
            <span>نص الإعلان</span>
            <textarea required dir="auto" maxLength={5000} rows={4} className={`${fieldClass} block w-full resize-y`} value={body} disabled={busy}
              onChange={(event) => { setBody(event.target.value); setClientId(createMessageClientId()) }} />
          </label>
          <label className="block space-y-1 text-sm font-semibold">
            <span>الجمهور</span>
            <select className={`${fieldClass} block w-full`} value={audience} disabled={busy}
              onChange={(event) => { setAudience(event.target.value as Audience); setSelected([]); setClientId(createMessageClientId()) }}>
              {Object.entries(audienceLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {audience !== 'all' && <fieldset disabled={busy}>
            <RecipientPicker key={audience} kind={audience} userId={userId} selected={selected}
              onSelect={(next) => { setSelected(next); setClientId(createMessageClientId()) }} />
          </fieldset>}
          {preview.isError && <ChatError error={preview.error} />}
          <button className={`${primaryClass} w-full`} disabled={busy || !title.trim() || !body.trim() || (audience !== 'all' && !selected.length)}>
            {preview.isPending ? 'جارٍ حساب الجمهور…' : 'معاينة قبل النشر'}
          </button>
        </> : <>
          <div className="rounded-xl bg-surface-container-low p-3">
            <h3 className="break-words font-bold"><bdi>{title.trim()}</bdi></h3>
            <p dir="auto" className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{body.trim()}</p>
          </div>
          <p role="status" className="text-sm">{confirmedCount
            ? `سيصل الإعلان إلى ${confirmedCount} من الموظفين فور تأكيد النشر.`
            : 'لا يوجد موظفون مطابقون لهذا الجمهور.'}</p>
          {publish.isError && <ChatError error={publish.error} />}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={actionClass} disabled={busy} onClick={() => { setConfirmedCount(null); publish.reset() }}>رجوع للمعاينة</button>
            <button className={`${primaryClass} flex-1`} disabled={busy || confirmedCount === 0}>{publish.isPending ? 'جارٍ النشر…' : 'تأكيد النشر'}</button>
          </div>
        </>}
      </form>
    </ChatDialog>
  )
}

export function AnnouncementsPanel({ userId, canPublish }: { userId: number; canPublish: boolean }) {
  const client = useQueryClient()
  const [box, setBox] = useState<Box>('inbox')
  const [composing, setComposing] = useState(false)
  const [viewing, setViewing] = useState<Announcement | null>(null)
  const [notice, setNotice] = useState('')
  const list = useInfiniteQuery({
    queryKey: [...announcementsKey(userId), box],
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await api.get<PaginatedResponse<Announcement>>('/chat/announcements', {
        params: { box, page: pageParam }, signal, skipGlobalLoader: true,
      })
      return data
    },
    initialPageParam: 1,
    getNextPageParam: (page) => page.current_page < page.last_page ? page.current_page + 1 : undefined,
    refetchInterval: 3000,
  })
  const refresh = () => {
    void client.invalidateQueries({ queryKey: announcementsKey(userId) })
    void client.invalidateQueries({ queryKey: conversationKey(userId) })
  }
  const open = useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.post<Announcement & { body: string }>(`/chat/announcements/${id}/open`, undefined, { skipGlobalLoader: true })
      return data
    },
    onSuccess: refresh,
  })
  const entries = list.data?.pages.flatMap((page) => page.data) ?? []

  return (
    <section aria-label="الإعلانات" className={`${panelClass} flex min-h-0 flex-1 flex-col overflow-hidden`}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-3 py-2 sm:px-4">
        <div role="group" aria-label="قوائم الإعلانات" className="flex flex-wrap gap-1">
          <button type="button" className={`${actionClass} ${box === 'inbox' ? 'bg-primary/12 text-primary' : ''}`} aria-pressed={box === 'inbox'} onClick={() => setBox('inbox')}>الواردة</button>
          <button type="button" className={`${actionClass} ${box === 'sent' ? 'bg-primary/12 text-primary' : ''}`} aria-pressed={box === 'sent'} onClick={() => setBox('sent')}>المرسلة</button>
        </div>
        {canPublish && <button type="button" className={primaryClass} onClick={() => { setNotice(''); setComposing(true) }}><Icon name="add" size={20} />إعلان جديد</button>}
      </header>
      {notice && <p role="status" className="m-3 rounded-xl bg-primary/10 p-3 text-sm font-semibold text-primary">{notice}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {list.isPending && <ChatSkeleton />}
        {list.isError && <ChatError error={list.error} retry={() => void list.refetch()} />}
        {list.isSuccess && !entries.length && <p className="py-8 text-center text-sm text-on-surface-variant">{box === 'inbox' ? 'لا توجد إعلانات واردة.' : 'لا توجد إعلانات مرسلة.'}</p>}
        <ul className="space-y-2">
          {entries.map((item) => <li key={item.id}>
            <button type="button" className={`flex min-h-14 w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant p-3 text-start focus-visible:outline-2 focus-visible:outline-primary ${box === 'inbox' && !item.opened_at ? 'bg-primary/8' : 'hover:bg-surface-container-low'}`}
              onClick={() => { setViewing(item); open.mutate(item.id) }}>
              <span className="min-w-0 flex-1">
                <bdi className="block break-words font-bold">{item.title}</bdi>
                <span className="text-xs text-on-surface-variant"><bdi>{item.sender_name}</bdi> · <time dateTime={item.created_at}>{announcementDate(item.created_at)}</time></span>
              </span>
              {box === 'inbox' && !item.opened_at && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-on-primary">غير مقروء</span>}
              {box === 'sent' && <span className="rounded-full bg-surface-container px-2 py-1 text-xs">قرأه {item.opened_count} من {item.recipient_count}</span>}
            </button>
          </li>)}
        </ul>
        {list.hasNextPage && <button type="button" className={actionClass} disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>تحميل المزيد</button>}
      </div>
      {composing && canPublish && <AnnouncementComposer userId={userId} onClose={() => setComposing(false)} onPublished={(item) => {
        setComposing(false)
        setNotice(`تم نشر الإعلان لـ ${item.recipient_count} من الموظفين.`)
        setBox('sent')
        refresh()
      }} />}
      {viewing && <ChatDialog open title="تفاصيل الإعلان" onClose={() => { setViewing(null); open.reset() }}>
        <div className="min-h-0 space-y-3 overflow-y-auto p-4">
          <h3 className="break-words text-lg font-bold"><bdi>{viewing.title}</bdi></h3>
          <p className="text-sm text-on-surface-variant"><bdi>{viewing.sender_name}</bdi> · <time dateTime={viewing.created_at}>{announcementDate(viewing.created_at)}</time></p>
          {open.isPending && <ChatSkeleton />}
          {open.isError && <ChatError error={open.error} retry={() => open.mutate(viewing.id)} />}
          {open.data?.id === viewing.id && <p dir="auto" className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{open.data.body}</p>}
        </div>
      </ChatDialog>}
    </section>
  )
}
