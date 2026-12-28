import { describe, expect, it } from 'vitest'
import { describeDeviceSerials, isTemporaryStockImei, resolveInventoryUnitSerial } from './deviceSerials'
import { resolveLineDiscountPercent } from './contractFields'
import type { SalesInvoice, SalesInvoiceLine } from '../api/types'

describe('describeDeviceSerials', () => {
  it('shows primary and changed serial when physical_serial differs from serial_number', () => {
    const info = describeDeviceSerials({
      physical_serial: '356153590000000',
      serial_number: '8617680790000000',
    })

    expect(info.changed).toBe(true)
    expect(info.primary).toBe('356153590000000')
    expect(info.current).toBe('8617680790000000')
    expect(info.label).toBe('السيريال الأساسية: 356153590000000 — تم تغييرها إلى: 8617680790000000')
  })

  it('shows only primary serial when serials match', () => {
    const info = describeDeviceSerials({
      physical_serial: '356153590000000',
      serial_number: '356153590000000',
    })

    expect(info.changed).toBe(false)
    expect(info.label).toBe('السيريال الأساسية: 356153590000000')
  })
})

describe('resolveLineDiscountPercent', () => {
  it('calculates 50% discount from line unit_price and discount', () => {
    const line = {
      id: 1,
      quantity: 1,
      unit_price: 1700,
      discount: 850,
      line_total: 850,
    } as SalesInvoiceLine
    const invoice = { id: 1, total: 850 } as SalesInvoice

    expect(resolveLineDiscountPercent(line, invoice)).toBe(50)
  })

  it('returns 0 when no discount is applied', () => {
    const line = {
      id: 1,
      quantity: 1,
      unit_price: 850,
      discount: 0,
      line_total: 850,
    } as SalesInvoiceLine
    const invoice = { id: 1, total: 850 } as SalesInvoice

    expect(resolveLineDiscountPercent(line, invoice)).toBe(0)
  })
})

describe('resolveInventoryUnitSerial', () => {
  it('detects 17-digit 356 temporary stock IMEIs', () => {
    expect(isTemporaryStockImei('35681899892336754')).toBe(true)
    expect(isTemporaryStockImei('356153590000000')).toBe(false)
    expect(isTemporaryStockImei('867530010000001')).toBe(false)
    expect(isTemporaryStockImei(null)).toBe(false)
  })

  it('prefers real serial_number or physical_serial without temporary badge', () => {
    expect(
      resolveInventoryUnitSerial({
        serial_number: '8617680790000000',
        physical_serial: '35681899892336754',
        imei: '35681899892336754',
      }),
    ).toEqual({
      value: '8617680790000000',
      isTemporary: false,
      isFallbackImei: false,
      label: null,
      title: null,
    })

    expect(
      resolveInventoryUnitSerial({
        serial_number: null,
        physical_serial: '356153590000000',
        imei: '35681899892336754',
      }),
    ).toEqual({
      value: '356153590000000',
      isTemporary: false,
      isFallbackImei: false,
      label: null,
      title: null,
    })
  })

  it('marks fallback 17-digit 356 IMEI as temporary stock code', () => {
    const info = resolveInventoryUnitSerial({
      serial_number: null,
      physical_serial: null,
      imei: '35681899892336754',
    })

    expect(info.value).toBe('35681899892336754')
    expect(info.isTemporary).toBe(true)
    expect(info.isFallbackImei).toBe(true)
    expect(info.label).toBe('معرّف مؤقت')
    expect(info.title).toContain('356')
  })

  it('labels non-356 fallback IMEI as IMEI and returns dash when empty', () => {
    const imeiOnly = resolveInventoryUnitSerial({
      serial_number: '',
      physical_serial: ' ',
      imei: '867530010000001',
    })
    expect(imeiOnly.isTemporary).toBe(false)
    expect(imeiOnly.isFallbackImei).toBe(true)
    expect(imeiOnly.label).toBe('IMEI')

    expect(resolveInventoryUnitSerial({})).toEqual({
      value: '—',
      isTemporary: false,
      isFallbackImei: false,
      label: null,
      title: null,
    })
  })
})
