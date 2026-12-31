import type { AuthUser, PaginatedResponse, ReferralLead } from '../../../api/types'

export type PipelineAgentFilter = 'all' | number

export interface ReferralLeadsPipelineResponse extends PaginatedResponse<ReferralLead> {
  can_view_all?: boolean
  locked_employee_id?: number | null
}

export interface PipelineAccessScope {
  canViewAll: boolean
  lockedEmployeeId: number | null
}

/**
 * Fail-closed pipeline access resolver:
 * Only grants "view all employees" when the server explicitly confirms `can_view_all: true`.
 */
export function resolvePipelineAccess(
  user: Pick<AuthUser, 'id'> | null | undefined,
  response?: Pick<ReferralLeadsPipelineResponse, 'can_view_all' | 'locked_employee_id'> | null,
): PipelineAccessScope {
  if (response?.can_view_all === true) {
    return { canViewAll: true, lockedEmployeeId: null }
  }

  return {
    canViewAll: false,
    lockedEmployeeId: response?.locked_employee_id ?? user?.id ?? null,
  }
}

export function resolvePipelineOwnerId(lead: ReferralLead): number | null {
  return lead.assigned_to ?? lead.assignee?.id ?? lead.created_by ?? null
}

/**
 * Always locks regular employees to their own user ID, ignoring `'all'` or any spoofed `employee_id`.
 */
export function resolveActiveAgentFilter(
  access: PipelineAccessScope,
  requested: PipelineAgentFilter,
): PipelineAgentFilter {
  if (!access.canViewAll) {
    return access.lockedEmployeeId ?? 'all'
  }
  return requested
}

/**
 * Parses `?employee_id=...` from the URL safely — returns `'all'` when missing or invalid,
 * and ALWAYS ignores it when `!access.canViewAll`.
 */
export function parseUrlEmployeeFilter(
  rawEmployeeId: string | null | undefined,
  access: PipelineAccessScope,
): PipelineAgentFilter {
  if (!access.canViewAll) {
    return access.lockedEmployeeId ?? 'all'
  }
  if (!rawEmployeeId) return 'all'
  const parsed = Number(rawEmployeeId)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 'all'
}

/**
 * Only managers/view-all users see other employees in the toolbar.
 * Regular employees see zero other-employee options (and "كل الموظفين" is hidden in the UI).
 */
export function buildPipelineVisibleAgents(
  access: PipelineAccessScope,
  leads: ReferralLead[],
): Array<{ id: number; name: string }> {
  if (!access.canViewAll) {
    return []
  }

  const map = new Map<number, string>()
  for (const lead of leads) {
    const id = resolvePipelineOwnerId(lead)
    const name = lead.assignee?.name ?? lead.creator?.name
    if (id && name) map.set(id, name)
  }
  return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
}

export function filterPipelineLeads(
  leads: ReferralLead[],
  activeFilter: PipelineAgentFilter,
  access: PipelineAccessScope,
): ReferralLead[] {
  if (!access.canViewAll) {
    if (access.lockedEmployeeId == null) return []
    return leads.filter((lead) => resolvePipelineOwnerId(lead) === access.lockedEmployeeId)
  }

  if (activeFilter === 'all') return leads
  return leads.filter((lead) => resolvePipelineOwnerId(lead) === activeFilter)
}

export function computePipelineMetrics(
  visibleLeads: ReferralLead[],
  dueLeads: ReferralLead[],
  access: PipelineAccessScope,
  activeFilter: PipelineAgentFilter,
): {
  total: number
  dueToday: number
  scheduled: number
  installed: number
  conversionRate: string
} {
  const total = visibleLeads.length
  const installed = visibleLeads.filter((lead) => lead.status === 'installed').length
  const scheduled = visibleLeads.filter((lead) => lead.status === 'installation_scheduled').length
  const scopedDue = filterPipelineLeads(dueLeads, activeFilter, access)

  return {
    total,
    dueToday: scopedDue.length,
    scheduled,
    installed,
    conversionRate: total > 0 ? `${((installed / total) * 100).toFixed(1)}%` : '0%',
  }
}
