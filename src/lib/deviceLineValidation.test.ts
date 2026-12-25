import { describe, expect, it } from 'vitest'
import {
  createDeviceLine,
  validateDeviceLine,
  type DeviceLineDraft,
} from '../components/pos/DeviceLineCard'

function validLine(overrides: Partial<DeviceLineDraft> = {}): DeviceLineDraft {
  return {
    ...createDeviceLine(6800),
    serialNumber: '356123456789012',
    simNumber: '01012345678',
    username: 'Eleraqy12345',
    technician: { id: 1, name: 'فني' } as DeviceLineDraft['technician'],
    vehicleType: 'car',
    vehiclePlateLetters: 'أ ب ج',
    vehiclePlateNumbers: '1234',
    paymentTerm: 'cash',
    cashSchedule: 'immediate',
    ...overrides,
  }
}

describe('validateDeviceLine identity rules', () => {
  it('rejects a serial that still contains spaces after trim', () => {
    const result = validateDeviceLine(validLine({ serialNumber: 'SN 1001' }), 0, 24, {
      requireVehicle: true,
    })
    expect(result.fieldErrors.serialNumber).toBe('السريال لا يجب أن يحتوي على مسافات')
    expect(result.valid).toBe(false)
  })

  it('rejects an alphanumeric serial with digits-only error', () => {
    const result = validateDeviceLine(validLine({ serialNumber: 'ABC123' }), 0, 24, {
      requireVehicle: true,
    })
    expect(result.fieldErrors.serialNumber).toBe('السيريال أرقام فقط')
    expect(result.valid).toBe(false)
  })

  it('rejects a short SIM with an Arabic field error', () => {
    const result = validateDeviceLine(validLine({ simNumber: '123' }), 0, 24, {
      requireVehicle: true,
    })
    expect(result.fieldErrors.simNumber).toBe('رقم الشريحة يجب أن يكون 11 رقمًا ويبدأ بـ 01')
    expect(result.valid).toBe(false)
  })

  it('rejects a SIM that still contains letters', () => {
    const result = validateDeviceLine(validLine({ simNumber: '01012ABC678' }), 0, 24, {
      requireVehicle: true,
    })
    expect(result.fieldErrors.simNumber).toBe('رقم الشريحة يجب أن يكون 11 رقمًا ويبدأ بـ 01')
  })

  it('requires vehicle type on a new contract', () => {
    const result = validateDeviceLine(validLine({ vehicleType: '' }), 0, 24, {
      requireVehicle: true,
    })
    expect(result.fieldErrors.vehicleType).toBe('نوع المركبة مطلوب')
  })

  it('requires plate letters and numbers for a car', () => {
    const result = validateDeviceLine(
      validLine({ vehiclePlateLetters: '', vehiclePlateNumbers: '' }),
      0,
      24,
      { requireVehicle: true },
    )
    expect(result.fieldErrors.vehiclePlateLetters).toBe('حروف اللوحة مطلوبة')
    expect(result.fieldErrors.vehiclePlateNumbers).toBe('أرقام اللوحة مطلوبة')
  })

  it('accepts a complete new-contract identity', () => {
    const result = validateDeviceLine(validLine(), 0, 24, { requireVehicle: true })
    expect(result.valid).toBe(true)
  })
})
