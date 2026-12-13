import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../../api/client'
import type { ChatContact, ChatConversationSummary } from '../../../api/types'
import { Icon } from '../../../components/Icon'
import { useAuthStore } from '../../../stores/authStore'
import { conversationKey, messageDate, messagePreview, messageTime, useConversations } from '../chatApi'
import { Avatar, ChatError, ChatSkeleton, ConversationDetails, actionClass, fieldClass, panelClass, primaryClass } from '../components/ChatParts'
import { ChatDialog } from '../components/ChatDialog'
import { AnnouncementsPanel } from '../components/AnnouncementsPanel'
import { ChatThread } from '../components/ChatThread'
import './messages.css'

type Filter = 'all' | 'unread' | 'favorite'
type WorkspaceLayout = 'single' | 'split' | 'wide'
const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'unread', label: 'غير مقروءة' },
  { id: 'favorite', label: 'المفضلة' },
]

function NewConversation({ onClose, onSelect, userId }: { onClose: () => void; onSelect: (id: number) => void; userId: number }) {
  const [needle, setNeedle] = useState('')
  const contacts = useQuery({
    queryKey: ['chat', userId, 'contacts'],
    queryFn: async ({ signal }) => {
      const { data } = await api.get<{ data: ChatContact[] }>('/chat/contacts', { signal, skipGlobalLoader: true })
      return data.data
    },
    staleTime: 60000,
  })
  const start = useMutation({
    mutationFn: async (recipient_user_id: number) => {
      const { data } = await api.post<{ id: number }>('/chat/conversations', { recipient_user_id }, { skipGlobalLoader: true })
      return data.id
    },
    onSuccess: onSelect,
  })
  const matches = contacts.data?.filter((contact) => `${contact.name} ${contact.email ?? ''}`.toLocaleLowerCase().includes(needle.trim().toLocaleLowerCase())) ?? []

  return <ChatDialog open onClose={onClose} title="محادثة جديدة">
    <div className="min-h-0 space-y-3 overflow-y-auto p-4">
      <input autoFocus aria-label="ابحث عن موظف" placeholder="ابحث بالاسم أو البريد الإلكتروني..." type="search" className={`${fieldClass} w-full`} value={needle} onChange={(event) => setNeedle(event.target.value)} />
      {contacts.isPending && <ChatSkeleton />}
      {contacts.isError && <ChatError error={contacts.error} retry={() => void contacts.refetch()} />}
      {start.isError && <ChatError error={start.error} />}
      {contacts.isSuccess && !matches.length && <p className="py-5 text-center text-sm text-on-surface-variant">لا يوجد موظفون مطابقون.</p>}
      <ul className="max-h-[50dvh] divide-y divide-outline-variant/50 overflow-y-auto">{matches.map((contact) => <li key={contact.id}>
        <button type="button" className={`${actionClass} w-full justify-start py-2 text-start`} disabled={start.isPending} onClick={() => start.mutate(contact.id)}>
          <Avatar contact={contact} /><span className="min-w-0 flex-1"><b dir="auto" className="block truncate">{contact.name}</b><small dir="auto" className="block truncate text-on-surface-variant">{contact.email}</small></span><Icon name="chat" size={18} />
        </button>
      </li>)}</ul>
    </div>
  </ChatDialog>
}

function MessagesWorkspace({ userId }: { userId: number }) {
  const [searchParams] = useSearchParams()
  const linkedConversationId = Number(searchParams.get('conversation')) || null
  const [selectedId, setSelectedId] = useState<number | null>(linkedConversationId)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [newOpen, setNewOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [announcements, setAnnouncements] = useState(false)
  const workspace = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<WorkspaceLayout>('single')
  const wide = layout === 'wide'
  const client = useQueryClient()
  const query = useConversations(userId, 3000)
  const selected = query.data?.data.find((item) => item.id === selectedId)

  useEffect(() => {
    const node = workspace.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      setLayout(width >= 1100 ? 'wide' : width >= 660 ? 'split' : 'single')
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const preference = useMutation({
    mutationFn: async ({ id, patch }: { id: number; patch: Partial<Pick<ChatConversationSummary, 'favorite' | 'pinned' | 'muted'>> }) => {
      await api.patch(`/chat/conversations/${id}/preferences`, patch, { skipGlobalLoader: true })
    },
    onSuccess: () => client.invalidateQueries({ queryKey: conversationKey(userId) }),
  })
  const details = selected && <ConversationDetails conversation={selected} userId={userId} busy={preference.isPending}
    onClose={() => setDetailsOpen(false)}
    onPreference={(patch) => preference.mutate({ id: selected.id, patch })} />
  const needle = search.trim().toLocaleLowerCase()
  const conversations = (query.data?.data ?? [])
    .filter((item) => {
      if (filter === 'unread' && !item.unread_count) return false
      if (filter === 'favorite' && !item.favorite) return false
      return `${item.other_user?.name ?? ''} ${item.other_user?.department ?? ''} ${item.last_message?.body ?? ''} ${item.last_message?.attachment_name ?? ''}`.toLocaleLowerCase().includes(needle)
    })
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)
      || (b.updated_at ?? '').localeCompare(a.updated_at ?? '') || b.id - a.id)

  function select(id: number) {
    preference.reset()
    setDetailsOpen(false)
    setSelectedId(id)
  }

  return (
    <div ref={workspace} className="chat-workspace flex h-full min-h-0 min-w-0 flex-col gap-3 text-on-surface">
      <header className="chat-title flex shrink-0 items-center gap-3 pb-1">
        <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><Icon name="forum" size={26} /></span>
        <div><h1 className="text-2xl font-bold sm:text-3xl">الرسائل</h1><p className="text-sm text-on-surface-variant">محادثات داخلية بين الموظفين</p></div>
      </header>
      <nav aria-label="أقسام الرسائل" className="flex shrink-0 flex-wrap gap-2">
        <button type="button" className={`${actionClass} ${!announcements ? 'bg-primary/12 text-primary' : ''}`} aria-pressed={!announcements} onClick={() => setAnnouncements(false)}>المحادثات</button>
        <button type="button" className={`${actionClass} ${announcements ? 'bg-primary/12 text-primary' : ''}`} aria-pressed={announcements} onClick={() => { setDetailsOpen(false); setAnnouncements(true) }}>
          <Icon name="campaign" size={20} />الإعلانات
          {!!query.data?.announcements_unread_count && <span className="rounded-full bg-primary px-2 text-xs text-on-primary" aria-label={`${query.data.announcements_unread_count} غير مقروءة`}>{query.data.announcements_unread_count}</span>}
        </button>
      </nav>
      {announcements && <AnnouncementsPanel userId={userId} canPublish={!!query.data?.can_publish_announcements} />}
      {!announcements && preference.isError && <ChatError error={preference.error} />}
      <div className={`chat-grid min-h-0 flex-1 gap-3 ${announcements ? 'hidden' : 'grid'}`} data-layout={layout} data-selected={selectedId !== null} data-details={!!selected && wide && detailsOpen}>
        <aside aria-label="المحادثات" className={`${panelClass} chat-list flex flex-col overflow-hidden`}>
          <div className="shrink-0 space-y-3 border-b border-outline-variant/65 p-3 sm:p-4">
            <button type="button" className={`${primaryClass} min-h-12 w-full`} onClick={() => setNewOpen(true)}><Icon name="add" size={23} />محادثة جديدة</button>
            <label className={`${fieldClass} flex items-center gap-2`}><Icon name="search" size={20} /><input aria-label="ابحث عن محادثة" type="search" className="w-full min-w-0 bg-transparent outline-none" placeholder="ابحث عن محادثة..." value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <div role="group" aria-label="تصفية المحادثات" className="grid grid-cols-[0.75fr_1.35fr_1fr] gap-1">
              {filters.map((entry) => <button key={entry.id} type="button" aria-pressed={filter === entry.id} onClick={() => setFilter(entry.id)} className={`${actionClass} gap-1 px-1 text-xs ${filter === entry.id ? 'bg-primary/12 text-primary' : ''}`}>
                {entry.label}{entry.id === 'favorite' && <Icon name="star" size={15} />}
                {entry.id === 'unread' && !!query.data?.unread_count && <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-on-primary">{query.data.unread_count}</span>}
              </button>)}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
            {query.isPending && <ChatSkeleton />}
            {query.isError && <ChatError error={query.error} retry={() => void query.refetch()} />}
            {query.isSuccess && !conversations.length && <div className="p-5 text-center text-sm text-on-surface-variant"><Icon name="forum" size={28} /><p className="mt-2">{needle || filter !== 'all' ? 'لا توجد محادثات مطابقة.' : 'لا توجد محادثات بعد.'}</p></div>}
            <ul className="divide-y divide-outline-variant/55">{conversations.map((item) => (
              <li key={item.id} className={`group relative rounded-xl ${item.id === selectedId ? 'bg-primary/12' : 'hover:bg-surface-container-low'}`}>
                <button type="button" onClick={() => select(item.id)} aria-current={item.id === selectedId ? 'true' : undefined} className="flex min-h-18 w-full items-center gap-2 rounded-xl px-2 py-2 text-start focus-visible:outline-2 focus-visible:outline-primary">
                  <Avatar contact={item.other_user} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1"><b dir="auto" className="truncate text-sm">{item.other_user?.name ?? 'محادثة'}</b>{item.pinned && <Icon name="push_pin" size={14} className="text-primary" />}{item.favorite && <Icon name="star" size={14} className="text-primary" />}</span>
                    {item.other_user?.department && <span className="block truncate text-[11px] text-on-surface-variant">{item.other_user.department}</span>}
                    <span dir="auto" className="block truncate text-xs text-on-surface-variant">{item.last_message ? messagePreview(item.last_message) : 'لا توجد رسائل بعد'}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-on-surface-variant">
                    <time dateTime={item.updated_at}>{messageDate(item.updated_at) === 'اليوم' ? messageTime(item.updated_at) : messageDate(item.updated_at)}</time>
                    {!!item.unread_count && <span className="rounded-full bg-primary px-2 py-0.5 font-semibold text-on-primary">{item.unread_count}</span>}
                  </span>
                </button>
              </li>
            ))}</ul>
          </div>
        </aside>

        <div className="chat-center flex min-h-0 min-w-0 flex-col gap-1">
          {selected ? <ChatThread key={selected.id} conversation={selected} userId={userId} detailsOpen={detailsOpen} visible={!announcements}
            onBack={() => { setDetailsOpen(false); setSelectedId(null) }} onDetails={() => setDetailsOpen((open) => !open)}
            preferenceBusy={preference.isPending} onPreference={(patch) => preference.mutate({ id: selected.id, patch })} />
          : <div className={`${panelClass} flex flex-1 items-center justify-center p-6 text-center`}>
            {selectedId && query.isFetching ? <ChatSkeleton /> : <div><span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Icon name="forum" size={29} /></span><h2 className="font-bold">{selectedId ? 'المحادثة غير متاحة' : 'الرسائل الداخلية'}</h2><p className="mt-1 text-sm text-on-surface-variant">اختر محادثة أو ابدأ محادثة جديدة.</p>{selectedId && <button type="button" className={actionClass} onClick={() => setSelectedId(null)}>العودة للمحادثات</button>}</div>}
          </div>}
        </div>

        {wide && detailsOpen && selected && <aside aria-label="تفاصيل المحادثة" className={`${panelClass} chat-details overflow-hidden`}>{details}</aside>}
      </div>
      {!wide && selected && detailsOpen && <ChatDialog drawer open title="تفاصيل المحادثة" onClose={() => setDetailsOpen(false)}>{details}</ChatDialog>}
      {newOpen && <NewConversation userId={userId} onClose={() => setNewOpen(false)} onSelect={(id) => { select(id); setNewOpen(false); void client.invalidateQueries({ queryKey: conversationKey(userId) }) }} />}
    </div>
  )
}

export function MessagesPage() {
  const userId = useAuthStore((state) => state.user?.id)
  return userId == null ? null : <MessagesWorkspace key={userId} userId={userId} />
}
