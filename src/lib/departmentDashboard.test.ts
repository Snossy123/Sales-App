import { describe, expect, it } from 'vitest'
import type { Administration, Branch } from '../api/types'
import { buildDepartmentDashboard } from './departmentDashboard'

function makeAdmin(overrides: Partial<Administration['administration_stock']> = {}): Administration {
  return {
    id: 2,
    name: 'Giza',
    name_ar: 'إدارة الجيزة',
    code: 'GIZ',
    is_active: true,
    administration_stock: {
      administration_id: 2,
      quantity: 378,
      pending: 175,
      distributed: 203,
      breakdown: {
        available: 115,
        sold: 62,
        reserved: 8,
        in_custody: 18,
        other: 0,
      },
      ...overrides,
    },
  }
}

const sampleBranches: Branch[] = [
  { id: 10, administration_id: 2, name: 'Imbaba', name_ar: 'امبابة', code: 'IMB', address: 'الجيزة - امبابة', is_active: true },
  { id: 11, administration_id: 2, name: 'Dokki', name_ar: 'الدقي', code: 'DOK', address: 'الجيزة - الدقي', is_active: true },
  { id: 12, administration_id: 2, name: 'Oseem', name_ar: 'أوسيم', code: 'OSM', address: 'الجيزة - أوسيم', is_active: false },
]

describe('buildDepartmentDashboard', () => {
  it('reconciles distributed breakdown and avoids duplicating numbers across rows', () => {
    const dashboard = buildDepartmentDashboard(makeAdmin(), sampleBranches)

    expect(dashboard.totalBranches).toBe(3)
    expect(dashboard.distributedTotal).toBe(203)
    expect(dashboard.totalDevices).toBe(378)

    // Row 1 has 4 KPIs with sell-through percentage instead of raw sold count
    expect(dashboard.kpis.map((k) => k.value)).toEqual(['378', '175', '203', '31%'])
    expect(dashboard.kpis[0].trendText).toContain('2 فرع نشط من 3')

    // Row 2 has 4 health cards when other === 0 and sums to distributedTotal (203)
    expect(dashboard.healthCards).toHaveLength(4)
    expect(dashboard.healthCards.map((c) => c.value)).toEqual(['115', '62', '18', '8'])
    const healthSum = dashboard.healthCards.reduce((sum, c) => sum + Number(c.value), 0)
    expect(healthSum).toBe(dashboard.distributedTotal)

    // No duplicated raw counts between Row 1 and Row 2
    const row1Values = new Set(dashboard.kpis.map((k) => k.value))
    for (const card of dashboard.healthCards) {
      expect(row1Values.has(card.value)).toBe(false)
    }
  })

  it('shows the 5th card only when breakdown.other > 0', () => {
    const admin = makeAdmin({
      quantity: 20,
      pending: 5,
      distributed: 15,
      breakdown: {
        available: 5,
        sold: 4,
        reserved: 2,
        in_custody: 3,
        other: 1,
      },
    })

    const dashboard = buildDepartmentDashboard(admin, sampleBranches)
    expect(dashboard.healthCards).toHaveLength(5)
    expect(dashboard.healthCards[4].label).toBe('حالات أخرى')
    expect(dashboard.healthCards[4].value).toBe('1')
    const sum = dashboard.healthCards.reduce((acc, c) => acc + Number(c.value), 0)
    expect(sum).toBe(15)
  })
})
