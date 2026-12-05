import type { AppNotification } from '../api/types'

export interface NotificationVisual {
  icon: string
  badgeClass: string
  categoryLabel: string
}

const VISUAL_MAP: Record<string, NotificationVisual> = {
  device_movement_pending: {
    icon: 'local_shipping',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    categoryLabel: 'حركة أجهزة',
  },
  device_movement_confirmed: {
    icon: 'check_circle',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    categoryLabel: 'حركة أجهزة',
  },
  device_movement_rejected: {
    icon: 'cancel',
    badgeClass: 'bg-error/15 text-error',
    categoryLabel: 'حركة أجهزة',
  },
  stock_receipt_created: {
    icon: 'inventory_2',
    badgeClass: 'bg-primary/15 text-primary',
    categoryLabel: 'المخزون',
  },
  stock_distributed: {
    icon: 'inventory',
    badgeClass: 'bg-primary/15 text-primary',
    categoryLabel: 'توزيع مخزون',
  },
  stock_returned: {
    icon: 'assignment_return',
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
    categoryLabel: 'استرجاع مخزون',
  },
  installment_reconciliation: {
    icon: 'payments',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    categoryLabel: 'الأقساط',
  },
  distributor_tier_upgrade: {
    icon: 'trending_up',
    badgeClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
    categoryLabel: 'الموزعين',
  },
  crm_followup_due: {
    icon: 'event',
    badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    categoryLabel: 'متابعة CRM',
  },
}

const DEFAULT_VISUAL: NotificationVisual = {
  icon: 'notifications',
  badgeClass: 'bg-primary/10 text-primary',
  categoryLabel: 'عام',
}

/** Resolve the target route for a notification based on its type and payload. */
export function notificationHref(notification: AppNotification): string | null {
  const type = String(notification.data?.type ?? notification.type ?? '')
  const data = notification.data ?? {}

  if (
    (type === 'device_movement_pending' ||
      type === 'device_movement_confirmed' ||
      type === 'device_movement_rejected') &&
    data.device_movement_id
  ) {
    return `/inventory/movements/${data.device_movement_id}`
  }

  if (type === 'stock_receipt_created') {
    return '/inventory'
  }

  if (type === 'stock_distributed') {
    return '/inventory/transfers'
  }

  if (type === 'stock_returned') {
    return '/inventory/returns'
  }

  if (type === 'installment_reconciliation') {
    return '/installments'
  }

  if (type === 'distributor_tier_upgrade' && data.distributor_id) {
    return `/distributors/${data.distributor_id}`
  }

  if (type === 'crm_followup_due') {
    if (data.customer_id) {
      return `/customers/${data.customer_id}`
    }
    return '/crm/tasks'
  }

  return null
}

/** Return icon, badge styling, and Arabic category label for a notification type. */
export function getNotificationVisual(notification: AppNotification): NotificationVisual {
  const type = String(notification.data?.type ?? notification.type ?? '')
  return VISUAL_MAP[type] ?? DEFAULT_VISUAL
}

/** Format an ISO timestamp into a concise Arabic relative time string. */
export function formatRelativeNotificationTime(iso?: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diffSeconds < 60) return 'الآن'

  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `منذ ${diffMinutes} د`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `منذ ${diffHours} س`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `منذ ${diffDays} ي`

  return date.toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' })
}
