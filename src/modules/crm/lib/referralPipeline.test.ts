import { describe, expect, it } from 'vitest'
import type { ReferralLead } from '../../../api/types'
import {
  buildPipelineVisibleAgents,
  computePipelineMetrics,
  filterPipelineLeads,
  parseUrlEmployeeFilter,
  resolveActiveAgentFilter,
  resolvePipelineAccess,
} from './referralPipeline'

function makeLead(overrides: Partial<ReferralLead> & { id: number }): ReferralLead {
  return {
    phone: `0100000000${overrides.id}`,
    name: `Lead ${overrides.id}`,
    status: 'no_answer',
    created_by: 10,
    assigned_to: 10,
    assignee: { id: 10, name: 'سارة' },
    ...overrides,
  } as ReferralLead
}

describe('referralPipeline own-only vs manager scoping', () => {
  const sampleLeads: ReferralLead[] = [
    makeLead({ id: 1, assigned_to: 10, created_by: 10, status: 'installed', assignee: { id: 10, name: 'سارة' } }),
    makeLead({ id: 2, assigned_to: 10, created_by: 10, status: 'installation_scheduled', assignee: { id: 10, name: 'سارة' } }),
    makeLead({ id: 3, assigned_to: 20, created_by: 20, status: 'installed', assignee: { id: 20, name: 'أحمد' } }),
    makeLead({ id: 4, assigned_to: 20, created_by: 20, status: 'no_answer', assignee: { id: 20, name: 'أحمد' } }),
  ]

  const sampleDue: ReferralLead[] = [
    makeLead({ id: 5, assigned_to: 10, created_by: 10, status: 'no_answer', assignee: { id: 10, name: 'سارة' } }),
    makeLead({ id: 6, assigned_to: 20, created_by: 20, status: 'no_answer', assignee: { id: 20, name: 'أحمد' } }),
  ]

  it('fails closed to own-only before the server confirms can_view_all', () => {
    const access = resolvePipelineAccess({ id: 10 }, null)
    expect(access).toEqual({ canViewAll: false, lockedEmployeeId: 10 })
    expect(buildPipelineVisibleAgents(access, sampleLeads)).toEqual([])
    expect(resolveActiveAgentFilter(access, 'all')).toBe(10)
    expect(resolveActiveAgentFilter(access, 20)).toBe(10)
  })

  it('locks a regular employee to self, hides all other agents, ignores spoofed URL employee_id, and scopes KPIs', () => {
    const access = resolvePipelineAccess(
      { id: 10 },
      { can_view_all: false, locked_employee_id: 10 },
    )

    expect(access.canViewAll).toBe(false)
    expect(access.lockedEmployeeId).toBe(10)
    expect(parseUrlEmployeeFilter('20', access)).toBe(10)
    expect(parseUrlEmployeeFilter('all', access)).toBe(10)
    expect(resolveActiveAgentFilter(access, 20)).toBe(10)
    expect(buildPipelineVisibleAgents(access, sampleLeads)).toEqual([])

    const visible = filterPipelineLeads(sampleLeads, 20, access)
    expect(visible.map((l) => l.id)).toEqual([1, 2])
    expect(visible.some((l) => l.assigned_to === 20)).toBe(false)

    const metrics = computePipelineMetrics(visible, sampleDue, access, 20)
    expect(metrics).toEqual({
      total: 2,
      dueToday: 1,
      scheduled: 1,
      installed: 1,
      conversionRate: '50.0%',
    })
  })

  it('allows a manager with can_view_all: true to see all agents and filter by employee_id', () => {
    const access = resolvePipelineAccess(
      { id: 1 },
      { can_view_all: true, locked_employee_id: null },
    )

    expect(access.canViewAll).toBe(true)
    expect(access.lockedEmployeeId).toBeNull()
    expect(buildPipelineVisibleAgents(access, sampleLeads)).toEqual([
      { id: 10, name: 'سارة' },
      { id: 20, name: 'أحمد' },
    ])

    // All employees
    const allVisible = filterPipelineLeads(sampleLeads, 'all', access)
    expect(allVisible).toHaveLength(4)
    expect(computePipelineMetrics(allVisible, sampleDue, access, 'all')).toEqual({
      total: 4,
      dueToday: 2,
      scheduled: 1,
      installed: 2,
      conversionRate: '50.0%',
    })

    // Filtered to employee 20 via URL
    const filteredId = parseUrlEmployeeFilter('20', access)
    expect(filteredId).toBe(20)
    const filtered = filterPipelineLeads(sampleLeads, filteredId, access)
    expect(filtered.map((l) => l.id)).toEqual([3, 4])
    expect(computePipelineMetrics(filtered, sampleDue, access, filteredId)).toEqual({
      total: 2,
      dueToday: 1,
      scheduled: 0,
      installed: 1,
      conversionRate: '50.0%',
    })
  })
})
