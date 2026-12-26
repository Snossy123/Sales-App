import type { HrmLeaveType } from '../../../api/types'

export function hrmLeaveTypeLabel(lt?: HrmLeaveType | null, snapshotName?: string | null): string {
  if (snapshotName && snapshotName.trim().length > 0) return snapshotName
  if (!lt) return '—'
  return lt.leave_type ?? '—'
}

export function hrmLeaveStatusLabel(status?: string | null): string {
  switch (status) {
    case 'approved':
      return 'معتمدة'
    case 'rejected':
      return 'مرفوضة'
    case 'cancelled':
      return 'ملغاة'
    default:
      return 'بانتظار الموافقة'
  }
}

export function calculateInclusiveLeaveDays(start?: string | null, end?: string | null): number {
  if (!start || !end) return 0
  const s = new Date(String(start).slice(0, 10) + 'T00:00:00Z')
  const e = new Date(String(end).slice(0, 10) + 'T00:00:00Z')
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e.getTime() < s.getTime()) return 0
  return Math.round((e.getTime() - s.getTime()) / 86400000) + 1
}

export function calculateDeductionDays(days: number, multiplier: number): number {
  if (!Number.isFinite(days) || !Number.isFinite(multiplier) || days <= 0 || multiplier < 0) return 0
  return Math.round(days * multiplier * 100) / 100
}

export function formatLeaveMultiplier(multiplier?: number | null): string {
  const value = Number(multiplier ?? 0)
  if (!Number.isFinite(value)) return '—'
  if (value === 0) return '0 (بدون خصم)'
  if (value === 1) return '1 (يوم عن كل يوم)'
  if (value === 2) return '2 (يومان عن كل يوم)'
  return `${value}`
}
