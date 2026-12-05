import { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../../components/Icon'
import {
  detectNewChatAlerts,
  getBrowserNotificationPermission,
  playNotificationSound,
  showBrowserNotification,
  type ChatAlertSnapshot,
} from '../../../lib/browserNotifications'
import { useAuthStore } from '../../../stores/authStore'
import { useNotificationPreferencesStore } from '../../../stores/notificationPreferencesStore'
import { messagePreview, useConversations } from '../chatApi'

export function ChatWidget() {
  const userId = useAuthStore((state) => state.user?.id)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const onMessagesPage = /^\/messages\/?$/.test(pathname)
  const conversationsQuery = useConversations(userId, onMessagesPage ? undefined : 10000)

  const snapshotRef = useRef<ChatAlertSnapshot | null>(null)
  const prevUserIdRef = useRef<number | undefined>(userId)

  const soundEnabled = useNotificationPreferencesStore((s) => s.soundEnabled)
  const browserNotificationsEnabled = useNotificationPreferencesStore(
    (s) => s.browserNotificationsEnabled,
  )

  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      snapshotRef.current = null
      prevUserIdRef.current = userId
    }
  }, [userId])

  useEffect(() => {
    const payload = conversationsQuery.data
    if (!payload) return

    const { alerts, nextSnapshot } = detectNewChatAlerts(
      payload.data ?? [],
      payload.announcements_unread_count ?? 0,
      snapshotRef.current,
      userId,
    )
    snapshotRef.current = nextSnapshot

    if (alerts.length === 0) return

    if (soundEnabled) {
      playNotificationSound('chat')
    }

    const isFocusedOnMessages =
      onMessagesPage &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      document.hasFocus()

    if (!isFocusedOnMessages && browserNotificationsEnabled && getBrowserNotificationPermission() === 'granted') {
      for (const alert of alerts.slice(0, 3)) {
        if (alert.kind === 'announcement') {
          showBrowserNotification({
            title: 'إعلان جديد',
            body: `لديك ${alert.announcementsAdded} إعلان جديد غير مقروء`,
            tag: 'chat-announcement',
            onClick: () => navigate('/messages'),
          })
          continue
        }

        const conv = alert.conversation
        if (!conv) continue
        const senderName = conv.other_user?.name || 'رسالة جديدة'
        showBrowserNotification({
          title: `رسالة من ${senderName}`,
          body: messagePreview(conv.last_message),
          tag: `chat-conv-${conv.id}`,
          onClick: () => navigate('/messages'),
        })
      }
    }
  }, [
    conversationsQuery.data,
    userId,
    onMessagesPage,
    soundEnabled,
    browserNotificationsEnabled,
    navigate,
  ])

  const unread = (conversationsQuery.data?.notification_count ?? conversationsQuery.data?.unread_count ?? 0)
    + (conversationsQuery.data?.announcements_unread_count ?? 0)

  return (
    <Link
      to="/messages"
      className="relative flex h-10 w-10 items-center justify-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container"
      title="الرسائل"
      aria-label={unread ? `الرسائل، ${unread} غير مقروءة` : 'الرسائل'}
    >
      <Icon name="chat" size={20} />
      {unread > 0 && (
        <span className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-on-primary">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </Link>
  )
}
