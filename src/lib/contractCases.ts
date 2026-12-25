import type { AuthUser, SalesInvoice } from '../api/types'
import { getUserRole, userHasPermission } from './access'
import { canOperateContract } from './contractEdit'

export type ContractProblemCaseType = 'support' | 'return' | 'exchange' | 'cancel'

function isActiveContract(invoice?: SalesInvoice | null): boolean {
  if (!invoice) return false
  return !invoice.contract_status || invoice.contract_status === 'active'
}

function isOpenForProblems(invoice?: SalesInvoice | null): boolean {
  if (!invoice) return false
  const status = invoice.contract_status || 'active'
  return status === 'active' || status === 'in_problem'
}

function isInProblem(invoice?: SalesInvoice | null): boolean {
  return invoice?.contract_status === 'in_problem'
}

export function isContractEligibleForProblems(invoice?: SalesInvoice | null): boolean {
  return Boolean(invoice?.review_status === 'approved' && isOpenForProblems(invoice))
}

function canManageContractProblems(user: AuthUser | null): boolean {
  return user != null
}

function isLockedClosed(invoice?: SalesInvoice | null): boolean {
  return invoice?.contract_status === 'returned' || invoice?.contract_status === 'cancelled'
}

export function canRejectContract(user: AuthUser | null, invoice?: SalesInvoice | null): boolean {
  if (!canOperateContract(user, invoice) || !invoice || isLockedClosed(invoice) || invoice.review_status !== 'pending') return false
  if (userHasPermission(user, 'review.reject')) return true
  return ['super_admin', 'admin', 'reviewer'].includes(getUserRole(user))
}

export function canConvertContractToProblems(user: AuthUser | null, invoice?: SalesInvoice | null): boolean {
  return canOperateContract(user, invoice) && !isLockedClosed(invoice) && isActiveContract(invoice)
}

export function canExchangeContract(user: AuthUser | null, invoice?: SalesInvoice | null): boolean {
  if (!canOperateContract(user, invoice) || !canManageContractProblems(user) || isLockedClosed(invoice) || !isOpenForProblems(invoice)) {
    return false
  }
  return invoice?.review_status === 'pending' || invoice?.review_status === 'approved'
}

export function canReturnContract(user: AuthUser | null, invoice?: SalesInvoice | null): boolean {
  if (isLockedClosed(invoice)) return false
  return canOperateContract(user, invoice) && canManageContractProblems(user) && isContractEligibleForProblems(invoice)
}

export function canSupportContract(user: AuthUser | null, invoice?: SalesInvoice | null): boolean {
  if (isLockedClosed(invoice)) return false
  return canOperateContract(user, invoice)
    && canManageContractProblems(user)
    && isInProblem(invoice)
    && invoice?.review_status === 'approved'
}

export function canCancelContract(user: AuthUser | null, invoice?: SalesInvoice | null): boolean {
  if (isLockedClosed(invoice)) return false
  return canOperateContract(user, invoice)
    && canManageContractProblems(user)
    && isContractEligibleForProblems(invoice)
}
