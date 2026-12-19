import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AuthUser, Branch } from '../api/types'
import { useAuthStore } from '../stores/authStore'
import {
  canPickAdministration,
  canPickBranch,
  getAdministrationScopeQueryKey,
  getDataScopeLabel,
  getListAdministrationFilter,
  getListBranchFilter,
  getListScopeQueryKey,
  getResolvedAdministrationId,
  getScopeApiFilters,
  getScopedBranchId,
  getScopedBranchIds,
  getScopedDepartmentId,
  getUserDataScope,
  isBranchInDataScope,
  isOrgWideDataScope,
  mergeAdministrationListParams,
  mergeCustomerListParams,
  mergeInvoiceReviewListParams,
  mergeScopedListParams,
} from './dataScope'

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 1,
    name: 'Tester',
    email: 'tester@example.com',
    organization_id: 1,
    permissions: [],
    roles: [],
    ...overrides,
  }
}

function branch(id: number, administration_id?: number): Branch {
  return {
    id,
    administration_id,
    name: `Branch ${id}`,
    code: `B${id}`,
  }
}

describe('dataScope', () => {
  beforeEach(() => {
    useAuthStore.setState({ departmentId: null, branchId: null })
  })

  afterEach(() => {
    useAuthStore.setState({ departmentId: null, branchId: null })
  })

  it('resolves getUserDataScope from payload, scope permissions, demo_role, and branch fallback', () => {
    expect(getUserDataScope(null)).toBe('none')
    expect(getUserDataScope(user({ data_scope: 'organization' }))).toBe('organization')
    expect(getUserDataScope(user({ data_scope: 'administration' }))).toBe('administration')
    expect(getUserDataScope(user({ data_scope: 'branches' }))).toBe('branches')
    expect(getUserDataScope(user({ data_scope: 'branch' }))).toBe('branch')
    expect(getUserDataScope(user({ data_scope: 'none' }))).toBe('none')

    expect(getUserDataScope(user({ permissions: ['scope.organization'] }))).toBe('organization')
    expect(getUserDataScope(user({ permissions: ['scope.administration'] }))).toBe('administration')
    expect(getUserDataScope(user({ permissions: ['scope.branches'] }))).toBe('branches')
    expect(getUserDataScope(user({ permissions: ['scope.branch'] }))).toBe('branch')

    expect(getUserDataScope(user({ demo_role: 'super_admin' }))).toBe('organization')
    expect(getUserDataScope(user({ branch_id: 9 }))).toBe('branch')
    expect(getUserDataScope(user({ branch: branch(11, 2) }))).toBe('branch')
    expect(getUserDataScope(user())).toBe('none')
  })

  it('resolves getScopedDepartmentId without department_id fallback', () => {
    expect(getScopedDepartmentId(null)).toBeNull()
    expect(getScopedDepartmentId(user({ data_scope: 'organization', administration_id: 5 }))).toBeNull()
    expect(isOrgWideDataScope(user({ data_scope: 'organization' }))).toBe(true)

    const legacyOnly = { ...user({ data_scope: 'administration' }), department_id: 9 } as AuthUser
    expect(getScopedDepartmentId(legacyOnly)).toBeNull()
    expect(getScopedDepartmentId(user({ data_scope: 'administration', administration_id: 7 }))).toBe(7)
    expect(getScopedDepartmentId(user({ data_scope: 'branch', administration_id: 8 }))).toBe(8)
  })

  it('resolves getScopedBranchIds across all scope levels without department_id fallback', () => {
    const branches = [branch(1, 10), branch(2, 10), branch(3, 20)]
    const legacyBranch = { id: 4, name: 'Legacy', code: 'L4', department_id: 10 } as unknown as Branch

    expect(getScopedBranchIds(user({ data_scope: 'organization' }), branches)).toBeNull()

    const adminUser = user({ data_scope: 'administration', administration_id: 10 })
    expect(getScopedBranchIds(adminUser, [...branches, legacyBranch])).toEqual([1, 2])
    expect(getScopedBranchIds({ ...user({ data_scope: 'administration' }), department_id: 10 } as AuthUser, branches)).toEqual([])

    expect(
      getScopedBranchIds(user({ data_scope: 'branches', allowed_branch_ids: [2, 3], administration_id: 10 }), branches),
    ).toEqual([2, 3])
    expect(
      getScopedBranchIds(user({ data_scope: 'branches', branches: [branch(3, 20)] }), branches),
    ).toEqual([3])
    expect(
      getScopedBranchIds(user({ data_scope: 'branches', administration_id: 10 }), branches),
    ).toEqual([1, 2])
    expect(getScopedBranchIds(user({ data_scope: 'branches' }), branches)).toEqual([])

    expect(getScopedBranchIds(user({ data_scope: 'branch', branch_id: 2 }), branches)).toEqual([2])
    expect(getScopedBranchIds(user({ data_scope: 'branch', branch: branch(3, 20) }), branches)).toEqual([3])
    expect(getScopedBranchIds(user({ data_scope: 'branch' }), branches)).toEqual([])
    expect(getScopedBranchIds(null, branches)).toEqual([])
  })

  it('checks isBranchInDataScope accurately', () => {
    const branches = [branch(1, 10), branch(2, 20)]

    expect(isBranchInDataScope(user({ data_scope: 'organization' }), null, branches)).toBe(true)
    expect(isBranchInDataScope(user({ data_scope: 'administration', administration_id: 10 }), null, branches)).toBe(false)
    expect(isBranchInDataScope(user({ data_scope: 'administration', administration_id: 10 }), 1, branches)).toBe(true)
    expect(isBranchInDataScope(user({ data_scope: 'administration', administration_id: 10 }), 2, branches)).toBe(false)
    expect(isBranchInDataScope(user({ data_scope: 'branches', allowed_branch_ids: [2] }), 2, branches)).toBe(true)
    expect(isBranchInDataScope(user({ data_scope: 'branch', branch_id: 1 }), 1)).toBe(true)
    expect(isBranchInDataScope(user({ data_scope: 'branch', branch_id: 1 }), 2)).toBe(false)
  })

  it('resolves getResolvedAdministrationId without department_id fallback on user', () => {
    const legacyUser = { ...user({ data_scope: 'organization' }), department_id: 99 } as AuthUser
    expect(getResolvedAdministrationId(legacyUser)).toBeNull()

    expect(
      getResolvedAdministrationId(user({ data_scope: 'administration', administration_id: 12 })),
    ).toBe(12)

    useAuthStore.setState({ departmentId: 15 })
    expect(getResolvedAdministrationId(user({ data_scope: 'organization', administration_id: 20 }))).toBe(15)

    useAuthStore.setState({ departmentId: null })
    expect(
      getResolvedAdministrationId(user({ data_scope: 'organization', branch: branch(5, 18) })),
    ).toBe(18)
    expect(
      getResolvedAdministrationId(user({ data_scope: 'organization', administration_id: 22 })),
    ).toBe(22)
    expect(getResolvedAdministrationId(null)).toBeNull()
  })

  it('builds scope API filters, query keys, and picker flags', () => {
    const branchUser = user({ data_scope: 'branch', branch_id: 6, administration_id: 3, data_scope_label: 'فرع المعادي' })
    expect(getScopedBranchId(branchUser)).toBe(6)
    expect(getDataScopeLabel(branchUser)).toBe('فرع المعادي')
    expect(getScopeApiFilters(branchUser)).toEqual({ 'filter[branch_id]': 6 })
    expect(canPickBranch(branchUser)).toBe(false)
    expect(canPickAdministration(branchUser)).toBe(false)

    const adminUser = user({ data_scope: 'administration', administration_id: 3 })
    expect(getScopeApiFilters(adminUser)).toEqual({ 'filter[administration_id]': 3 })
    expect(canPickBranch(adminUser)).toBe(true)
    expect(canPickAdministration(adminUser)).toBe(false)

    const orgUser = user({ data_scope: 'organization' })
    expect(getScopeApiFilters(orgUser)).toEqual({})
    expect(canPickBranch(orgUser)).toBe(true)
    expect(canPickAdministration(orgUser)).toBe(true)

    expect(getListAdministrationFilter(adminUser)).toEqual({ 'filter[administration_id]': 3 })
    expect(mergeAdministrationListParams(adminUser, { page: 1 })).toEqual({
      page: 1,
      'filter[administration_id]': 3,
    })
    expect(getAdministrationScopeQueryKey(adminUser)).toBe(3)
    expect(getAdministrationScopeQueryKey(orgUser)).toBe('all')

    useAuthStore.setState({ departmentId: 2, branchId: 6 })
    expect(mergeCustomerListParams(orgUser, { page: 1, per_page: 25 })).toEqual({
      page: 1,
      per_page: 25,
    })
    expect(mergeCustomerListParams(adminUser, { page: 1 })).toEqual({ page: 1 })
    expect(mergeInvoiceReviewListParams(branchUser, {
      'filter[review_status]': 'pending',
      'filter[status]': 'confirmed',
    })).toEqual({
      'filter[review_status]': 'pending',
      'filter[status]': 'confirmed',
    })
    useAuthStore.setState({ departmentId: null, branchId: null })

    const multiBranch = user({ data_scope: 'branches', allowed_branch_ids: [8, 9] })
    expect(getListBranchFilter(branchUser)).toEqual({ 'filter[branch_id]': 6 })
    expect(getListBranchFilter(multiBranch, 9)).toEqual({ 'filter[branch_id]': 9 })
    expect(mergeScopedListParams(multiBranch, { page: 2 }, 9)).toEqual({
      page: 2,
      'filter[branch_id]': 9,
    })
    expect(getListScopeQueryKey(branchUser)).toBe(6)
    expect(getListScopeQueryKey(multiBranch, 9)).toBe(9)
    expect(getListScopeQueryKey(orgUser)).toBe('all')
  })
})
