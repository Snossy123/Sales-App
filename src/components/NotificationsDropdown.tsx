import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import type { AppNotification } from '../api/types'
import {
  isBrowserNotificationSupported,
  type BrowserNotificationPermissionState,
} from '../lib/browserNotifications'
import {
  formatRelativeNotificationTime,
  getNotificationVisual,
  notificationHref,
} from '../lib/notificationMeta'

interface NotificationsDropdownProps {
  open: boolean
  onToggle: () => void
  onClose: () => void
  notifications: AppNotification[]
  unreadCount: number
  isLoading: boolean
  isError: boolean
  soundEnabled: boolean
  onToggleSound: () => void
  browserNotificationsEnabled: boolean
  notificationPermission: BrowserNotificationPermissionState
  onEnableBrowserNotifications: () => void
  onToggleBrowserNotifications: () => void
  onMarkRead: (id: string) => void
  onMarkAllRead: () => void
  isMarkingAllRead?: boolean
}

export function NotificationsDropdown({
  open,
  onToggle,
  onClose,
  notifications,
  unreadCount,
  isLoading,
  isError,
  soundEnabled,
  onToggleSound,
  browserNotificationsEnabled,
  notificationPermission,
  onEnableBrowserNotifications,
  onToggleBrowserNotifications,
  onMarkRead,
  onMarkAllRead,
  isMarkingAllRead = false,
}: NotificationsDropdownProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose()
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  const filteredNotifications = useMemo(() => {
    if (filter === 'unread') {
      return notifications.filter((n) => !n.read_at)
    }
    return notifications
  }, [notifications, filter])

  const handleItemClick = (item: AppNotification) => {
    if (!item.read_at) {
      onMarkRead(item.id)
    }
    onClose()
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label="الإشعارات"
        aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-surface-container"
      >
        <Icon name="notifications" className="text-primary no-flip" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="قائمة الإشعارات"
          className="absolute left-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-lg sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-outline-variant px-sm py-xs">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">الإشعارات</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                  {unreadCount} غير مقروء
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleSound}
                title={soundEnabled ? 'كتم صوت الإشعارات' : 'تشغيل صوت الإشعارات'}
                aria-label={soundEnabled ? 'كتم صوت الإشعارات' : 'تشغيل صوت الإشعارات'}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  soundEnabled
                    ? 'bg-primary/10 text-primary hover:bg-primary/20'
                    : 'text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                <Icon name={soundEnabled ? 'volume_up' : 'volume_off'} size={16} />
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={isMarkingAllRead}
                  onClick={onMarkAllRead}
                  className="text-xs font-medium text-primary hover:underline disabled:opacity-50"
                >
                  تعليم الكل كمقروء
                </button>
              )}
            </div>
          </div>

          {isBrowserNotificationSupported() && (
            <div className="flex items-center justify-between border-b border-outline-variant/60 bg-surface-container-low/60 px-sm py-1.5 text-[11px]">
              {notificationPermission === 'default' && (
                <>
                  <span className="text-on-surface-variant">إشعارات المتصفح غير مفعلة</span>
                  <button
                    type="button"
                    onClick={onEnableBrowserNotifications}
                    className="rounded-md bg-primary px-2 py-0.5 font-semibold text-on-primary hover:opacity-90"
                  >
                    تفعيل
                  </button>
                </>
              )}
              {notificationPermission === 'granted' && (
                <>
                  <span className="text-on-surface-variant">
                    إشعارات المتصفح:{' '}
                    <strong className={browserNotificationsEnabled ? 'text-primary' : 'text-on-surface-variant'}>
                      {browserNotificationsEnabled ? 'مفعلة' : 'متوقفة'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={onToggleBrowserNotifications}
                    className="font-semibold text-primary hover:underline"
                  >
                    {browserNotificationsEnabled ? 'إيقاف' : 'تفعيل'}
                  </button>
                </>
              )}
              {notificationPermission === 'denied' && (
                <span className="text-error">
                  تم حظر إشعارات المتصفح من إعدادات المتصفح
                </span>
              )}
            </div>
          )}

          <div className="flex border-b border-outline-variant/60 px-sm text-xs">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`border-b-2 px-3 py-1.5 font-semibold transition-colors ${
                filter === 'all'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              الكل ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`border-b-2 px-3 py-1.5 font-semibold transition-colors ${
                filter === 'unread'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              غير المقروءة ({unreadCount})
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {isLoading && notifications.length === 0 ? (
              <div className="p-md text-center text-xs text-on-surface-variant">
                جاري تحميل الإشعارات...
              </div>
            ) : isError ? (
              <div className="p-md text-center text-xs text-error">
                تعذر تحميل الإشعارات
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1 p-md text-center text-xs text-on-surface-variant">
                <Icon name="notifications_none" size={24} className="opacity-50" />
                <span>
                  {filter === 'unread' ? 'لا توجد إشعارات غير مقروءة' : 'لا توجد إشعارات'}
                </span>
              </div>
            ) : (
              filteredNotifications.map((item) => {
                const href = notificationHref(item)
                const visual = getNotificationVisual(item)
                const relTime = formatRelativeNotificationTime(item.created_at)
                const isUnread = !item.read_at

                const inner = (
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${visual.badgeClass}`}
                    >
                      <Icon name={visual.icon} size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-on-surface">{item.title}</p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {relTime && (
                            <span className="text-[10px] text-on-surface-variant">{relTime}</span>
                          )}
                          {isUnread && (
                            <span
                              className="h-2 w-2 rounded-full bg-primary"
                              title="غير مقروء"
                            />
                          )}
                        </div>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-on-surface-variant">
                        {item.message}
                      </p>
                    </div>
                  </div>
                )

                const baseClass = `block w-full border-b border-outline-variant/50 px-sm py-2.5 text-right transition-colors last:border-0 hover:bg-surface-container-low ${
                  isUnread ? 'bg-primary/5' : 'opacity-75'
                }`

                return href ? (
                  <Link
                    key={item.id}
                    to={href}
                    onClick={() => handleItemClick(item)}
                    className={baseClass}
                  >
                    {inner}
                  </Link>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (isUnread) onMarkRead(item.id)
                    }}
                    className={baseClass}
                  >
                    {inner}
                  </button>
                )
              })
            )}
          </div>

          <div className="border-t border-outline-variant bg-surface-container-low/50 px-sm py-2 text-center">
            <Link
              to="/notifications"
              onClick={onClose}
              className="text-xs font-semibold text-primary hover:underline"
            >
              عرض كل الإشعارات
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
