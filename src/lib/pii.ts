import type { AuthUser } from '../api/types'
import { userHasPermission } from './access'

export function canViewFullPii(user: AuthUser | null): boolean {
  return (
    userHasPermission(user, 'customers.view_sensitive')
    || userHasPermission(user, 'customers.edit')
    || userHasPermission(user, 'customers.manage')
  )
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
