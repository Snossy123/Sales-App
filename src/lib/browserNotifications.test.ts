import { describe, expect, it } from 'vitest'
import type { AppNotification, ChatConversationSummary } from '../api/types'
import {
  detectNewChatAlerts,
  detectNewSystemNotifications,
  getBrowserNotificationPermission,
  isBrowserNotificationSupported,
  type ChatAlertSnapshot,
} from './browserNotifications'

describe('detectNewSystemNotifications', () => {
  const sample = (id: string, readAt: string | null = null): AppNotification => ({
    id,
    title: `Title ${id}`,
    message: `Message ${id}`,
    read_at: readAt,
  })

  it('seeds seen IDs on initial fetch without returning alerts', () => {
    const result = detectNewSystemNotifications([sample('1'), sample('2', '2026-01-01')], null)
    expect(result.newUnread).toEqual([])
    expect(Array.from(result.nextSeenIds)).toEqual(['1', '2'])
  })

  it('returns only newly arrived unread notifications on subsequent fetches', () => {
    const first = detectNewSystemNotifications([sample('1')], null)
    const second = detectNewSystemNotifications(
      [sample('3'), sample('2', '2026-01-01'), sample('1')],
      first.nextSeenIds,
    )
    expect(second.newUnread.map((n) => n.id)).toEqual(['3'])
    expect(second.nextSeenIds.has('3')).toBe(true)
  })
})

describe('detectNewChatAlerts', () => {
  const makeConv = (
    id: number,
    unreadCount: number,
    overrides: Partial<ChatConversationSummary> = {},
  ): ChatConversationSummary => ({
    id,
    type: 'direct',
    unread_count: unreadCount,
    other_user: { id: id + 100, name: `User ${id}` },
    ...overrides,
  })

  it('seeds snapshot on initial fetch without returning alerts', () => {
    const result = detectNewChatAlerts([makeConv(1, 3)], 2, null, 1)
    expect(result.alerts).toEqual([])
    expect(result.nextSnapshot.unreadByConversation.get(1)).toBe(3)
    expect(result.nextSnapshot.announcementsUnread).toBe(2)
  })

  it('detects increased unread count for non-muted conversations and new announcements', () => {
    const initial: ChatAlertSnapshot = {
      unreadByConversation: new Map([
        [1, 1],
        [2, 0],
      ]),
      announcementsUnread: 0,
    }

    const result = detectNewChatAlerts(
      [
        makeConv(1, 2),
        makeConv(2, 3, { muted: true }),
        makeConv(3, 1, { last_message: { id: 10, conversation_id: 3, sender_id: 99, body: 'hi', created_at: '' } }),
      ],
      1,
      initial,
      1,
    )

    expect(result.alerts).toHaveLength(3)
    expect(result.alerts[0]?.kind).toBe('message')
    expect(result.alerts[0]?.conversation?.id).toBe(1)
    expect(result.alerts[1]?.kind).toBe('message')
    expect(result.alerts[1]?.conversation?.id).toBe(3)
    expect(result.alerts[2]?.kind).toBe('announcement')
    expect(result.alerts[2]?.announcementsAdded).toBe(1)
  })

  it('ignores unread increase when last message is from current user', () => {
    const initial: ChatAlertSnapshot = {
      unreadByConversation: new Map([[1, 0]]),
      announcementsUnread: 0,
    }

    const result = detectNewChatAlerts(
      [
        makeConv(1, 1, {
          last_message: { id: 11, conversation_id: 1, sender_id: 42, body: 'mine', created_at: '' },
        }),
      ],
      0,
      initial,
      42,
    )

    expect(result.alerts).toEqual([])
  })
})

describe('browser notification capability helpers', () => {
  it('safely reports unsupported when Notification API is absent', () => {
    if (!isBrowserNotificationSupported()) {
      expect(getBrowserNotificationPermission()).toBe('unsupported')
    } else {
      expect(['default', 'granted', 'denied']).toContain(getBrowserNotificationPermission())
    }
  })
})
