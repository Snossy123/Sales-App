import { describe, expect, it } from 'vitest'
import type { Branch, Service } from '../../../api/types'
import { createServiceLine } from '../../../components/services/ServiceLineCard'
import {
  addDays,
  feeLinesNeedTechnician,
  findOwnershipTransferServices,
  formatMoney,
  isSourceReady,
  resolvedAdministrationId,
  resolvedBranchId,
  resolveFeeLineCategory,
} from './posFlowHelpers'
import { emptyPosFlowDraft } from './posFlowTypes'

const branches: Branch[] = [
  { id: 1, administration_id: 10, name: 'Branch 1', code: 'B1' },
  { id: 2, administration_id: 20, name: 'Branch 2', code: 'B2' },
  { id: 3, name: 'Branch Without Admin', code: 'B3' },
]

describe('posFlowHelpers', () => {
  it('resolves branch id based on transactionSource and fallbacks', () => {
    const branchDraft = emptyPosFlowDraft()
    branchDraft.transactionSource = 'branch'
    expect(resolvedBranchId(branchDraft, 4, branches)).toBe(4)
    expect(resolvedBranchId(branchDraft, null, branches)).toBe('')
    branchDraft.selectedBranch = branches[1]
    expect(resolvedBranchId(branchDraft, 4, branches)).toBe(2)

    const distDraft = emptyPosFlowDraft()
    distDraft.transactionSource = 'distributor'
    expect(resolvedBranchId(distDraft, 4, branches)).toBe('')
    distDraft.selectedDistributor = { id: 5, branch_id: 2, code: 'D5', name: 'Dist', status: 'active' }
    expect(resolvedBranchId(distDraft, 4, branches)).toBe(2)

    const salesDraft = emptyPosFlowDraft()
    salesDraft.transactionSource = 'sales'
    expect(resolvedBranchId(salesDraft, 1, branches)).toBe(1)
    expect(resolvedBranchId(salesDraft, null, branches)).toBe('')
    salesDraft.selectedSalesRep = { id: 9, name: 'Rep', branch_id: 2 }
    expect(resolvedBranchId(salesDraft, 1, branches)).toBe(2)
  })

  it('resolves administration id from branch, distributor, sales rep, and contextDepartmentId fallback', () => {
    const branchDraft = emptyPosFlowDraft()
    branchDraft.transactionSource = 'branch'
    branchDraft.selectedBranch = branches[0]
    expect(resolvedAdministrationId(branchDraft, null, 99, branches)).toBe(10)

    branchDraft.selectedBranch = branches[2]
    expect(resolvedAdministrationId(branchDraft, null, 99, branches)).toBe(99)
    expect(resolvedAdministrationId(branchDraft, null, null, branches)).toBe('')

    const distDraft = emptyPosFlowDraft()
    distDraft.transactionSource = 'distributor'
    distDraft.selectedDistributor = {
      id: 7,
      branch_id: 2,
      code: 'D7',
      name: 'Dist 7',
      status: 'active',
    }
    expect(resolvedAdministrationId(distDraft, null, 99, branches)).toBe(20)

    distDraft.selectedDistributor = {
      id: 8,
      branch_id: 3,
      code: 'D8',
      name: 'Dist 8',
      status: 'active',
      branch: { id: 3, administration_id: 30, name: 'Inline', code: 'B3' },
    }
    expect(resolvedAdministrationId(distDraft, null, 99, branches)).toBe(30)

    const salesDraft = emptyPosFlowDraft()
    salesDraft.transactionSource = 'sales'
    salesDraft.selectedSalesRep = { id: 12, name: 'Rep', branch_id: 1 }
    expect(resolvedAdministrationId(salesDraft, null, 99, branches)).toBe(10)

    salesDraft.selectedSalesRep = { id: 13, name: 'Rep No Branch', branch_id: null }
    expect(resolvedAdministrationId(salesDraft, 2, 99, branches)).toBe(20)
    expect(resolvedAdministrationId(salesDraft, null, 99, branches)).toBe(99)
  })

  it('finds ownership transfer services by category, code, or Arabic name', () => {
    const byCodeAndName: Service[] = [
      { id: 1, code: 'SRV-OWN', name: 'Transfer', category: 'other', default_price: 500, is_active: true },
      { id: 2, name: 'Service', name_ar: 'فك الجهاز', category: 'other', default_price: 100, is_active: true },
      { id: 3, code: 'SRV-TRK', name: 'Install', category: 'other', default_price: 150, is_active: true },
      { id: 4, name: 'Sub', name_ar: 'اشتراك مدى الحياة', category: 'other', default_price: 300, is_active: true },
    ]
    const found = findOwnershipTransferServices(byCodeAndName)
    expect(found.ownership?.id).toBe(1)
    expect(found.uninstall?.id).toBe(2)
    expect(found.installation?.id).toBe(3)
    expect(found.subscriptionLifetime?.id).toBe(4)

    const byCategory: Service[] = [
      { id: 11, name: 'Own', category: 'ownership_transfer', default_price: 500, is_active: true },
      { id: 12, name: 'Uninst', category: 'uninstall', default_price: 100, is_active: true },
      { id: 13, name: 'Inst', category: 'installation', default_price: 150, is_active: true },
      { id: 14, name: 'Sub', category: 'subscription', default_price: 300, is_active: true },
    ]
    const foundByCategory = findOwnershipTransferServices(byCategory)
    expect(foundByCategory.ownership?.id).toBe(11)
    expect(foundByCategory.uninstall?.id).toBe(12)
    expect(foundByCategory.installation?.id).toBe(13)
    expect(foundByCategory.subscriptionLifetime?.id).toBe(14)
    expect(findOwnershipTransferServices([])).toEqual({
      ownership: undefined,
      uninstall: undefined,
      installation: undefined,
      subscriptionLifetime: undefined,
    })
  })

  it('resolves fee line category and whether technician is required', () => {
    const catalogServices: Service[] = [
      { id: 10, name: 'Programming', category: 'programming', default_price: 100, is_active: true },
      { id: 11, name: 'Uninstall', category: 'uninstall', default_price: 150, is_active: true },
    ]
    const baseLine = createServiceLine(
      { service_id: 10, description: 'Svc', unit_price: 100, cashPrice: 100, installmentPrice: 100 },
      { contractDate: '2026-12-01' },
    )

    expect(
      resolveFeeLineCategory(
        { key: '1', chipId: 'reset_password', serviceCategory: 'software', line: baseLine },
        catalogServices,
      ),
    ).toBe('software')

    expect(
      resolveFeeLineCategory(
        { key: '2', chipId: 'site_transfer', serviceId: 10, line: baseLine },
        catalogServices,
      ),
    ).toBe('programming')

    expect(
      resolveFeeLineCategory(
        { key: '3', chipId: 'installation', line: { ...baseLine, service_id: 999 } },
        catalogServices,
      ),
    ).toBe('installation')

    expect(
      feeLinesNeedTechnician(
        [{ key: '2', serviceId: 10, line: baseLine }],
        catalogServices,
      ),
    ).toBe(false)

    expect(
      feeLinesNeedTechnician(
        [{ key: '4', serviceId: 11, line: { ...baseLine, service_id: 11 } }],
        catalogServices,
      ),
    ).toBe(true)
  })

  it('checks source readiness, addDays, and formatMoney', () => {
    const draft = emptyPosFlowDraft()
    expect(isSourceReady(draft)).toBe(false)
    draft.selectedBranch = branches[0]
    expect(isSourceReady(draft)).toBe(true)

    expect(addDays('2026-01-01', 10)).toBe('2026-01-11')
    expect(formatMoney(1500)).toContain('ج.م')
  })
})
