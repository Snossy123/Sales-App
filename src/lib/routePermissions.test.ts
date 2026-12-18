import { describe, expect, it } from 'vitest'
import {
  resolveRoutePermissions,
  ROUTE_PERMISSIONS,
  userCanAccessByPermissions,
} from './routePermissions'

describe('routePermissions', () => {
  it('resolves management, sections, departments, and sync-debug permissions', () => {
    expect(ROUTE_PERMISSIONS['/sync-debug']).toBe('sync.manage')
    expect(resolveRoutePermissions('/sync-debug')).toEqual(['sync.manage'])
    expect(resolveRoutePermissions('/sync-debug/')).toEqual(['sync.manage'])

    expect(resolveRoutePermissions('/gps/management')).toEqual(['branches.manage'])
    expect(resolveRoutePermissions('/sections')).toEqual(['branches.manage'])
    expect(resolveRoutePermissions('/departments')).toEqual(['branches.manage'])
    expect(resolveRoutePermissions('/departments/14')).toEqual(['branches.manage'])
    expect(resolveRoutePermissions('/branches/5')).toEqual(['branches.manage'])
  })

  it('resolves decoupled service, template, hrm, invoice, and admin settings routes', () => {
    expect(resolveRoutePermissions('/services')).toEqual(['services.view'])
    expect(resolveRoutePermissions('/services/add')).toEqual(['services.add'])
    expect(resolveRoutePermissions('/services/12/edit')).toEqual(['services.edit'])
    expect(resolveRoutePermissions('/services/12')).toEqual(['services.view'])

    expect(resolveRoutePermissions('/contract-templates')).toEqual(['contract_templates.view'])
    expect(resolveRoutePermissions('/contract-templates/default')).toEqual(['contract_templates.view'])

    expect(resolveRoutePermissions('/admin/settings')).toEqual(['system.settings.manage'])
    expect(resolveRoutePermissions('/hrm')).toEqual(['hrm.dashboard.view'])
    expect(resolveRoutePermissions('/hrm/employees')).toEqual(['hr.employees.manage'])
    expect(resolveRoutePermissions('/hrm/reports')).toEqual(['hrm.reports.view'])
    expect(resolveRoutePermissions('/hrm/settings')).toEqual(['hrm.settings.manage'])

    expect(resolveRoutePermissions('/invoices/55/contract-print')).toEqual([
      'sales.invoices.view',
      'review.view_contracts',
    ])
    expect(resolveRoutePermissions('/invoices/55/ownership-transfer-contract')).toEqual([
      'sales.invoices.view',
      'review.view_contracts',
    ])
    expect(resolveRoutePermissions('/invoices/55/service-contract/2')).toEqual([
      'sales.invoices.view',
      'review.view_contracts',
    ])
    expect(resolveRoutePermissions('/invoices/55/warranty-card')).toEqual([
      'sales.invoices.view',
      'review.view_contracts',
    ])
    expect(resolveRoutePermissions('/invoices/55/edit')).toEqual([
      'sales.invoices.edit',
    ])
    expect(resolveRoutePermissions('/contracts/55')).toBeNull()
    expect(resolveRoutePermissions('/unknown/route')).toBeNull()
  })

  it('evaluates userCanAccessByPermissions cleanly', () => {
    expect(userCanAccessByPermissions(['sync.manage'], null)).toBeNull()
    expect(userCanAccessByPermissions(undefined, ['sync.manage'])).toBeNull()
    expect(userCanAccessByPermissions([], ['sync.manage'])).toBeNull()
    expect(userCanAccessByPermissions(['branches.manage'], ['sync.manage'])).toBe(false)
    expect(userCanAccessByPermissions(['sync.manage'], ['sync.manage'])).toBe(true)
    expect(userCanAccessByPermissions(['review.view_contracts'], ['sales.invoices.view', 'review.view_contracts'])).toBe(
      true,
    )
  })
})
