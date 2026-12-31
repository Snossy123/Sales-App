import { describe, expect, it } from 'vitest'
import {
  formatDatetime12hDisplay,
  formatDatetimeLocal,
  isReminderDueToday,
  nowReminderDatetime,
  parseDatetimeLocal,
  to12HourParts,
  to24Hour,
  todayDateKey,
  todayReminderDatetime,
  tomorrowReminderDatetime,
} from './datetime12h'

describe('datetime12h', () => {
  it('converts between 12-hour and 24-hour clocks', () => {
    expect(to12HourParts(0)).toEqual({ hour: 12, period: 'am' })
    expect(to12HourParts(12)).toEqual({ hour: 12, period: 'pm' })
    expect(to12HourParts(15)).toEqual({ hour: 3, period: 'pm' })
    expect(to24Hour(12, 'am')).toBe(0)
    expect(to24Hour(12, 'pm')).toBe(12)
    expect(to24Hour(3, 'pm')).toBe(15)
  })

  it('parses datetime-local strings', () => {
    expect(parseDatetimeLocal('')).toBeNull()
    expect(parseDatetimeLocal('2026-03-15T14:30')).toEqual({
      date: '2026-03-15',
      hour: 2,
      minute: 30,
      period: 'pm',
    })
  })

  it('marks only a reached reminder from the organization current day as due', () => {
    const now = new Date('2026-11-13T18:00:00Z') // 20:00 Cairo

    expect(isReminderDueToday('2026-11-13T19:00:00+00:00', 'Africa/Cairo', now)).toBe(true)
    expect(isReminderDueToday('2026-11-13T21:00:00+00:00', 'Africa/Cairo', now)).toBe(false)
    expect(isReminderDueToday('2026-11-12T20:00:00+00:00', 'Africa/Cairo', now)).toBe(false)
    expect(isReminderDueToday(null, 'Africa/Cairo', now)).toBe(false)
  })

  it('formats 12-hour parts back to datetime-local', () => {
    expect(
      formatDatetimeLocal({ date: '2026-03-15', hour: 2, minute: 30, period: 'pm' }),
    ).toBe('2026-03-15T14:30')
    expect(
      formatDatetimeLocal({ date: '2026-03-15', hour: 12, minute: 5, period: 'am' }),
    ).toBe('2026-03-15T00:05')
  })

  it('fills a real reminder datetime using the organization day around Cairo midnight', () => {
    expect(todayReminderDatetime('Africa/Cairo', new Date('2026-11-06T21:59:59Z'))).toBe('2026-11-06T00:00')
    expect(todayReminderDatetime('Africa/Cairo', new Date('2026-11-06T22:00:00Z'))).toBe('2026-11-07T00:00')
    expect(todayReminderDatetime('UTC', new Date('2026-11-06T22:00:00Z'))).toBe('2026-11-06T00:00')
  })

  it('fills the current date and time in the organization timezone', () => {
    expect(nowReminderDatetime('Africa/Cairo', new Date('2026-11-06T21:59:59Z'))).toBe('2026-11-06T23:59')
    expect(nowReminderDatetime('Africa/Cairo', new Date('2026-11-06T22:05:00Z'))).toBe('2026-11-07T00:05')
    expect(nowReminderDatetime('UTC', new Date('2026-11-06T22:05:00Z'))).toBe('2026-11-06T22:05')
    expect(todayDateKey('Africa/Cairo', new Date('2026-11-06T22:05:00Z'))).toBe('2026-11-07')
    expect(tomorrowReminderDatetime('Africa/Cairo', new Date('2026-11-06T21:59:59Z'))).toBe('2026-11-07T23:59')
    expect(tomorrowReminderDatetime('Africa/Cairo', new Date('2026-11-30T10:15:00Z'))).toBe('2026-12-01T12:15')
  })

  it('displays empty values as an em dash', () => {
    expect(formatDatetime12hDisplay(null)).toBe('—')
    expect(formatDatetime12hDisplay(undefined)).toBe('—')
    expect(formatDatetime12hDisplay('')).toBe('—')
  })

  it('converts UTC/offset ISO timestamps to Africa/Cairo time', () => {
    // 16:34 UTC on 2026-12-31 is 18:34 (06:34 م) in Africa/Cairo (UTC+2)
    const formatted = formatDatetime12hDisplay('2026-12-31T16:34:00+00:00')
    expect(formatted).toContain('06:34')
    expect(formatted).not.toContain('04:34')
  })
})
