export function hoursSince(iso?: string | null): number {
  if (!iso) return 0
  const ms = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms < 0) return 0
  return Math.floor(ms / 36e5)
}

export function formatRelativeAgeAr(iso?: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const diffMs = Date.now() - date.getTime()
  if (diffMs < 60_000) return 'الآن'
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 60) return `منذ ${minutes} د`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `منذ ${hours} س`
  const days = Math.floor(hours / 24)
  if (days < 30) return `منذ ${days} ي`
  const months = Math.floor(days / 30)
  return `منذ ${months} شهر`
}

export function isSameLocalDay(iso?: string | null): boolean {
  if (!iso) return false
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return false
  const now = new Date()
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}

const AUDIT_ENUM_MAP: Record<string, string> = {
  in_progress: 'قيد المعالجة',
  pending_review: 'بانتظار المراجعة',
  review_approved: 'تمت المراجعة',
  open: 'مفتوحة',
  completed: 'مكتملة',
  cancelled: 'ملغاة',
  preliminary: 'مبدئي',
  finalized: 'نهائي',
  pending: 'معلّقة',
  assigned: 'مُسندة',
}

/** Replace raw English status enums in audit note lines with crisp Arabic labels. */
export function localizeAuditNoteLine(line: string): string {
  let out = line
  for (const [key, label] of Object.entries(AUDIT_ENUM_MAP)) {
    const pattern = new RegExp(`\\b${key}\\b`, 'gi')
    out = out.replace(pattern, label)
  }
  return out
    .replace(/\(قديمة:\s*([^←)]+)\s*←\s*جديدة:\s*([^)]+)\)/g, '(من شريحة: $1 إلى شريحة: $2)')
    .replace(/\((\s*[^←)]+)\s*←\s*([^)]+)\)/g, '(من: $1 إلى: $2)')
}
