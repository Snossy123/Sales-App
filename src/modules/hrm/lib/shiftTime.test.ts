import { describe, expect, it } from 'vitest'
import { formatShiftTime, toTime24 } from './shiftTime'

describe('shiftTime helpers', () => {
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

  it('preserves invalid values untouched for validation and formats display cleanly', () => {
    expect(toTime24('25:00')).toBe('25:00')
    expect(toTime24('invalid')).toBe('invalid')
    expect(formatShiftTime('13:00:00')).toBe('13:00')
    expect(formatShiftTime(null)).toBe('—')
  })
})
