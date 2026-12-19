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
