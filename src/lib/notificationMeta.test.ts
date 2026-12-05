import { describe, expect, it } from 'vitest'
import type { AppNotification } from '../api/types'
import {
  formatRelativeNotificationTime,
  getNotificationVisual,
  notificationHref,
} from './notificationMeta'

const makeNotif = (type: string, data: Record<string, unknown> = {}): AppNotification => ({
  id: 'n-1',
  type,
  title: 'Test',
  message: 'Body',
  data: { type, ...data },
  read_at: null,
})

describe('notificationMeta', () => {
  it('resolves routes for all supported notification types', () => {
    expect(notificationHref(makeNotif('device_movement_pending', { device_movement_id: 42 }))).toBe(
      '/inventory/movements/42',
    )
    expect(notificationHref(makeNotif('stock_receipt_created'))).toBe('/inventory')
    expect(notificationHref(makeNotif('stock_distributed'))).toBe('/inventory/transfers')
    expect(notificationHref(makeNotif('stock_returned'))).toBe('/inventory/returns')
    expect(notificationHref(makeNotif('installment_reconciliation'))).toBe('/installments')
    expect(notificationHref(makeNotif('distributor_tier_upgrade', { distributor_id: 7 }))).toBe(
      '/distributors/7',
    )
    expect(notificationHref(makeNotif('crm_followup_due', { customer_id: 19 }))).toBe(
      '/customers/19',
    )
    expect(notificationHref(makeNotif('crm_followup_due'))).toBe('/crm/tasks')
    expect(notificationHref(makeNotif('unknown_type'))).toBeNull()
  })

  it('returns distinct visuals for known types and fallback for unknown', () => {
    expect(getNotificationVisual(makeNotif('installment_reconciliation')).icon).toBe('payments')
    expect(getNotificationVisual(makeNotif('crm_followup_due')).icon).toBe('event')
    expect(getNotificationVisual(makeNotif('something_else')).icon).toBe('notifications')
  })

  it('formats relative notification times in Arabic', () => {
    const now = new Date()
    expect(formatRelativeNotificationTime(now.toISOString())).toBe('الآن')

    const fiveMinsAgo = new Date(now.getTime() - 5 * 60 * 1000)
    expect(formatRelativeNotificationTime(fiveMinsAgo.toISOString())).toBe('منذ 5 د')

    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000)
    expect(formatRelativeNotificationTime(twoHoursAgo.toISOString())).toBe('منذ 2 س')
  })
})
