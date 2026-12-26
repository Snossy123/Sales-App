export const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const

export function toLocalDateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function getCalendarMonthPeriod(year: number, month1To12: number): { start: string; end: string } {
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month1To12)))
  const start = new Date(year, safeMonth - 1, 1)
  const end = new Date(year, safeMonth, 0)
  return { start: toLocalDateString(start), end: toLocalDateString(end) }
}

export function getCurrentYearMonth(ref = new Date()): { year: number; month: number } {
  return { year: ref.getFullYear(), month: ref.getMonth() + 1 }
}

export function formatArabicMonthYear(year: number, month1To12: number): string {
  const label = ARABIC_MONTHS[Math.max(0, Math.min(11, month1To12 - 1))] ?? ''
  return `${label} ${year}`
}

export function getPayrollPeriod(cycleStartDay = 1, ref = new Date()): { start: string; end: string } {
  const startDay = Math.max(1, Math.min(28, Math.floor(cycleStartDay)))
  const year = ref.getFullYear()
  const month = ref.getMonth()
  const day = ref.getDate()

  if (startDay === 1) {
    return getCalendarMonthPeriod(year, month + 1)
  }

  if (day >= startDay) {
    const start = new Date(year, month, startDay)
    const end = new Date(year, month + 1, startDay - 1)
    return { start: toLocalDateString(start), end: toLocalDateString(end) }
  }

  const start = new Date(year, month - 1, startDay)
  const end = new Date(year, month, startDay - 1)
  return { start: toLocalDateString(start), end: toLocalDateString(end) }
}

export function calculateDayFractionAmount(salary: number, kind?: string | null): number | null {
  if (!Number.isFinite(salary) || salary <= 0) return null
  const daily = salary / 30
  switch (kind) {
    case 'quarter_day':
      return Math.round(daily * 0.25 * 100) / 100
    case 'half_day':
      return Math.round(daily * 0.5 * 100) / 100
    case 'full_day':
      return Math.round(daily * 100) / 100
    default:
      return null
  }
}
