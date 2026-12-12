import { describe, expect, it } from 'vitest'
import type { AuthUser, SalesInvoice } from '../api/types'
import { getUserRole, isAnyAdmin, userCanCrud, userCanPerform, userHasPermission } from './access'
import { canExchangeContract, canReturnContract } from './contractCases'
import type { CrmPageVisibilityContext } from './crmPageVisibility'
import { canAccessRoute, getDefaultRoute, getNavEntriesForUser } from './permissions'
import {
  userHasAccountingAccess,
  userHasAnyPermissionPrefix,
  userHasReviewAccess,
} from './permissionChecks'

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 1,
    name: 'Tester',
    email: 't@example.com',
    organization_id: 1,
    permissions: [],
    roles: [],
    ...overrides,
  }
}

describe('permissionChecks', () => {
  it('detects permission prefixes and accounting access', () => {
    expect(userHasAnyPermissionPrefix(null, 'review')).toBe(false)
    expect(userHasReviewAccess(user({ permissions: ['review.invoices.approve'] }))).toBe(true)
    expect(userHasReviewAccess(user())).toBe(false)
    expect(
      userHasAccountingAccess(user({ permissions: ['accounting.access_accounting_module'] })),
    ).toBe(true)
    expect(userHasAccountingAccess(user({ permissions: ['review.invoices.approve'] }))).toBe(false)
  })
})

describe('access', () => {
  it('checks exact permissions', () => {
    expect(userHasPermission(null, 'crm.leads.manage')).toBe(false)
    expect(userHasPermission(user({ permissions: ['crm.leads.manage'] }), 'crm.leads.manage')).toBe(
      true,
    )
  })

  it('resolves demo role first, then named roles and permissions', () => {
    expect(getUserRole(null)).toBe('sales')
    expect(getUserRole(user({ demo_role: 'collector' }))).toBe('collector')
    expect(getUserRole(user({ roles: [{ id: 1, name: 'Admin' }] }))).toBe('super_admin')
    expect(getUserRole(user({ permissions: ['crm.leads.manage'] }))).toBe('crm')
  })

  it('treats only admin demo roles as any-admin', () => {
    expect(isAnyAdmin(user({ demo_role: 'admin' }))).toBe(true)
    expect(isAnyAdmin(user({ demo_role: 'super_admin' }))).toBe(true)
    expect(isAnyAdmin(user({ demo_role: 'sales' }))).toBe(false)
  })

  it('does not grant customer or distributor delete from manage or the admin role', () => {
    const manager = user({
      roles: [{ id: 2, name: 'AdministrationManager' }],
      permissions: ['customers.manage', 'distributors.manage', 'settings.manage', 'collection_accounts.manage'],
    })

    expect(userCanCrud(manager, 'customers', 'view')).toBe(true)
    expect(userCanCrud(manager, 'customers', 'add')).toBe(true)
    expect(userCanCrud(manager, 'customers', 'edit')).toBe(true)
    expect(userCanCrud(manager, 'customers', 'delete')).toBe(false)
    expect(userCanCrud(manager, 'distributors', 'delete')).toBe(false)
    expect(userCanCrud(manager, 'services', 'delete')).toBe(false)
    expect(userCanCrud(manager, 'collection_accounts', 'edit')).toBe(true)
    expect(userCanCrud(manager, 'collection_accounts', 'delete')).toBe(false)
    expect(userCanCrud(user({ permissions: ['collection_accounts.delete'], demo_role: 'sales' }), 'collection_accounts', 'delete')).toBe(true)
    expect(userCanCrud(user({ permissions: ['customers.delete'], demo_role: 'sales' }), 'customers', 'delete')).toBe(true)
    expect(userCanCrud(user({ roles: [{ id: 1, name: 'Admin' }] }), 'customers', 'delete')).toBe(true)
  })

  it('enforces strict action and branch custody permissions for scoped managers', () => {
    const managerWithoutStrict = user({
      roles: [{ id: 2, name: 'AdministrationManager' }],
      permissions: ['dashboard.view'],
    })
    const managerWithCustody = user({
      roles: [{ id: 2, name: 'BranchManager' }],
      permissions: ['inventory.branch.receive.add', 'inventory.branch.issue.add'],
    })

    for (const key of [
      'payments.refund',
      'roles.manage',
      'trash.force_delete',
      'sales.invoices.delete',
      'sales.invoices.edit_before_review',
    ]) {
      expect(userCanPerform(managerWithoutStrict, key)).toBe(false)
      expect(userCanPerform(user({ roles: [{ id: 1, name: 'Admin' }] }), key)).toBe(true)
    }

    expect(userCanPerform(managerWithoutStrict, 'inventory.branch.receive.add')).toBe(false)
    expect(userCanPerform(managerWithCustody, 'inventory.branch.receive.add')).toBe(true)
    expect(userCanPerform(managerWithCustody, 'inventory.branch.issue.add')).toBe(true)
  })
})

function navLabels(account: AuthUser, visibility?: CrmPageVisibilityContext): string[] {
  return getNavEntriesForUser(account, visibility).flatMap((entry) =>
    entry.type === 'item' ? [entry.item.label] : entry.group.items.map((item) => item.label),
  )
}

describe('user manual access', () => {
  it('opens the manual for system admins and managers only', () => {
    const systemAdmin = user({ roles: [{ id: 1, name: 'Admin' }] })
    const administrationManager = user({ roles: [{ id: 2, name: 'AdministrationManager' }] })
    const branchManager = user({ roles: [{ id: 3, name: 'BranchManager' }] })
    const sales = user({ roles: [{ id: 4, name: 'Sales' }], permissions: ['dashboard.view'] })

    expect(canAccessRoute('/help/manual', systemAdmin)).toBe(true)
    expect(canAccessRoute('/help/manual', administrationManager)).toBe(true)
    expect(canAccessRoute('/help/manual', branchManager)).toBe(true)
    expect(canAccessRoute('/help/manual', sales)).toBe(false)

    expect(navLabels(branchManager)).toContain('دليل الاستخدام')
    expect(navLabels(sales)).not.toContain('دليل الاستخدام')
  })

  it('opens messages for every authenticated staff role without an extra permission', () => {
    const staffRoles: AuthUser['demo_role'][] = [
      'super_admin',
      'admin',
      'sales',
      'reviewer',
      'collector',
      'call_center',
      'crm',
      'hr_manager',
      'accountant',
      'support',
    ]

    for (const demoRole of staffRoles) {
      const account = user({ demo_role: demoRole, permissions: [] })
      expect(canAccessRoute('/messages', account)).toBe(true)
      expect(navLabels(account)).toContain('الرسائل')
    }
  })

  it('hides CRM tasks and activities for the current administration', () => {
    const crm = user({ demo_role: 'admin' })
    const hidden = {
      departmentId: 4,
      departments: [{ id: 4, settings: { crm_tasks_enabled: false, crm_activities_enabled: false } }],
    }
    const visibleSibling = {
      departmentId: 5,
      departments: [
        { id: 4, settings: { crm_tasks_enabled: false, crm_activities_enabled: false } },
        { id: 5, settings: { crm_tasks_enabled: true, crm_activities_enabled: true } },
      ],
    }

    expect(canAccessRoute('/crm/tasks', crm, hidden)).toBe(false)
    expect(canAccessRoute('/crm/activities', crm, hidden)).toBe(false)
    expect(canAccessRoute('/crm/call-logs', crm, hidden)).toBe(true)
    expect(navLabels(crm, hidden)).not.toContain('المهام')
    expect(navLabels(crm, hidden)).not.toContain('الأنشطة')
    expect(navLabels(crm, visibleSibling)).toContain('المهام')
    expect(navLabels(crm, visibleSibling)).toContain('الأنشطة')
  })
})

describe('CRM screen permissions', () => {
  it('hides an analytics screen when its permission is off, even if the older lead permission is on', () => {
    const crm = user({
      demo_role: 'crm',
      permissions: ['crm.access_all_leads', 'crm.access_own_leads', 'crm.reports.referrals'],
    })

    expect(canAccessRoute('/crm/reports', crm)).toBe(true)
    expect(canAccessRoute('/crm/reports/leaderboard', crm)).toBe(false)
    expect(canAccessRoute('/crm/ceo', crm)).toBe(false)
    expect(navLabels(crm)).toContain('تقارير الترشيحات')
    expect(navLabels(crm)).not.toContain('لوحة المتصدرين')
    expect(navLabels(crm)).not.toContain('لوحة المدير')
  })

  it('hides CRM screens for a manager who no longer has that permission', () => {
    const manager = user({
      demo_role: 'admin',
      roles: [{ id: 2, name: 'AdministrationManager' }],
      permissions: ['dashboard.view', 'crm.reports.referrals', 'users.manage'],
    })

    expect(canAccessRoute('/crm/reports', manager)).toBe(true)
    expect(canAccessRoute('/crm/reports/leaderboard', manager)).toBe(false)
    expect(canAccessRoute('/admin/users', manager)).toBe(true)
    expect(canAccessRoute('/admin/roles/6/permissions', manager)).toBe(true)
    expect(navLabels(manager)).toContain('تقارير الترشيحات')
    expect(navLabels(manager)).not.toContain('لوحة المتصدرين')
  })
})


describe('administration role overrides', () => {
  it('opens the override screen without roles.manage', () => {
    const manager = user({
      roles: [{ id: 2, name: 'AdministrationManager' }],
      data_scope: 'administration',
      permissions: ['users.manage', 'dashboard.view'],
    })
    const administrationSales = user({
      demo_role: 'sales',
      data_scope: 'administration',
      permissions: ['users.manage'],
    })
    const branchSales = user({
      demo_role: 'sales',
      data_scope: 'branch',
      permissions: ['users.manage'],
    })

    expect(canAccessRoute('/admin/roles/6/permissions', manager)).toBe(true)
    expect(canAccessRoute('/admin/roles/6/permissions', administrationSales)).toBe(true)
    expect(canAccessRoute('/admin/roles/6/permissions', branchSales)).toBe(false)
  })
})

describe('expense request detail access', () => {
  it('lets an expense submitter open the request and its details without review permissions', () => {
    const submitter = user({ permissions: ['expenses.submit'], demo_role: 'sales' })
    expect(canAccessRoute('/expenses/new', submitter)).toBe(true)
    expect(canAccessRoute('/review/expenses/123', submitter)).toBe(true)
    expect(canAccessRoute('/review/expenses/123/', submitter)).toBe(true)
    expect(canAccessRoute('/review/expenses', submitter)).toBe(false)
  })

  it('does not grant expense detail access to an unrelated employee', () => {
    expect(canAccessRoute('/review/expenses/123', user({ permissions: ['dashboard.view'], demo_role: 'sales' }))).toBe(false)
  })
})


describe('expense edit and delete permissions', () => {
  it('opens expense details for users granted either independent management permission', () => {
    for (const permission of ['expenses.edit', 'expenses.delete']) {
      expect(canAccessRoute('/review/expenses/123', user({ permissions: [permission], demo_role: 'sales' }))).toBe(true)
    }
  })
})

describe('contract action access', () => {
  const invoice = {
    review_status: 'approved',
    contract_status: 'active',
  } as SalesInvoice

  it('requires contract read permission for printing', () => {
    const sales = user({ permissions: ['customers.view'], demo_role: 'sales' })
    const collector = user({ permissions: [], demo_role: 'collector' })

    expect(canAccessRoute('/contracts/12', sales)).toBe(true)
    expect(canAccessRoute('/invoices/12/contract-print', sales)).toBe(false)
    expect(canAccessRoute('/invoices/12/service-contract/3', sales)).toBe(false)
    expect(canAccessRoute('/invoices/12/ownership-transfer-contract', collector)).toBe(false)
    for (const path of ['/invoices/12/contract-print', '/invoices/12/service-contract/3', '/invoices/12/ownership-transfer-contract']) {
      expect(canAccessRoute(path, user({ permissions: ['review.view_contracts'] }))).toBe(true)
    }
    expect(canReturnContract(sales, invoice)).toBe(true)
    expect(canExchangeContract(collector, invoice)).toBe(true)
    expect(canAccessRoute('/problems', sales)).toBe(false)
  })
})

describe('scoped navigation', () => {
  it('offers the management dashboard to both admin levels and keeps the directory restricted', () => {
    const systemAdmin = user({ roles: [{ id: 1, name: 'Admin' }] })
    const manager = user({ roles: [{ id: 2, name: 'AdministrationManager' }], permissions: ['branches.manage'] })
    for (const admin of [systemAdmin, manager]) {
      expect(canAccessRoute('/gps/management', admin)).toBe(true)
      expect(navLabels(admin)).toContain('لوحة الإدارة')
    }
    expect(canAccessRoute('/departments', systemAdmin)).toBe(true)
    expect(canAccessRoute('/departments', manager)).toBe(false)
    expect(canAccessRoute('/gps/management', user({ permissions: ['branches.manage'] }))).toBe(false)
  })

  it('requires a manager role and explicit permission for sync diagnostics', () => {
    const manager = user({ roles: [{ id: 2, name: 'AdministrationManager' }] })
    const allowed = { ...manager, permissions: ['sync.manage'] }
    expect(canAccessRoute('/sync-debug', manager)).toBe(false)
    expect(canAccessRoute('/SYNC-DEBUG/', manager)).toBe(false)
    expect(canAccessRoute('/sync-debug', allowed)).toBe(true)
    expect(navLabels(allowed)).toContain('تشخيص المزامنة')
    expect(canAccessRoute('/sync-debug', user({ permissions: ['dashboard.view', 'sync.manage'] }))).toBe(false)
  })

  it('shows reports without granting employee or settings access', () => {
    const reader = user({ permissions: ['hrm.reports.view'] })
    expect(canAccessRoute('/hrm/reports', reader)).toBe(true)
    expect(navLabels(reader)).toContain('التقارير المالية')
    expect(canAccessRoute('/hrm/employees', reader)).toBe(false)
    expect(canAccessRoute('/hrm/settings', reader)).toBe(false)
  })

  it('keeps service, template and system settings permissions independent', () => {
    const settings = user({ permissions: ['settings.manage'] })
    expect(canAccessRoute('/services', settings)).toBe(false)
    expect(canAccessRoute('/contract-templates', settings)).toBe(false)
    expect(canAccessRoute('/admin/settings', settings)).toBe(false)
  })
})

describe('module visibility', () => {
  it('hides and blocks accounting when accounting is disabled in enabled_modules', () => {
    const superAdmin = user({ demo_role: 'super_admin', organization: { id: 1, name: 'Org', enabled_modules: ['crm', 'hrm'] } })
    const admin = user({ demo_role: 'admin', organization: { id: 1, name: 'Org', enabled_modules: ['crm', 'hrm'] } })
    const accountant = user({ demo_role: 'accountant', organization: { id: 1, name: 'Org', enabled_modules: ['crm', 'hrm'] } })

    expect(navLabels(superAdmin)).not.toContain('دليل الحسابات')
    expect(navLabels(superAdmin)).not.toContain('قيود اليومية')
    expect(navLabels(admin)).not.toContain('دليل الحسابات')
    expect(navLabels(accountant)).not.toContain('دليل الحسابات')

    expect(canAccessRoute('/accounting', superAdmin)).toBe(false)
    expect(canAccessRoute('/accounting/reports', admin)).toBe(false)
    expect(canAccessRoute('/accounting', accountant)).toBe(false)
    expect(getDefaultRoute(accountant)).toBe('/profile')
  })

  it('hides and blocks hrm when hrm is disabled in enabled_modules', () => {
    const superAdmin = user({ demo_role: 'super_admin', organization: { id: 1, name: 'Org', enabled_modules: ['crm', 'accounting'] } })
    const hrManager = user({ demo_role: 'hr_manager', organization: { id: 1, name: 'Org', enabled_modules: ['crm', 'accounting'] } })

    expect(navLabels(superAdmin)).not.toContain('الموظفون')
    expect(navLabels(hrManager)).not.toContain('الموظفون')
    expect(canAccessRoute('/hrm', superAdmin)).toBe(false)
    expect(canAccessRoute('/hrm/employees', hrManager)).toBe(false)
    expect(getDefaultRoute(hrManager)).toBe('/profile')
  })

  it('hides and blocks crm when crm is disabled in enabled_modules', () => {
    const admin = user({ demo_role: 'admin', organization: { id: 1, name: 'Org', enabled_modules: ['hrm', 'accounting'] } })
    const crm = user({ demo_role: 'crm', organization: { id: 1, name: 'Org', enabled_modules: ['hrm', 'accounting'] } })

    expect(navLabels(admin)).not.toContain('لوحة المدير')
    expect(navLabels(crm)).not.toContain('قائمة الترشيحات')
    expect(canAccessRoute('/crm/referrals', admin)).toBe(false)
    expect(canAccessRoute('/crm/ceo', admin)).toBe(false)
    expect(getDefaultRoute(admin)).toBe('/')
    expect(getDefaultRoute(crm)).toBe('/profile')
  })

  it('hides and blocks all optional modules when enabled_modules is empty while keeping core routes accessible', () => {
    const superAdmin = user({ demo_role: 'super_admin', organization: { id: 1, name: 'Org', enabled_modules: [] } })

    expect(canAccessRoute('/accounting', superAdmin)).toBe(false)
    expect(canAccessRoute('/hrm', superAdmin)).toBe(false)
    expect(canAccessRoute('/crm/referrals', superAdmin)).toBe(false)

    expect(canAccessRoute('/pos', superAdmin)).toBe(true)
    expect(canAccessRoute('/customers', superAdmin)).toBe(true)
    expect(canAccessRoute('/admin/settings', user({ roles: [{ id: 1, name: 'Admin' }] }))).toBe(true)
  })

  it('keeps all optional modules enabled when enabled_modules is missing', () => {
    const superAdmin = user({ roles: [{ id: 1, name: 'Admin' }] })

    expect(canAccessRoute('/accounting', superAdmin)).toBe(true)
    expect(canAccessRoute('/hrm', superAdmin)).toBe(true)
    expect(canAccessRoute('/crm/referrals', superAdmin)).toBe(true)
    expect(navLabels(superAdmin)).toContain('دليل الحسابات')
  })
})
