export type AttendanceDatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'all' | 'custom'

export interface AttendanceSummary {
  total: number
  present: number
  late: number
  absent: number
  incomplete: number
  leave: number
}

export interface AttendanceCursorPage<T extends { id: number }> {
  data: T[]
  total: number
  per_page: number
  has_more: boolean
  next_cursor: string | null
  server_today?: string
  payroll_period?: { start: string; end: string }
  summary?: AttendanceSummary
}

export function mergeUniqueAttendanceRows<T extends { id: number }>(
  pages: Array<{ data?: T[] } | undefined> | undefined,
): T[] {
  if (!pages || pages.length === 0) return []
  const seen = new Set<number>()
  const merged: T[] = []
  for (const page of pages) {
    for (const row of page?.data ?? []) {
      if (seen.has(row.id)) continue
      seen.add(row.id)
      merged.push(row)
    }
  }
  return merged
}

function addDaysYmd(ymd: string, delta: number): string {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return ymd
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + delta))
  return d.toISOString().slice(0, 10)
}

export function getAttendanceDatePreset(
  preset: AttendanceDatePreset,
  serverToday: string,
  payrollPeriod?: { start: string; end: string },
): { from: string; to: string } {
  switch (preset) {
    case 'today':
      return { from: serverToday, to: serverToday }
    case 'yesterday': {
      const y = addDaysYmd(serverToday, -1)
      return { from: y, to: y }
    }
    case 'week':
      return { from: addDaysYmd(serverToday, -6), to: serverToday }
    case 'month': {
      const m = serverToday.match(/^(\d{4})-(\d{2})-(\d{2})$/)
      if (m) {
        const y = Number(m[1])
        const mo = Number(m[2])
        const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate()
        const pad = (n: number) => String(n).padStart(2, '0')
        return { from: `${y}-${pad(mo)}-01`, to: `${y}-${pad(mo)}-${pad(lastDay)}` }
      }
      return payrollPeriod
        ? { from: payrollPeriod.start, to: payrollPeriod.end }
        : { from: serverToday, to: serverToday }
    }
    case 'all':
    default:
      return { from: '', to: '' }
  }
}

export function formatWorkHours(hours?: number | null): string {
  if (hours == null || !Number.isFinite(hours) || hours <= 0) return '—'
  const totalMin = Math.round(hours * 60)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  return `${h}س ${String(m).padStart(2, '0')}د`
}
