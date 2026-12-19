import { api } from '../../../api/client'
import type {
  Branch,
  PaginatedResponse,
  ProductUnit,
  Service,
  ServiceCategory,
} from '../../../api/types'
import type { FeeLineInstance } from '../../../lib/serviceCombiner'
import type { PosFlowDraft } from './posFlowTypes'

export function resolvedBranchId(
  draft: PosFlowDraft,
  contextBranchId: number | null,
  branches: Branch[] = [],
): number | '' {
  if (draft.transactionSource === 'branch') {
    return draft.selectedBranch?.id ?? contextBranchId ?? ''
  }
  if (draft.transactionSource === 'distributor') {
    return draft.selectedDistributor?.branch_id ?? ''
  }
  return (
    draft.selectedSalesRep?.branch_id ??
    contextBranchId ??
    branches.find((branch) => branch.id === contextBranchId)?.id ??
    ''
  )
}

export function resolvedAdministrationId(
  draft: PosFlowDraft,
  contextBranchId: number | null,
  contextDepartmentId: number | null,
  branches: Branch[] = [],
): number | '' {
  const adminFromBranch = (branch: Branch | null | undefined): number | '' => {
    if (!branch) return ''
    return branch.administration_id ?? ''
  }
  const branchFromId = (id: number | '' | undefined): Branch | null => {
    if (!id) return null
    if (draft.selectedBranch?.id === id) return draft.selectedBranch
    if (draft.selectedDistributor?.branch_id === id && draft.selectedDistributor.branch) {
      return draft.selectedDistributor.branch
    }
    return branches.find((b) => b.id === id) ?? null
  }

  if (draft.transactionSource === 'branch' && draft.selectedBranch) {
    return adminFromBranch(draft.selectedBranch) || contextDepartmentId || ''
  }
  if (draft.transactionSource === 'distributor' && draft.selectedDistributor) {
    const branch =
      draft.selectedDistributor.branch ?? branchFromId(draft.selectedDistributor.branch_id)
    return adminFromBranch(branch) || contextDepartmentId || ''
  }
  if (draft.transactionSource === 'sales' && draft.selectedSalesRep?.branch_id) {
    return (
      adminFromBranch(branchFromId(draft.selectedSalesRep.branch_id)) ||
      contextDepartmentId ||
      ''
    )
  }
  const branchId = resolvedBranchId(draft, contextBranchId, branches)
  if (branchId) {
    return adminFromBranch(branchFromId(branchId)) || contextDepartmentId || ''
  }
  return contextDepartmentId ?? ''
}

export async function fetchAllAvailableProductUnits(warehouseId: number): Promise<ProductUnit[]> {
  const units: ProductUnit[] = []
  let page = 1
  let lastPage: number
  do {
    const { data } = await api.get<PaginatedResponse<ProductUnit>>('/product-units', {
      params: {
        per_page: 100,
        page,
        'filter[warehouse_id]': warehouseId,
        'filter[sellable_for_sale]': 1,
      },
    })
    units.push(...(data.data ?? []))
    lastPage = data.last_page ?? 1
    page += 1
  } while (page <= lastPage)
  return units
}

export function findOwnershipTransferServices(services: Service[]) {
  const ownership = services.find(
    (s) =>
      s.category === 'ownership_transfer' ||
      s.code === 'SRV-OWN' ||
      (s.name_ar || s.name).includes('نقل ملكية'),
  )
  const uninstall = services.find(
    (s) =>
      s.category === 'uninstall' ||
      s.code === 'SRV-FK' ||
      (s.name_ar || s.name).includes('فك'),
  )
  const installation = services.find(
    (s) =>
      s.category === 'installation' ||
      s.code === 'SRV-TRK' ||
      (s.name_ar || s.name).includes('تركيب'),
  )
  const subscriptionLifetime = services.find(
    (s) =>
      s.category === 'subscription' ||
      s.code === 'SRV-SUB-L' ||
      (s.name_ar || s.name).includes('مدى الحياة'),
  )
  return { ownership, uninstall, installation, subscriptionLifetime }
}

export function resolveFeeLineCategory(
  item: FeeLineInstance,
  catalogServices?: Service[],
): ServiceCategory | undefined {
  return (
    item.serviceCategory ??
    catalogServices?.find(
      (service) => service.id === (item.serviceId ?? item.line.service_id),
    )?.category ??
    item.chipId
  )
}

export function feeLinesNeedTechnician(
  feeLines: FeeLineInstance[],
  catalogServices?: Service[],
): boolean {
  return feeLines.some((item) =>
    ['uninstall', 'installation'].includes(resolveFeeLineCategory(item, catalogServices) ?? ''),
  )
}

export function isSourceReady(draft: PosFlowDraft): boolean {
  if (draft.transactionSource === 'branch') return Boolean(draft.selectedBranch)
  if (draft.transactionSource === 'distributor') return Boolean(draft.selectedDistributor)
  return Boolean(draft.selectedSalesRep)
}

export function addDays(dateStr: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim())
  if (!match) return dateStr
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days))
  return date.toISOString().slice(0, 10)
}

export function formatMoney(value: number): string {
  return `${value.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`
}
