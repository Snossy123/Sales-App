import type { AuthUser, Branch, DemoRole } from '../api/types'
import { userHasReviewAccess } from './permissionChecks'
import {
  getScopedDepartmentId as getDataScopeDepartmentId,
  getUserDataScope,
  isOrgWideDataScope,
} from './dataScope'

function roleNames(user: AuthUser | null): string[] {
  return user?.roles?.map((r) => r.name) ?? []
}

function roleLabelsAr(user: AuthUser | null): string[] {
  return user?.roles?.map((r) => r.name_ar ?? '').filter(Boolean) ?? []
}

function hasRole(user: AuthUser | null, ...names: string[]): boolean {
  const normalized = roleNames(user).map((n) => n.toLowerCase())
  return names.some((name) => normalized.includes(name.toLowerCase()))
}

function hasReviewerRole(user: AuthUser | null): boolean {
  if (hasRole(user, 'Reviewer')) return true
  if (roleNames(user).some((name) => name === 'المراجعة')) return true
  return roleLabelsAr(user).some((label) => label.includes('مراجعة'))
}

export function userHasPermission(user: AuthUser | null, permission: string): boolean {
  return user?.permissions?.includes(permission) ?? false
}

export function getUserRole(user: AuthUser | null): DemoRole {
  if (!user) return 'sales'
  if (user.demo_role) return user.demo_role

  if (hasRole(user, 'Admin')) return 'super_admin'
  if (hasRole(user, 'AdministrationManager', 'BranchManager', 'Department Admin')) return 'admin'
  if (hasRole(user, 'SupportEmployee')) return 'support'

  if (hasReviewerRole(user)) return 'reviewer'
  if (userHasReviewAccess(user)) return 'reviewer'

  const primary = roleNames(user)[0]?.toLowerCase() ?? ''
  if (primary.includes('super')) return 'super_admin'
  if (primary.includes('crmspecialist') || primary.includes('crm specialist')) return 'crm'
  if (primary.includes('hrmanager') || primary.includes('hr manager') || primary.includes('hr_manager')) return 'hr_manager'
  if (primary.includes('accountant')) return 'accountant'
  if (primary.includes('collector')) return 'collector'
  if (primary.includes('callcenter') || primary.includes('call_center')) return 'call_center'
  if (primary.includes('review')) return 'reviewer'
  if (primary.includes('support')) return 'support'
  if (primary.includes('admin')) return 'admin'

  if (userHasPermission(user, 'users.manage')) return 'super_admin'
  if (userHasPermission(user, 'accounting.access_accounting_module')) return 'accountant'
  if (userHasPermission(user, 'hr.employees.manage')) return 'hr_manager'
  if (userHasPermission(user, 'crm.leads.manage')) return 'crm'
  if (userHasPermission(user, 'support.view_assigned_tasks')) return 'support'

  return 'sales'
}

export function isSuperAdmin(user: AuthUser | null): boolean {
  return getUserRole(user) === 'super_admin'
}

export function isDepartmentAdmin(user: AuthUser | null): boolean {
  return getUserRole(user) === 'admin'
}

export function isAnyAdmin(user: AuthUser | null): boolean {
  const role = getUserRole(user)
  return role === 'super_admin' || role === 'admin'
}

/** Manager denylist keys — DemoRole admin must not bypass these on the client. */
const STRICT_ACTION_PERMISSIONS = new Set([
  'payments.refund',
  'roles.manage',
  'trash.force_delete',
  'sales.invoices.delete',
  'sales.invoices.edit',
  'installments.discount',
])

/** In-page actions: super_admin always; admin unless the key is denylisted; others need the key. */
export function userCanPerform(user: AuthUser | null, permission: string): boolean {
  if (permission.startsWith('services.') || permission.startsWith('hrm.')
    || permission === 'hr.employees.manage' || permission === 'contract_templates.view') {
    return hasRole(user, 'Admin') || userHasPermission(user, permission)
  }
  if (isSuperAdmin(user)) return true
  if (STRICT_ACTION_PERMISSIONS.has(permission) || permission.startsWith('inventory.branch.receive.') || permission.startsWith('inventory.branch.issue.')) {
    return userHasPermission(user, permission)
  }
  if (isAnyAdmin(user)) return true
  return userHasPermission(user, permission)
}

export type CrudAction = 'view' | 'add' | 'edit' | 'delete'

/** Legacy `.manage` keys that still grant view/add/edit only (never delete). */
const CRUD_MANAGE_FALLBACKS: Record<string, { keys: string[] }> = {
  customers: { keys: ['customers.manage'] },
  distributors: { keys: ['distributors.manage', 'customers.manage'] },
  collection_accounts: { keys: ['collection_accounts.manage'] },
}

export function userCanCrud(user: AuthUser | null, resource: string, action: CrudAction): boolean {
  if (action === 'delete') {
    if (resource === 'services') return userCanPerform(user, 'services.delete')
    if (isSuperAdmin(user)) return true
    return userHasPermission(user, `${resource}.delete`)
  }

  if (userCanPerform(user, `${resource}.${action}`)) return true

  const fallback = CRUD_MANAGE_FALLBACKS[resource]
  if (!fallback) return false

  return fallback.keys.some((key) => userCanPerform(user, key))
}

/** null = unrestricted (super admin) */
export function getUserAdministrationId(user: AuthUser | null): number | null {
  return user?.administration_id ?? null
}

/** null = unrestricted (organization scope) */
export function getScopedDepartmentId(user: AuthUser | null): number | null {
  return getDataScopeDepartmentId(user)
}

export function canAccessDepartment(user: AuthUser | null, departmentId: number): boolean {
  if (!user) return false
  if (isOrgWideDataScope(user)) return true
  const scope = getUserDataScope(user)
  const userAdminId = getUserAdministrationId(user)
  if (scope === 'administration' || scope === 'branch' || scope === 'branches') {
    return userAdminId === departmentId
  }
  return false
}

export function canAccessBranch(
  user: AuthUser | null,
  branch?: Pick<Branch, 'id' | 'administration_id'> | null,
): boolean {
  if (!user || !branch) return false
  const scope = getUserDataScope(user)
  if (scope === 'organization') return true

  const adminId = branch.administration_id
  const userAdminId = getUserAdministrationId(user)

  if (scope === 'administration') {
    return adminId != null && adminId === userAdminId
  }

  if (scope === 'branches') {
    const allowed = user.allowed_branch_ids ?? user.branches?.map((branch) => branch.id) ?? []
    if (allowed.length > 0) {
      return allowed.includes(branch.id)
    }
    return adminId != null && adminId === userAdminId
  }

  if (scope === 'branch') {
    const userBranchId = user.branch_id ?? user.branch?.id
    return userBranchId != null && branch.id === userBranchId
  }

  return false
}

export function filterByDepartmentScope<T extends { administration_id?: number | null }>(
  user: AuthUser | null,
  items: T[],
): T[] {
  const scopeId = getScopedDepartmentId(user)
  if (scopeId == null) return items
  return items.filter((item) => (item.administration_id) === scopeId)
}
