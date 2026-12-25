import { describe, expect, it } from 'vitest'
import { formatRelativeAgeAr, localizeAuditNoteLine } from './relativeTimeAr'

describe('relativeTimeAr & localizeAuditNoteLine', () => {
  it('formats relative age in concise Arabic', () => {
    const threeHoursAgo = new Date(Date.now() - 3 * 36e5).toISOString()
    expect(formatRelativeAgeAr(threeHoursAgo)).toBe('منذ 3 س')
    expect(formatRelativeAgeAr(null)).toBe('—')
  })

  it('localizes raw English status enums and SIM direction arrows', () => {
    const raw = '[2026-12-25 10:00 | أحمد] إرجاع الحالة (in_progress ← cancelled): تم الحل'
    const localized = localizeAuditNoteLine(raw)
    expect(localized).toContain('قيد المعالجة')
    expect(localized).toContain('ملغاة')
    expect(localized).not.toContain('in_progress')
    expect(localized).not.toContain('cancelled')
  })
})
