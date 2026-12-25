import { normalizeDigits } from './normalizeDigits'

export const SERIAL_DIGITS_ONLY_ERROR = 'السيريال أرقام فقط'

/**
 * Validate a NEW serial number input (POS, inventory add, exchange new serial).
 * Do NOT use on existing/legacy serials being replaced or returned.
 */
export function validateNewSerial(
  value: string,
  options?: { required?: boolean },
): string | null {
  const trimmed = normalizeDigits(value).trim()
  if (!trimmed) {
    return options?.required ? 'السريال مطلوب' : null
  }
  if (/\s/.test(trimmed)) {
    return 'السريال لا يجب أن يحتوي على مسافات'
  }
  if (!/^\d+$/.test(trimmed)) {
    return SERIAL_DIGITS_ONLY_ERROR
  }
  return null
}

export function isNewSerialDigitsOnly(value: string): boolean {
  const trimmed = normalizeDigits(value).trim()
  return trimmed === '' || /^\d+$/.test(trimmed)
}
