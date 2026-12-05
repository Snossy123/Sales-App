import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { ChatConversationSummary, ChatMessage } from '../../api/types'

export const conversationKey = (userId: number | undefined) => ['chat', userId, 'conversations'] as const

export function useConversations(userId: number | undefined, interval?: number) {
  return useQuery({
    queryKey: conversationKey(userId),
    enabled: userId !== undefined,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<{
        data: ChatConversationSummary[]
        unread_count: number
        notification_count?: number
        announcements_unread_count?: number
        can_publish_announcements?: boolean
      }>('/chat/conversations', { signal, skipGlobalLoader: true })
      return data
    },
    refetchInterval: interval,
    staleTime: 2000,
  })
}

export async function messageWindow(
  id: number,
  options: { mode: 'window' | 'shared'; before?: number; after?: number; q?: string },
  signal?: AbortSignal,
) {
  const { data } = await api.get<{ data: ChatMessage[]; has_more: boolean }>(
    `/chat/conversations/${id}/messages`,
    { params: options, signal, skipGlobalLoader: true },
  )
  return data
}

export async function downloadAttachment(message: ChatMessage) {
  const { data } = await api.get<Blob>(
    `/chat/conversations/${message.conversation_id}/messages/${message.id}/attachment`,
    { responseType: 'blob', skipGlobalLoader: true },
  )
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = message.attachment_name ?? 'attachment'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function messagePreview(message?: Pick<ChatMessage, 'body' | 'attachment_name'> | null) {
  return message?.body || message?.attachment_name || 'مرفق'
}

export function createMessageClientId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export async function copyMessage(body: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(body)
    return
  }
  const previouslyFocused = document.activeElement
  const input = document.createElement('textarea')
  input.value = body
  input.style.position = 'fixed'
  input.style.opacity = '0'
  document.body.append(input)
  input.select()
  try {
    if (!document.execCommand('copy')) throw new Error('Clipboard unavailable')
  } finally {
    input.remove()
    if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus()
  }
}

export function messageTime(value?: string) {
  return value ? new Date(value).toLocaleTimeString(document.documentElement.lang || 'ar', { hour: 'numeric', minute: '2-digit' }) : ''
}

export function messageDate(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (date.toDateString() === new Date().toDateString()) return 'اليوم'
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return 'أمس'
  return date.toLocaleDateString(document.documentElement.lang || 'ar', { day: 'numeric', month: 'short', year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })
}
