import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import type { AppNotification } from '../api/types'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import {
  formatRelativeNotificationTime,
  getNotificationVisual,
  notificationHref,
} from '../lib/notificationMeta'

interface PaginatedNotificationsResponse {
  data: AppNotification[]
  unread_count: number
  meta?: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

const NOTIFICATION_TYPE_OPTIONS = [
  { value: '', label: 'جميع الأنواع' },
  { value: 'device_movement_pending', label: 'حركة أجهزة — بانتظار التأكيد' },
  { value: 'device_movement_confirmed', label: 'حركة أجهزة — مؤكدة' },
  { value: 'device_movement_rejected', label: 'حركة أجهزة — مرفوضة' },
  { value: 'stock_receipt_created', label: 'إضافة مخزون' },
  { value: 'stock_distributed', label: 'توزيع مخزون' },
  { value: 'stock_returned', label: 'استرجاع مخزون' },
  { value: 'installment_reconciliation', label: 'تصالح الأقساط' },
  { value: 'distributor_tier_upgrade', label: 'ترقية عمولة موزع' },
  { value: 'crm_followup_due', label: 'مواعيد متابعة CRM' },
]

export function NotificationsPage() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [typeFilter, setTypeFilter] = useState('')

  const query = useQuery({
    queryKey: ['notifications-page', page, unreadOnly, typeFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page,
        per_page: 20,
      }
      if (unreadOnly) params.unread_only = 1
      if (typeFilter) params.type = typeFilter

      const { data } = await api.get<PaginatedNotificationsResponse>('/notifications', { params })
      return data
    },
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
    void queryClient.invalidateQueries({ queryKey: ['notifications-page'] })
  }

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.post(`/notifications/${id}/read`)
    },
    onSuccess: invalidateAll,
  })

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      await api.post('/notifications/read-all')
    },
    onSuccess: invalidateAll,
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/notifications/${id}`)
    },
    onSuccess: invalidateAll,
  })

  const clearReadMutation = useMutation({
    mutationFn: async () => {
      await api.delete('/notifications/read')
    },
    onSuccess: invalidateAll,
  })

  const items = query.data?.data ?? []
  const unreadCount = query.data?.unread_count ?? 0
  const meta = query.data?.meta

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="سجل الإشعارات"
        subtitle="متابعة كافة تنبيهات النظام، حركات المخزون، الأقساط، ومواعيد المتابعة."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markAllReadMutation.isPending}
                onClick={() => markAllReadMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/20 disabled:opacity-50"
              >
                <Icon name="done_all" size={16} />
                <span>تعليم الكل كمقروء</span>
              </button>
            )}
            <button
              type="button"
              disabled={clearReadMutation.isPending}
              onClick={() => clearReadMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50"
            >
              <Icon name="delete_sweep" size={16} />
              <span>مسح المقروءة</span>
            </button>
          </div>
        }
      />

      <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-sm">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setUnreadOnly(false)
              setPage(1)
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              !unreadOnly
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            الكل
          </button>
          <button
            type="button"
            onClick={() => {
              setUnreadOnly(true)
              setPage(1)
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              unreadOnly
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            غير المقروءة ({unreadCount})
          </button>
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value)
            setPage(1)
          }}
          aria-label="تصفية حسب نوع الإشعار"
          className="rounded-lg border border-outline-variant bg-surface px-3 py-1.5 text-xs text-on-surface"
        >
          {NOTIFICATION_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
        {query.isLoading ? (
          <div className="p-lg text-center text-sm text-on-surface-variant">
            جاري تحميل الإشعارات...
          </div>
        ) : query.isError ? (
          <div className="p-lg text-center text-sm text-error">
            حدث خطأ أثناء تحميل الإشعارات
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-xl text-center text-on-surface-variant">
            <Icon name="notifications_none" size={32} className="opacity-50" />
            <p className="text-sm font-medium">
              {unreadOnly ? 'لا توجد إشعارات غير مقروءة' : 'لا توجد إشعارات مطابقة'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/60">
            {items.map((item) => {
              const href = notificationHref(item)
              const visual = getNotificationVisual(item)
              const relTime = formatRelativeNotificationTime(item.created_at)
              const isUnread = !item.read_at

              return (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-3 p-md transition-colors ${
                    isUnread ? 'bg-primary/5' : ''
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${visual.badgeClass}`}
                    >
                      <Icon name={visual.icon} size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-on-surface">{item.title}</span>
                        <span className="rounded-md bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                          {visual.categoryLabel}
                        </span>
                        {isUnread && (
                          <span className="h-2 w-2 rounded-full bg-primary" title="غير مقروء" />
                        )}
                      </div>
                      <p className="mt-1 text-sm text-on-surface-variant">{item.message}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
                        {relTime && (
                          <span title={item.created_at ?? undefined}>{relTime}</span>
                        )}
                        {href && (
                          <Link
                            to={href}
                            onClick={() => {
                              if (isUnread) markReadMutation.mutate(item.id)
                            }}
                            className="font-semibold text-primary hover:underline"
                          >
                            عرض التفاصيل
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => markReadMutation.mutate(item.id)}
                        title="تعليم كمقروء"
                        aria-label="تعليم كمقروء"
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary/10"
                      >
                        <Icon name="check" size={18} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(item.id)}
                      title="حذف الإشعار"
                      aria-label="حذف الإشعار"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error"
                    >
                      <Icon name="delete_outline" size={18} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {meta && (
        <Pagination
          currentPage={meta.current_page}
          lastPage={meta.last_page}
          total={meta.total}
          onPageChange={setPage}
        />
      )}
    </div>
  )
}
