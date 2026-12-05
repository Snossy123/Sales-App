import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../../../api/client'
import type { ChatConversationSummary, ChatMessage } from '../../../api/types'
import { Icon } from '../../../components/Icon'
import { conversationKey, copyMessage, createMessageClientId, messageDate, messagePreview, messageTime, messageWindow } from '../chatApi'
import {
  Attachment, Avatar, ChatError, ChatIconButton, ChatSkeleton, MessageLinks,
  actionClass, fieldClass, panelClass, primaryClass,
} from './ChatParts'

const emojis = ['😀', '😊', '👍', '🙏', '🎉', '✅', '❤️', '👀', '🤝', '💡', '📌', '😂']

interface Outgoing {
  clientId: string
  body: string
  file: File | null
  reply: ChatMessage | null
}

export function ChatThread({ conversation, userId, detailsOpen, onDetails, onBack, onPreference, preferenceBusy, visible }: {
  conversation: ChatConversationSummary
  userId: number
  detailsOpen: boolean
  onDetails: () => void
  onBack: () => void
  onPreference: (patch: Partial<Pick<ChatConversationSummary, 'pinned' | 'favorite'>>) => void
  preferenceBusy: boolean
  visible: boolean
}) {
  const id = conversation.id
  const queryClient = useQueryClient()
  const history = useInfiniteQuery({
    queryKey: ['chat', userId, 'history', id],
    queryFn: ({ pageParam, signal }) => messageWindow(id, { mode: 'window', before: pageParam }, signal),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.has_more ? page.data[0]?.id : undefined,
    staleTime: Infinity,
  })
  const initial = history.data?.pages[0]?.data.at(-1)?.id ?? 0
  const deltaKey = ['chat', userId, 'new', id, initial] as const
  const delta = useQuery({
    queryKey: deltaKey,
    enabled: history.isSuccess && visible,
    queryFn: async ({ signal }) => {
      const cached = queryClient.getQueryData<ChatMessage[]>(deltaKey) ?? []
      let cursor = cached.at(-1)?.id ?? initial
      const incoming: ChatMessage[] = []
      let hasMore = true
      while (hasMore) {
        const page = await messageWindow(id, { mode: 'window', after: cursor }, signal)
        incoming.push(...page.data)
        const next = page.data.at(-1)?.id
        hasMore = !!next && next > cursor && page.has_more
        if (next) cursor = next
      }
      return incoming.length ? [...cached, ...incoming] : cached
    },
    refetchInterval: 3000,
  })
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [searchText, setSearchText] = useState('')
  const search = useInfiniteQuery({
    queryKey: ['chat', userId, 'search', id, searchText],
    enabled: visible && searchOpen && !!searchText,
    queryFn: ({ pageParam, signal }) => messageWindow(id, { mode: 'window', q: searchText, before: pageParam }, signal),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (page) => page.has_more ? page.data[0]?.id : undefined,
  })
  const [draft, setDraft] = useState('')
  const [reply, setReply] = useState<ChatMessage | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [notice, setNotice] = useState('')
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [outgoing, setOutgoing] = useState<Outgoing | null>(null)
  const [confirmed, setConfirmed] = useState<ChatMessage[]>([])
  const [nearBottom, setNearBottom] = useState(true)
  const [active, setActive] = useState(() => !document.hidden && document.hasFocus())
  const [unreadBoundary] = useState(() => ({
    count: conversation.unread_count,
    id: conversation.last_read_message_id,
    at: conversation.last_read_at,
  }))
  const scroller = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const moreMenu = useRef<HTMLDetailsElement>(null)
  const readThrough = useRef(0)
  const olderPosition = useRef<{ height: number; top: number } | null>(null)
  const pendingSend = useRef(false)
  const shouldFollow = useRef(true)

  const messageMap = new Map<number, ChatMessage>()
  for (const message of [...confirmed, ...(history.data?.pages.flatMap((page) => page.data) ?? []), ...(delta.data ?? [])]) {
    messageMap.set(message.id, message)
  }
  const messages = [...messageMap.values()].sort((a, b) => a.id - b.id)
  const latest = messages.at(-1)?.id ?? 0
  const searching = searchOpen && !!searchText
  const visibleMessages = searching
    ? search.data?.pages.flatMap((page) => [...page.data].reverse()) ?? []
    : messages
  const unreadId = unreadBoundary.count
    ? messages.find((message) => message.sender_id !== userId && (unreadBoundary.id != null
      ? message.id > unreadBoundary.id
      : !unreadBoundary.at || (message.created_at ?? '') > unreadBoundary.at))?.id
    : undefined

  const invalidateConversations = () => queryClient.invalidateQueries({ queryKey: conversationKey(userId) })
  const send = useMutation({
    mutationFn: async (payload: Outgoing) => {
      const fields = { body: payload.body, client_id: payload.clientId, reply_to_id: payload.reply?.id }
      let data: typeof fields | FormData = fields
      if (payload.file) {
        const form = new FormData()
        form.append('attachment', payload.file)
        for (const [key, value] of Object.entries(fields)) {
          if (value !== undefined) form.append(key, String(value))
        }
        data = form
      }
      const response = await api.post<ChatMessage>(`/chat/conversations/${id}/messages`, data, { skipGlobalLoader: true })
      return response.data
    },
    onSuccess: (message) => {
      setConfirmed((current) => [...current, message])
      setOutgoing(null)
      setDraft('')
      setReply(null)
      setFile(null)
      void queryClient.invalidateQueries({ queryKey: deltaKey })
      void queryClient.invalidateQueries({ queryKey: ['chat', userId, 'shared', id] })
      void invalidateConversations()
      composer.current?.focus()
    },
    onSettled: () => { pendingSend.current = false },
  })

  useEffect(() => {
    const update = () => setActive(!document.hidden && document.hasFocus())
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  useEffect(() => {
    if (!visible || !active || searching || !nearBottom || !latest || latest <= readThrough.current) return
    readThrough.current = latest
    void api.post(`/chat/conversations/${id}/read`, { message_id: latest }, { skipGlobalLoader: true })
      .then(() => queryClient.invalidateQueries({ queryKey: conversationKey(userId) }))
      .catch(() => { if (readThrough.current === latest) readThrough.current = 0 })
  }, [active, id, latest, nearBottom, queryClient, searching, userId, visible, conversation.unread_count, delta.dataUpdatedAt])

  useLayoutEffect(() => {
    const node = scroller.current
    if (!node || searching || !visible) return
    const position = olderPosition.current
    if (position && !history.isFetchingNextPage) {
      node.scrollTop = position.top + node.scrollHeight - position.height
      olderPosition.current = null
    } else if (!position && shouldFollow.current) {
      node.scrollTop = node.scrollHeight
    }
  }, [history.data, history.isFetchingNextPage, latest, outgoing, searching, visible])

  useLayoutEffect(() => {
    const input = composer.current
    if (!input) return
    input.style.height = 'auto'
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`
    input.style.overflowY = input.scrollHeight > 120 ? 'auto' : 'hidden'
  }, [draft])

  function submit() {
    if (pendingSend.current || (!draft.trim() && !file)) return
    const payload = outgoing ?? { clientId: createMessageClientId(), body: draft.trim(), file, reply }
    pendingSend.current = true
    shouldFollow.current = true
    setNearBottom(true)
    setOutgoing(payload)
    setNotice('')
    setEmojiOpen(false)
    send.mutate(payload)
  }

  function scrollDown() {
    const node = scroller.current
    if (node) node.scrollTop = node.scrollHeight
    shouldFollow.current = true
    setNearBottom(true)
  }

  const loadOlder = () => {
    const node = scroller.current
    if (node) olderPosition.current = { height: node.scrollHeight, top: node.scrollTop }
    void history.fetchNextPage()
  }

  function editDraft() {
    setOutgoing(null)
    send.reset()
  }

  return (
    <section aria-label="المحادثة" className={`${panelClass} chat-thread flex flex-col overflow-hidden`}>
      <header className="flex min-h-17 shrink-0 items-center gap-2 border-b border-outline-variant/70 px-3 py-2 sm:px-4">
        <ChatIconButton className="chat-back" icon="arrow_back" label="العودة للمحادثات" onClick={onBack} />
        <button type="button" className="grid size-11 shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-primary" onClick={onDetails}
          aria-label={`تفاصيل ${conversation.other_user?.name ?? 'المحادثة'}`} aria-expanded={detailsOpen} title="تفاصيل المحادثة">
          <Avatar contact={conversation.other_user} />
        </button>
        <div className="min-w-0 flex-1"><h2 className="truncate font-bold"><bdi>{conversation.other_user?.name ?? 'محادثة'}</bdi></h2><p className="truncate text-xs text-on-surface-variant"><bdi>{conversation.other_user?.job_title ?? conversation.other_user?.department}</bdi></p></div>
        <ChatIconButton icon="search" label="بحث في المحادثة" aria-pressed={searchOpen} onClick={() => { setSearchOpen(!searchOpen); if (searchOpen) setSearchText('') }} />
        <ChatIconButton icon="info" label="تفاصيل المحادثة" aria-expanded={detailsOpen} onClick={onDetails} />
        <details ref={moreMenu} className="relative shrink-0" onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
        }} onKeyDown={(event) => {
          if (event.key === 'Escape' && moreMenu.current) {
            moreMenu.current.open = false
            moreMenu.current.querySelector('summary')?.focus()
          }
        }}>
          <summary className={`${actionClass} min-w-11 list-none px-0 [&::-webkit-details-marker]:hidden`} aria-label="خيارات المحادثة" title="خيارات المحادثة"><Icon name="more_vert" size={21} /></summary>
          <div className="absolute end-0 top-full z-20 mt-1 grid min-w-44 rounded-xl border border-outline-variant bg-surface-container-lowest p-1 shadow-md">
            <button type="button" className={`${actionClass} justify-start whitespace-nowrap`} aria-pressed={!!conversation.pinned} disabled={preferenceBusy} onClick={() => onPreference({ pinned: !conversation.pinned })}><Icon name="push_pin" size={18} />{conversation.pinned ? 'إلغاء التثبيت' : 'تثبيت المحادثة'}</button>
            <button type="button" className={`${actionClass} justify-start whitespace-nowrap`} aria-pressed={!!conversation.favorite} disabled={preferenceBusy} onClick={() => onPreference({ favorite: !conversation.favorite })}><Icon name="star" size={18} />{conversation.favorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}</button>
          </div>
        </details>
      </header>
      {searchOpen && <form role="search" className="flex shrink-0 gap-2 border-b border-outline-variant p-2" onSubmit={(event) => { event.preventDefault(); setSearchText(searchInput.trim()) }}>
        <input autoFocus type="search" maxLength={200} aria-label="بحث في الرسائل" placeholder="ابحث في الرسائل..." className={`${fieldClass} flex-1`} value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        <button className={actionClass}>بحث</button>
      </form>}

      <div className="relative flex min-h-0 flex-1 flex-col bg-surface-container-low/60">
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4" onScroll={(event) => {
          const node = event.currentTarget
          const bottom = node.scrollHeight - node.scrollTop - node.clientHeight < 64
          shouldFollow.current = bottom
          setNearBottom(bottom)
        }}>
          {(searching ? search.isPending : history.isPending) && <ChatSkeleton />}
          {(searching ? search.isError : history.isError) && <ChatError error={searching ? search.error : history.error} retry={() => void (searching ? search.refetch() : history.refetch())} />}
          {delta.isError && !searching && <ChatError error={delta.error} retry={() => void delta.refetch()} />}
          {history.isSuccess && !searching && !messages.length && !outgoing && <p className="mt-8 text-center text-sm text-on-surface-variant">ابدأ المحادثة برسالة.</p>}
          {searching && search.isSuccess && !visibleMessages.length && <p className="mt-8 text-center text-sm text-on-surface-variant">لا توجد رسائل مطابقة.</p>}
          {!searching && history.hasNextPage && <div className="mb-3 text-center"><button type="button" className={actionClass} disabled={history.isFetchingNextPage} onClick={loadOlder}>{history.isFetchingNextPage ? 'جارٍ التحميل...' : 'تحميل الرسائل الأقدم'}</button></div>}
          <ol className="space-y-1">
            {visibleMessages.map((message, index) => {
              const previous = visibleMessages[index - 1]
              const day = messageDate(message.created_at)
              const newDay = !!day && day !== messageDate(previous?.created_at)
              const mine = message.sender_id === userId
              const grouped = !searching && !newDay && message.id !== unreadId && previous?.sender_id === message.sender_id
              const read = conversation.other_last_read_message_id != null
                ? message.id <= conversation.other_last_read_message_id
                : !!(message.created_at && conversation.other_last_read_at && message.created_at <= conversation.other_last_read_at)
              return <li key={message.id}>
                {newDay && <div className="my-3 text-center"><span className="rounded-full bg-surface-container-high px-3 py-1 text-xs text-on-surface-variant">{day}</span></div>}
                {!searching && message.id === unreadId && <div className="my-3 flex items-center gap-2 text-xs font-semibold text-primary before:h-px before:flex-1 before:bg-primary/25 after:h-px after:flex-1 after:bg-primary/25">رسائل غير مقروءة</div>}
                <div className={`flex items-start gap-2 ${mine ? 'justify-end' : 'justify-start'} ${grouped ? '' : 'pt-2'}`}>
                  {!mine && <div className="w-10 shrink-0">{!grouped && <Avatar contact={conversation.other_user} />}</div>}
                  <div className="min-w-0 max-w-[85%] sm:max-w-[78%]">
                    <div className={`rounded-2xl px-3 py-2 text-sm ${mine ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface'}`}>
                      {message.reply_to && <blockquote className="mb-2 rounded-md border-s-2 border-current/40 bg-black/5 px-2 py-1 text-xs"><strong>{message.reply_to.sender?.name}</strong><p className="truncate" dir="auto">{messagePreview(message.reply_to)}</p></blockquote>}
                      {message.body && <p dir="auto" className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</p>}
                      {message.attachment_name && <Attachment message={message} />}
                      <MessageLinks body={message.body} />
                    </div>
                    <div className="flex min-h-8 items-center gap-1 text-xs text-on-surface-variant">
                      <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
                      {mine && <span aria-label={read ? 'مقروءة' : 'أُرسلت'} title={read ? 'مقروءة' : 'أُرسلت'} className={read ? 'text-primary' : ''}><Icon name={read ? 'done_all' : 'check'} size={16} /></span>}
                      <div className="ms-auto flex">
                        <button type="button" title="رد" aria-label="رد" className="grid size-8 place-items-center rounded hover:bg-surface-container-high focus-visible:outline-primary" onClick={() => { editDraft(); setReply(message); composer.current?.focus() }}><Icon name="reply" size={17} /></button>
                        {message.body && <button type="button" title="نسخ الرسالة" aria-label="نسخ الرسالة" className="grid size-8 place-items-center rounded hover:bg-surface-container-high focus-visible:outline-primary" onClick={() => { void copyMessage(message.body).then(() => setNotice('تم نسخ الرسالة.')).catch(() => setNotice('تعذر نسخ الرسالة.')) }}><Icon name="content_copy" size={15} /></button>}
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            })}
          </ol>
          {searching && search.hasNextPage && <button type="button" className={actionClass} disabled={search.isFetchingNextPage} onClick={() => void search.fetchNextPage()}>نتائج أقدم</button>}
          {!searching && outgoing && !messages.some((message) => message.client_id === outgoing.clientId) && <div className="mt-2 flex justify-end"><div className="max-w-[78%] rounded-2xl bg-primary/15 px-3 py-2 text-sm"><p dir="auto" className="whitespace-pre-wrap break-words">{outgoing.body || outgoing.file?.name}</p><span className={send.isError ? 'text-error' : 'text-on-surface-variant'}>{send.isError ? 'تعذر الإرسال' : 'جارٍ الإرسال...'}</span></div></div>}
        </div>
        {!nearBottom && !searching && <ChatIconButton icon="arrow_downward" label="انتقل إلى أحدث رسالة" className="absolute bottom-3 end-4 rounded-full border border-outline-variant bg-surface-container-lowest shadow-sm" onClick={scrollDown} />}
      </div>

      <form className="shrink-0 space-y-2 border-t border-outline-variant/70 p-2 sm:p-3" onSubmit={(event) => { event.preventDefault(); submit() }}>
        {reply && <div className="flex items-center gap-2 rounded-xl border-s-2 border-primary bg-surface-container-low px-3"><div className="min-w-0 flex-1 text-xs"><b>رد على {reply.sender?.name}</b><p dir="auto" className="truncate">{messagePreview(reply)}</p></div><ChatIconButton icon="close" label="إلغاء الرد" disabled={send.isPending} onClick={() => { editDraft(); setReply(null) }} /></div>}
        {file && <div className="flex items-center gap-2 rounded-xl bg-surface-container-low px-3 text-sm"><Icon name="attach_file" size={19} /><span dir="auto" className="min-w-0 flex-1 truncate">{file.name}</span><ChatIconButton icon="close" label="إزالة المرفق" disabled={send.isPending} onClick={() => { editDraft(); setFile(null) }} /></div>}
        {send.isError && <ChatError error={send.error} retry={submit} />}
        {notice && <p role="status" className="px-2 text-xs text-on-surface-variant">{notice}</p>}
        <div className="relative flex items-end gap-1 rounded-2xl bg-surface-container-low p-1 sm:gap-2">
          <textarea ref={composer} rows={1} dir="auto" maxLength={5000} aria-label="نص الرسالة" placeholder="اكتب رسالة…" className={`${fieldClass} chat-composer min-h-11 flex-1 resize-none`} value={draft} readOnly={send.isPending}
            onChange={(event) => { editDraft(); setDraft(event.target.value) }} onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit() }
          }} />
          <ChatIconButton icon="sentiment_satisfied" label="إيموجي" aria-expanded={emojiOpen} disabled={send.isPending} onClick={() => setEmojiOpen(!emojiOpen)} />
          {emojiOpen && <div className="absolute bottom-full end-0 z-10 mb-1 grid grid-cols-6 rounded-xl border border-outline-variant bg-surface-container-lowest p-1 shadow-sm" onKeyDown={(event) => { if (event.key === 'Escape') { setEmojiOpen(false); composer.current?.focus() } }}>
            {emojis.map((emoji) => <button type="button" key={emoji} className="size-11 rounded-lg hover:bg-surface-container" onClick={() => { editDraft(); setDraft((value) => `${value}${emoji}`.slice(0, 5000)); setEmojiOpen(false); composer.current?.focus() }}>{emoji}</button>)}
          </div>}
          <input ref={fileInput} type="file" hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.docx,.xlsx,.pptx" onChange={(event) => {
            const selected = event.target.files?.[0]
            event.target.value = ''
            if (!selected) return
            if (selected.size > 10 * 1024 * 1024) { setNotice('الحد الأقصى للمرفق 10 ميغابايت.'); return }
            editDraft(); setNotice(''); setFile(selected)
          }} />
          <ChatIconButton icon="attach_file" label="إرفاق ملف" disabled={send.isPending} onClick={() => fileInput.current?.click()} />
          <button aria-label="إرسال الرسالة" title="إرسال" disabled={send.isPending || (!draft.trim() && !file)} className={`${primaryClass} min-w-11 px-0`}><Icon name="send" size={21} /></button>
        </div>
      </form>
    </section>
  )
}
