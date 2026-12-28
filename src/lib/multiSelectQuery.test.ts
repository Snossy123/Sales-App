import { describe, expect, it } from 'vitest'
import {
  buildQueryUrl,
  parseMultiIntParam,
  parseMultiParam,
  serializeMultiParam,
  setMultiParam,
  toggleMultiValue,
} from './multiSelectQuery'
import { buildDepartmentDashboard } from './departmentDashboard'

describe('multiSelectQuery', () => {
  it('round-trips comma-separated and repeated URL parameters with deduplication', () => {
    const params = new URLSearchParams('state=sellable,sold&state=sold,custody&department=1,2')
    expect(parseMultiParam(params, 'state')).toEqual(['sellable', 'sold', 'custody'])
    expect(parseMultiIntParam(params, 'department', ['administration_id'])).toEqual([1, 2])
    expect(serializeMultiParam(['sellable', 'sold', 'sellable', ''])).toBe('sellable,sold')

    const updated = setMultiParam(params, 'state', ['transfer', 'maintenance'])
    expect(updated.get('state')).toBe('transfer,maintenance')
    expect(toggleMultiValue(['a', 'b'], 'b')).toEqual(['a'])
    expect(toggleMultiValue(['a'], 'c')).toEqual(['a', 'c'])
  })

  it('builds deterministic deep-link URLs omitting empty entries', () => {
    const url = buildQueryUrl('/inventory/units', {
      department: 1,
      branch: [2, 3],
      state: ['sellable', 'sold'],
      active_only: true,
      empty: '',
      off: false,
      none: null,
    })
    expect(url).toBe('/inventory/units?department=1&branch=2%2C3&state=sellable%2Csold&active_only=1')
  })
})

describe('management dashboard deep-link parity', () => {
  it('gives every card a unique deep-link encoding exact BRD state sets', () => {
    const data = buildDepartmentDashboard(
      {
        id: 1,
        name: 'Giza',
        name_ar: 'الجيزة',
        code: 'GIZ',
        administration_stock: {
          administration_id: 1,
          quantity: 388,
          pending: 125,
          distributed: 263,
          breakdown: {
            available: 131,
            sold: 94,
            in_custody: 7,
            reserved: 13,
            other: 18,
          },
        },
      },
      [
        { id: 10, name: 'IMB', name_ar: 'امبابة', code: 'IMB', is_active: true },
        { id: 11, name: 'OCT', name_ar: 'اكتوبر', code: 'OCT', is_active: true },
        { id: 12, name: 'OSM', name_ar: 'اوسيم', code: 'OSM', is_active: true },
      ],
      [],
      { inventory: true, inventoryUnits: true, branches: true },
    )

    const allLinks = [...data.kpis.map((k) => k.to), ...data.healthCards.map((h) => h.to)]
    expect(allLinks.every(Boolean)).toBe(true)
    expect(new Set(allLinks).size).toBe(allLinks.length)

    // Total includes central_available + all 6 branch state keys
    expect(data.kpis[0].to).toContain('central_available')
    expect(data.kpis[0].to).toContain('sellable')
    expect(data.kpis[0].trendText).toContain('المركزي غير المتاح غير محسوب')

    // Distributed != sellable
    expect(data.kpis[2].to).not.toBe(data.healthCards[0].to)
    expect(data.kpis[2].to).not.toContain('central_available')

    // Custody != Other, and percentages are consistently shown
    expect(data.healthCards[2].to).not.toBe(data.healthCards[4].to)
    expect(data.healthCards[2].subtitle).toContain('3%')
    expect(data.healthCards[4].subtitle).toContain('7%')

    // Transfer/maintenance requests both states
    expect(data.healthCards[3].to).toContain('transfer%2Cmaintenance')
  })
})
