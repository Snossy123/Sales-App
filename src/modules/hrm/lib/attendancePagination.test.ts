import { describe, expect, it } from 'vitest'
import {
  formatWorkHours,
  getAttendanceDatePreset,
  mergeUniqueAttendanceRows,
} from './attendancePagination'

describe('attendancePagination helpers', () => {
  it('merges pages preserving order and deduplicating by id', () => {
    const merged = mergeUniqueAttendanceRows([
      { data: [{ id: 10 }, { id: 9 }] },
      { data: [{ id: 9 }, { id: 8 }, { id: 7 }] },
    ])
    expect(merged.map((r) => r.id)).toEqual([10, 9, 8, 7])
  })

  it('computes today, yesterday, week, month, and all presets from server Cairo today', () => {
    expect(getAttendanceDatePreset('today', '2026-12-26')).toEqual({ from: '2026-12-26', to: '2026-12-26' })
    expect(getAttendanceDatePreset('yesterday', '2026-12-26')).toEqual({ from: '2026-12-25', to: '2026-12-25' })
    expect(getAttendanceDatePreset('week', '2026-12-26')).toEqual({ from: '2026-12-20', to: '2026-12-26' })
    expect(getAttendanceDatePreset('month', '2026-12-26')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(getAttendanceDatePreset('all', '2026-12-26')).toEqual({ from: '', to: '' })
  })

  it('formats work hours cleanly', () => {
    expect(formatWorkHours(9.5)).toBe('9س 30د')
    expect(formatWorkHours(null)).toBe('—')
  })
})
