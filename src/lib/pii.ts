import type { AuthUser } from '../api/types'
import { userHasPermission } from './access'

export function canViewFullPii(user: AuthUser | null): boolean {
  return userHasPermission(user, 'customers.view_sensitive')
}

export function maskEmail(value: string | null | undefined): string {
  const raw = (value ?? '').trim()
  if (!raw) return '—'
  if (!raw.includes('@')) return '••••'
  const [local, domain] = raw.split('@', 2)
  const visible = local.slice(0, Math.min(2, local.length))
  return `${visible}•••@${domain}`
}

export function maskIdentifier(value: string | null | undefined): string {
  const raw = (value ?? '').trim()
  if (!raw) return '—'
  if (raw.length <= 4) return '•'.repeat(raw.length)
  return `${'•'.repeat(Math.max(2, raw.length - 4))}${raw.slice(-4)}`
}

export function displayEmail(value: string | null | undefined, canViewFull: boolean): string {
  const raw = value?.trim() ?? ''
  if (!raw) return '—'
  if (canViewFull || raw.includes('•')) return raw
  return maskEmail(raw)
}

export function displayIdentifier(value: string | null | undefined, canViewFull: boolean): string {
  const raw = value?.trim() ?? ''
  if (!raw) return '—'
  if (canViewFull || raw.includes('•')) return raw
  return maskIdentifier(raw)
}

export function maskNationalId(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '')
  if (!digits) return '—'
  if (digits.length <= 4) return '••••'
  return `${'•'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`
}

export function maskPhone(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '')
  if (!digits) return '—'
  if (digits.length <= 3) return '•••'
  return `${'•'.repeat(Math.max(0, digits.length - 3))}${digits.slice(-3)}`
}

export function displayNationalId(value: string | null | undefined, canViewFull: boolean): string {
  const raw = value?.trim() ?? ''
  if (!raw) return '—'
  if (canViewFull || raw.includes('•')) return raw
  return maskNationalId(raw)
}

export function displayPhone(value: string | null | undefined, canViewFull: boolean): string {
  const raw = value?.trim() ?? ''
  if (!raw) return '—'
  if (canViewFull || raw.includes('•')) return raw
  return maskPhone(raw)
}

export function displayAddress(value: string | null | undefined, canViewFull: boolean): string {
  const raw = value?.trim() ?? ''
  if (!raw) return '—'
  if (canViewFull || raw === 'مخفي') return raw
  return 'مخفي'
}
