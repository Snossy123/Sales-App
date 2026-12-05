import type { AppNotification, ChatConversationSummary } from '../api/types'

export type NotificationSoundKind = 'notification' | 'chat'
export type BrowserNotificationPermissionState = NotificationPermission | 'unsupported'

let sharedAudioContext: AudioContext | null = null

function getAudioContextConstructor(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined
  const win = window as Window & {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }
  return win.AudioContext ?? win.webkitAudioContext
}

function getOrCreateAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor()
  if (!Ctor) return null
  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    sharedAudioContext = new Ctor()
  }
  return sharedAudioContext
}

/** Unlock the shared Web Audio API context on first user interaction. */
export function unlockAudioContext(): void {
  const ctx = getOrCreateAudioContext()
  if (!ctx || ctx.state !== 'suspended') return
  void ctx.resume().catch(() => {})
}

/** Play a subtle two-tone chime via Web Audio API without external audio files. */
export function playNotificationSound(kind: NotificationSoundKind = 'notification'): boolean {
  const ctx = getOrCreateAudioContext()
  if (!ctx) return false

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }

  try {
    const now = ctx.currentTime
    const tones = kind === 'chat' ? [523.25, 659.25] : [587.33, 880]

    tones.forEach((frequency, index) => {
      const start = now + index * 0.11
      const duration = index === 0 ? 0.14 : 0.22
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()

      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(frequency, start)

      gain.gain.setValueAtTime(0.001, start)
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration)

      oscillator.connect(gain)
      gain.connect(ctx.destination)

      oscillator.start(start)
      oscillator.stop(start + duration + 0.01)
    })

    return true
  } catch {
    return false
  }
}

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function getBrowserNotificationPermission(): BrowserNotificationPermissionState {
  if (!isBrowserNotificationSupported()) return 'unsupported'
  return window.Notification.permission
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermissionState> {
  if (!isBrowserNotificationSupported()) return 'unsupported'
  try {
    return await window.Notification.requestPermission()
  } catch {
    return window.Notification.permission
  }
}

export interface BrowserNotificationOptions {
  title: string
  body?: string
  tag?: string
  onClick?: () => void
}

/** Display a native browser notification when supported and granted. */
export function showBrowserNotification({
  title,
  body,
  tag,
  onClick,
}: BrowserNotificationOptions): Notification | null {
  if (!isBrowserNotificationSupported() || window.Notification.permission !== 'granted') {
    return null
  }

  try {
    const notification = new window.Notification(title, {
      body,
      icon: '/favicon.svg',
      dir: 'rtl',
      lang: 'ar',
      tag,
    })

    notification.onclick = () => {
      if (typeof window.focus === 'function') {
        window.focus()
      }
      notification.close()
      onClick?.()
    }

    return notification
  } catch {
    return null
  }
}

/**
 * Identify newly arrived unread system notifications compared to previously seen IDs.
 * On the initial fetch (`seenIds === null`), seeds the set without triggering alerts.
 */
export function detectNewSystemNotifications(
  notifications: AppNotification[],
  seenIds: Set<string> | null,
): { newUnread: AppNotification[]; nextSeenIds: Set<string> } {
  const nextSeenIds = new Set(notifications.map((n) => n.id))
  if (seenIds === null) {
    return { newUnread: [], nextSeenIds }
  }

  const newUnread = notifications.filter((n) => !n.read_at && !seenIds.has(n.id))
  return { newUnread, nextSeenIds }
}

export interface ChatAlertSnapshot {
  unreadByConversation: Map<number, number>
  announcementsUnread: number
}

export interface DetectedChatAlert {
  kind: 'message' | 'announcement'
  conversation?: ChatConversationSummary
  announcementsAdded: number
}

/**
 * Identify newly arrived unread chat messages or announcements since the last poll.
 * On the initial fetch (`previous === null`), seeds the snapshot without triggering alerts.
 */
export function detectNewChatAlerts(
  conversations: ChatConversationSummary[],
  announcementsUnread: number,
  previous: ChatAlertSnapshot | null,
  currentUserId?: number,
): { alerts: DetectedChatAlert[]; nextSnapshot: ChatAlertSnapshot } {
  const nextUnread = new Map<number, number>()
  for (const conv of conversations) {
    nextUnread.set(conv.id, conv.unread_count ?? 0)
  }

  const nextSnapshot: ChatAlertSnapshot = {
    unreadByConversation: nextUnread,
    announcementsUnread,
  }

  if (previous === null) {
    return { alerts: [], nextSnapshot }
  }

  const alerts: DetectedChatAlert[] = []

  for (const conv of conversations) {
    if (conv.muted) continue
    const prevCount = previous.unreadByConversation.get(conv.id) ?? 0
    const currCount = conv.unread_count ?? 0
    const isOwnLastMessage =
      currentUserId !== undefined && conv.last_message?.sender_id === currentUserId

    if (currCount > prevCount && !isOwnLastMessage) {
      alerts.push({
        kind: 'message',
        conversation: conv,
        announcementsAdded: 0,
      })
    }
  }

  if (announcementsUnread > previous.announcementsUnread) {
    alerts.push({
      kind: 'announcement',
      announcementsAdded: announcementsUnread - previous.announcementsUnread,
    })
  }

  return { alerts, nextSnapshot }
}
