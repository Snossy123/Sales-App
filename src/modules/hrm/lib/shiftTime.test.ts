import { describe, expect, it } from 'vitest'
import { formatShiftTime, formatTime12AmPm, toTime24 } from './shiftTime'

describe('shiftTime helpers (12h AM/PM display + 24h internal API)', () => {
  it('converts H:i:s and 12-hour strings to strict 24-hour HH:mm', () => {
    expect(toTime24('13:00:00')).toBe('13:00')
    expect(toTime24('23:00:00')).toBe('23:00')
    expect(toTime24('01:00 PM')).toBe('13:00')
    expect(toTime24('11:00 PM')).toBe('23:00')
    expect(toTime24('12:00 AM')).toBe('00:00')
    expect(toTime24('12:00 PM')).toBe('12:00')
    expect(toTime24('00:00')).toBe('00:00')
    expect(toTime24('٠١:٠٠ م')).toBe('13:00')
    expect(toTime24('')).toBe('')
    expect(toTime24(null)).toBe('')
  })

  it('formats midnight, noon, 09:00, 13:00, and 23:00 as exact AM/PM', () => {
    expect(formatTime12AmPm('00:00')).toBe('12:00 AM')
    expect(formatTime12AmPm('09:00:00')).toBe('09:00 AM')
    expect(formatTime12AmPm('12:00')).toBe('12:00 PM')
    expect(formatTime12AmPm('13:00')).toBe('01:00 PM')
    expect(formatTime12AmPm('23:00:00')).toBe('11:00 PM')
    expect(formatShiftTime(null)).toBe('—')
  })

  it('preserves invalid values untouched for validation', () => {
    expect(toTime24('25:00')).toBe('25:00')
    expect(toTime24('invalid')).toBe('invalid')
  })
})
