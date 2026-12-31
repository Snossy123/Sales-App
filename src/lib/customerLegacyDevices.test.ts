import { describe, expect, it } from 'vitest'
import {
  emptyLegacyDeviceDraft,
  isLegacyDeviceRowFilled,
  legacyDevicesAreComplete,
  toRegisterDevicePayload,
  validateLegacyDeviceDraft,
} from './customerLegacyDevices'

describe('customerLegacyDevices', () => {
  it('requires at least one serial (soft or physical), sim, and complete GPS username', () => {
    const draft = emptyLegacyDeviceDraft()
    expect(validateLegacyDeviceDraft(draft)).toEqual({
      serial_number: 'أدخل السريال السوفت أو السريال الفعلي على الأقل',
      physical_serial: 'أدخل السريال السوفت أو السريال الفعلي على الأقل',
      sim_number: 'رقم الشريحة مطلوب',
      username: 'اسم المستخدم مطلوب',
    })

    // Only soft serial entered -> valid
    expect(
      validateLegacyDeviceDraft({
        ...draft,
        serial_number: '1000001',
        physical_serial: '',
        sim_number: '01011110000',
        username: 'Eleraqy123',
      }),
    ).toEqual({})

    // Only physical serial entered -> valid
    expect(
      validateLegacyDeviceDraft({
        ...draft,
        serial_number: '',
        physical_serial: '2000001',
        sim_number: '01011110000',
        username: 'Eleraqy123',
      }),
    ).toEqual({})

    // Non-digits rejected
    expect(
      validateLegacyDeviceDraft({
        ...draft,
        serial_number: 'ABC123',
        sim_number: '01011110000',
        username: 'Eleraqy123',
      }),
    ).toEqual({
      serial_number: 'السريال أرقام فقط',
    })

    // Both entered (same or different) -> valid
    expect(
      validateLegacyDeviceDraft({
        ...draft,
        serial_number: '1000001',
        physical_serial: '2000001',
        sim_number: '01011110000',
        username: 'Eleraqy123',
      }),
    ).toEqual({})
  })

  it('auto-fills the empty serial field in the register payload when only one is entered', () => {
    const onlyPhysical = toRegisterDevicePayload({
      ...emptyLegacyDeviceDraft(),
      serial_number: '',
      physical_serial: '2000009',
      sim_number: '01011110009',
      username: 'Eleraqy129',
    })
    expect(onlyPhysical.serial_number).toBe('2000009')
    expect(onlyPhysical.physical_serial).toBe('2000009')

    const onlySoft = toRegisterDevicePayload({
      ...emptyLegacyDeviceDraft(),
      serial_number: '1000009',
      physical_serial: '',
      sim_number: '01011110009',
      username: 'Eleraqy129',
    })
    expect(onlySoft.serial_number).toBe('1000009')
    expect(onlySoft.physical_serial).toBe('1000009')
  })

  it('requires remaining installment count and amount together', () => {
    const draft = {
      ...emptyLegacyDeviceDraft(),
      serial_number: '1000001',
      physical_serial: '2000001',
      sim_number: '01011110000',
      username: 'Eleraqy123',
      has_remaining_installments: true,
    }

    expect(validateLegacyDeviceDraft(draft)).toEqual({
      remaining_installment_count: 'عدد الأقساط المتبقية مطلوب',
      installment_amount: 'قيمة القسط مطلوبة',
    })

    expect(
      validateLegacyDeviceDraft({
        ...draft,
        remaining_installment_count: '3',
        installment_amount: '500',
      }),
    ).toEqual({})
  })

  it('requires a renewal date for annual contracts', () => {
    const draft = {
      ...emptyLegacyDeviceDraft(),
      serial_number: '1000001',
      physical_serial: '2000001',
      sim_number: '01011110000',
      username: 'Eleraqy123',
      renewal_type: 'annual' as const,
      subscription_renewal_date: '',
    }

    expect(validateLegacyDeviceDraft(draft)).toEqual({
      subscription_renewal_date: 'تاريخ التجديد مطلوب',
    })
  })

  it('treats a list as complete only when every row is valid', () => {
    expect(legacyDevicesAreComplete([])).toBe(false)
    expect(
      legacyDevicesAreComplete([
        {
          ...emptyLegacyDeviceDraft(),
          key: 'a',
          origin: 'legacy',
          serial_number: '1000001',
          physical_serial: '2000001',
          sim_number: '01011110000',
          username: 'Eleraqy123',
        },
        emptyLegacyDeviceDraft(),
      ]),
    ).toBe(false)
  })

  it('treats a row as filled when either serial is started', () => {
    expect(isLegacyDeviceRowFilled(emptyLegacyDeviceDraft())).toBe(false)
    expect(
      isLegacyDeviceRowFilled({
        ...emptyLegacyDeviceDraft(),
        physical_serial: '2000001',
      }),
    ).toBe(true)
  })

  it('sends soft and physical serials in the register payload', () => {
    expect(
      toRegisterDevicePayload({
        ...emptyLegacyDeviceDraft(),
        serial_number: '1000001',
        physical_serial: '2000001',
        sim_number: '01011110000',
        username: 'Eleraqy123',
        renewal_type: 'annual',
        subscription_renewal_date: '2027-10-21',
        has_remaining_installments: true,
        remaining_installment_count: '3',
        installment_amount: '500',
        first_due_date: '2026-10-21',
      }),
    ).toEqual({
      origin: 'legacy',
      serial_number: '1000001',
      physical_serial: '2000001',
      sim_number: '01011110000',
      username: 'Eleraqy123',
      renewal_type: 'annual',
      subscription_renewal_date: '2027-10-21',
      remaining_installment_count: 3,
      installment_amount: 500,
      interval_type: 'monthly',
      first_due_date: '2026-10-21',
    })
  })

  it('sends weekly interval_type in the register payload when selected', () => {
    expect(
      toRegisterDevicePayload({
        ...emptyLegacyDeviceDraft(),
        serial_number: '1000002',
        physical_serial: '2000002',
        sim_number: '01011110001',
        username: 'Eleraqy124',
        renewal_type: 'annual',
        subscription_renewal_date: '2027-10-21',
        has_remaining_installments: true,
        remaining_installment_count: '4',
        installment_amount: '250',
        interval_type: 'weekly',
        first_due_date: '2026-10-21',
      }),
    ).toEqual({
      origin: 'legacy',
      serial_number: '1000002',
      physical_serial: '2000002',
      sim_number: '01011110001',
      username: 'Eleraqy124',
      renewal_type: 'annual',
      subscription_renewal_date: '2027-10-21',
      remaining_installment_count: 4,
      installment_amount: 250,
      interval_type: 'weekly',
      first_due_date: '2026-10-21',
    })
  })
})
