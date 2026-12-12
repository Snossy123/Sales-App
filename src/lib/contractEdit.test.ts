import { describe, expect, it } from 'vitest'
import type { AuthUser, SalesInvoice } from '../api/types'
import {
  canConvertCashToInstallment,
  canEditContract,
  canOperateContract,
  contractEditPath,
  isClosedContract,
  isExecutionBranchOnlyContract,
} from './contractEdit'

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 1,
    name: 'Tester',
    email: 't@example.com',
    organization_id: 1,
    permissions: [],
    ...overrides,
  }
}

function invoice(review_status: string, overrides: Partial<SalesInvoice> = {}): SalesInvoice {
  return { id: 12, review_status, payment_term: 'cash', status: 'confirmed', ...overrides } as SalesInvoice
}

describe('contractEdit', () => {
  it('allows full edit for all sold contract kinds including legacy external devices', () => {
    expect(isExecutionBranchOnlyContract(invoice('approved', { contract_kind: 'external_device' }))).toBe(false)
    expect(isExecutionBranchOnlyContract(invoice('approved', { contract_kind: 'subscription_renewal' }))).toBe(false)
    expect(isExecutionBranchOnlyContract(invoice('approved', { contract_kind: 'ownership_transfer' }))).toBe(false)
    expect(isExecutionBranchOnlyContract(invoice('approved', { contract_kind: 'mixed' }))).toBe(false)
    expect(isExecutionBranchOnlyContract(invoice('approved', { contract_kind: 'new_contract' }))).toBe(false)
  })
  it('lets branch users operate only sale or execution branch contracts', () => {
    const staff = user({ data_scope: 'branch', branch_id: 1 })
    expect(canOperateContract(staff, invoice('approved', { branch_id: 1 }))).toBe(true)
    expect(canOperateContract(staff, invoice('approved', { branch_id: 2, action_branch_id: 1 }))).toBe(true)
    expect(canOperateContract(staff, invoice('approved', { branch_id: 2, action_branch_id: 3 }))).toBe(false)
    expect(canOperateContract(user({ data_scope: 'administration' }), invoice('approved', { branch_id: 9 }))).toBe(true)
    expect(canOperateContract(user({ data_scope: 'branch', branch_id: 1, roles: [{ id: 2, name: 'AdministrationManager' }] }), invoice('approved', { branch_id: 9 }))).toBe(true)
  })

  it('builds the invoice edit path', () => {
    expect(contractEditPath(12)).toBe('/invoices/12/edit')
  })

  it('denies edit without a user or invoice', () => {
    expect(canEditContract(null, invoice('pending'))).toBe(false)
    expect(canEditContract(user(), null)).toBe(false)
  })

  it('allows pending and rejected with the unified edit permission', () => {
    const editor = user({ permissions: ['sales.invoices.edit'] })
    expect(canEditContract(editor, invoice('pending'))).toBe(true)
    expect(canEditContract(editor, invoice('rejected'))).toBe(true)
    expect(canEditContract(user(), invoice('pending'))).toBe(false)
  })

  it('allows administration managers across review states without a permission payload', () => {
    expect(canEditContract(user({ demo_role: 'admin' }), invoice('pending'))).toBe(false)
    expect(canEditContract(user({ roles: [{ id: 1, name: 'Admin' }] }), invoice('rejected'))).toBe(true)
    const manager = user({ roles: [{ id: 2, name: 'AdministrationManager' }] })
    for (const status of ['pending', 'rejected', 'approved']) {
      expect(canEditContract(manager, invoice(status))).toBe(true)
    }
    expect(canEditContract(user({ roles: [{ id: 3, name: 'BranchManager' }] }), invoice('approved'))).toBe(false)
  })

  it('uses the same edit grant once the invoice is approved', () => {
    const editor = user({ permissions: ['sales.invoices.edit'] })
    expect(canEditContract(editor, invoice('approved'))).toBe(true)
    expect(canEditContract(user({ permissions: ['review.approve'] }), invoice('approved'))).toBe(false)
    expect(canEditContract(user({ demo_role: 'admin' }), invoice('approved'))).toBe(false)
  })

  it('denies unknown review statuses', () => {
    expect(
      canEditContract(user({ permissions: ['sales.invoices.edit'] }), invoice('draft')),
    ).toBe(false)
  })

  it('shows cash-to-installment only for editable cash contracts', () => {
    const admin = user({ roles: [{ id: 1, name: 'Admin' }] })
    expect(canConvertCashToInstallment(admin, invoice('pending'))).toBe(true)
    expect(canConvertCashToInstallment(admin, invoice('pending', { payment_term: 'installment' }))).toBe(
      false,
    )
    expect(canConvertCashToInstallment(admin, invoice('pending', { contract_status: 'cancelled' }))).toBe(
      false,
    )
    expect(
      canConvertCashToInstallment(admin, invoice('pending', { ownership_transferred_at: '2026-01-01' })),
    ).toBe(false)
    expect(
      canConvertCashToInstallment(admin, invoice('pending', { status: 'pending_review' })),
    ).toBe(false)
    expect(canConvertCashToInstallment(user(), invoice('pending'))).toBe(false)
  })

  it('requires Admin role or explicit edit permission even for super_admin demo_role', () => {
    expect(canEditContract(user({ demo_role: 'super_admin' }), invoice('pending'))).toBe(false)
    expect(canEditContract(user({ demo_role: 'super_admin' }), invoice('approved'))).toBe(false)
  })

  it('checks branches scope, none scope, and closed contract statuses', () => {
    const multiBranchUser = user({ data_scope: 'branches', allowed_branch_ids: [4, 7] })
    expect(canOperateContract(multiBranchUser, invoice('approved', { branch_id: 7 }))).toBe(true)
    expect(canOperateContract(multiBranchUser, invoice('approved', { branch_id: 9, action_branch_id: 4 }))).toBe(true)
    expect(canOperateContract(multiBranchUser, invoice('approved', { branch_id: 9 }))).toBe(false)
    expect(canOperateContract(user({ data_scope: 'none' }), invoice('approved', { branch_id: 9 }))).toBe(true)
    expect(canOperateContract(null, invoice('approved'))).toBe(false)

    expect(isClosedContract(invoice('approved', { contract_status: 'cancelled' }))).toBe(true)
    expect(isClosedContract(invoice('approved', { contract_status: 'returned' }))).toBe(true)
    expect(isClosedContract(invoice('approved', { contract_status: 'active' }))).toBe(false)
  })
})
