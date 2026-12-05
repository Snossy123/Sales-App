import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../../components/Icon'
import { useAuthStore } from '../../../stores/authStore'
import { useConversations } from '../chatApi'

export function ChatWidget() {
  const userId = useAuthStore((state) => state.user?.id)
  const { pathname } = useLocation()
  const conversationsQuery = useConversations(userId, /^\/messages\/?$/.test(pathname) ? undefined : 10000)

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
