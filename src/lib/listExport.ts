import { api } from '../api/client'
import { downloadCsv } from '../modules/crm/lib/ownerReports'

export { downloadCsv }

export async function fetchAllPages<T>(
  url: string,
  params: Record<string, unknown> = {},
  pageSize = 100,
): Promise<T[]> {
  const rows: T[] = []
  let page = 1
  let lastPage = 1

  do {
    const { data } = await api.get<{
      data?: T[]
      last_page?: number
      meta?: { last_page?: number }
    }>(url, { params: { ...params, page, per_page: pageSize } })
    rows.push(...(data.data ?? []))
    lastPage = data.last_page ?? data.meta?.last_page ?? 1
    page += 1
  } while (page <= lastPage)

  return rows
}

export async function logClientAuditEvent(payload: {
  event: 'csv_exported' | 'document_printed' | 'sensitive_data_viewed'
  resource: string
  resource_id?: number
  row_count?: number
  context?: string
}): Promise<void> {
  try {
    await api.post('/audit/events', payload, { skipGlobalLoader: true })
  } catch {
    // Non-blocking audit telemetry for client-side actions.
  }
}

export function confirmCsvExport(label: string, rowCount?: number): boolean {
  const countText = typeof rowCount === 'number' ? ` (${rowCount} صف)` : ''
  return window.confirm(
    `تنبيه خصوصية: سيتم تصدير ${label}${countText} إلى ملف CSV وقد يحتوي على بيانات تشغيلية أو حساسة. سيُسجَّل التصدير في سجل التدقيق. هل تريد المتابعة؟`,
  )
}

export async function downloadAuthenticatedCsv(url: string, filename: string, params: Record<string, unknown> = {}) {
  const { data } = await api.get<Blob>(url, { params, responseType: 'blob' })
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'text/csv;charset=utf-8;' })
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = filename
  link.click()
  URL.revokeObjectURL(href)
}

export function dashboardPeriodRange(period: string): { from: string; to: string } | null {
  if (period === 'all') return null
  const now = new Date()
  const to = toIsoDate(now)
  if (period === 'day') return { from: to, to }
  if (period === 'week') {
    const start = new Date(now)
    const day = start.getDay()
    const diff = day === 0 ? 6 : day - 1
    start.setDate(start.getDate() - diff)
    const end = new Date(start)
    end.setDate(start.getDate() + 6)
    return { from: toIsoDate(start), to: toIsoDate(end) }
  }
  if (period === 'year') {
    return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` }
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  return { from: toIsoDate(start), to: toIsoDate(end) }
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
