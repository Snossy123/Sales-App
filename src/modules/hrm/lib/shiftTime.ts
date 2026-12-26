const ARABIC_DIGITS: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
}

function normalizeDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS[ch] ?? ch)
}

/**
 * Safely converts H:i, H:i:s, or 12-hour g:i AM/PM strings into strict 24-hour HH:mm for API payloads.
 * Returns '' for empty values; returns trimmed invalid strings unchanged so validation catches them.
 */
export function toTime24(value?: string | null): string {
  if (!value) return ''
  const trimmed = normalizeDigits(value).trim()
  if (!trimmed) return ''

  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (match24) {
    const h = Number(match24[1])
    const m = Number(match24[2])
    const s = match24[3] !== undefined ? Number(match24[3]) : 0
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    }
    return trimmed
  }

  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|am|pm|ص|م|صباحا|صباحًا|مساء|مساءً)$/u)
  if (match12) {
    let h = Number(match12[1])
    const m = Number(match12[2])
    const s = match12[3] !== undefined ? Number(match12[3]) : 0
    if (h < 1 || h > 12 || m < 0 || m > 59 || s < 0 || s > 59) {
      return trimmed
    }
    const meridiem = match12[4].toLowerCase()
    const isPm = meridiem === 'pm' || meridiem === 'م' || meridiem === 'مساء' || meridiem === 'مساءً'
    if (isPm && h < 12) h += 12
    else if (!isPm && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }

  return trimmed
}

/**
 * Formats any valid time (24h H:i / H:i:s or 12h AM/PM) into strict 12-hour English AM/PM display:
 *   00:00 -> "12:00 AM"
 *   09:00 -> "09:00 AM"
 *   12:00 -> "12:00 PM"
 *   13:00 -> "01:00 PM"
 *   23:00 -> "11:00 PM"
 */
export function formatTime12AmPm(value?: string | null): string {
  if (!value) return '—'
  const hm = toTime24(value)
  const match = hm.match(/^(\d{2}):(\d{2})$/)
  if (!match) return value
  const h24 = Number(match[1])
  const min = match[2]
  const period = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${String(h12).padStart(2, '0')}:${min} ${period}`
}

export function formatShiftTime(value?: string | null): string {
  return formatTime12AmPm(value)
}
