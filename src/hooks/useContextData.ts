import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Branch, Department, PaginatedResponse, Warehouse } from '../api/types'
import { getActiveBranchId, getAllowedBranchIds } from '../lib/activeBranch'
import { canPickBranch, getScopedBranchId, getScopedDepartmentId, getUserDataScope } from '../lib/dataScope'
import { useAuthStore } from '../stores/authStore'
import { useContextStore } from '../stores/contextStore'

export function useContextData() {
  const user = useAuthStore((s) => s.user)
  const departmentId = useAuthStore((s) => s.departmentId)
  const branchId = useAuthStore((s) => s.branchId)
  const warehouseId = useAuthStore((s) => s.warehouseId)
  const setDepartmentId = useAuthStore((s) => s.setDepartmentId)
  const setBranchId = useAuthStore((s) => s.setBranchId)

  const scopedDepartmentId = getScopedDepartmentId(user)
  const scopedBranchId = getScopedBranchId(user)
  const allowedBranchIds = getAllowedBranchIds(user)
  const userCanPickBranch = canPickBranch(user)

  const {
    setDepartments,
    setBranches,
    setWarehouses,
    setDepartmentsLoading,
    setBranchesLoading,
    setWarehousesLoading,
    selectWarehouse,
  } = useContextStore()

  const departmentsQuery = useQuery({
    queryKey: ['administrations', 'context'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Department>>('/administrations', {
        params: { per_page: 100 },
        skipGlobalLoader: true,
      })
      return data.data
    },
  })

  const organizationWide = getUserDataScope(user) === 'organization'
  const administrationFilterId = departmentId ?? user?.administration_id ?? null
  const branchesQuery = useQuery({
    queryKey: ['branches', organizationWide ? 'organization' : administrationFilterId, organizationWide ? 'all' : allowedBranchIds.join(',')],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: {
          per_page: 100,
          ...(organizationWide ? {} : { 'filter[administration_id]': administrationFilterId }),
        },
        skipGlobalLoader: true,
      })
      const rows = data.data
      if (!organizationWide && allowedBranchIds.length > 0) {
        return rows.filter((branch) => allowedBranchIds.includes(branch.id))
      }
      return rows
    },
    enabled: organizationWide || Boolean(administrationFilterId) || !userCanPickBranch,
  })

  const warehousesQuery = useQuery({
    queryKey: ['warehouses', branchId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Warehouse>>('/warehouses', {
        params: { per_page: 100, 'filter[branch_id]': branchId },
        skipGlobalLoader: true,
      })
      return data.data
    },
    enabled: Boolean(branchId),
  })

  useEffect(() => {
    setDepartmentsLoading(departmentsQuery.isLoading)
    if (departmentsQuery.data) {
      setDepartments(departmentsQuery.data)
      if (scopedDepartmentId != null) {
        if (departmentId !== scopedDepartmentId) {
          setDepartmentId(scopedDepartmentId)
        }
      } else if (!departmentId) {
        if (organizationWide) {
          if (branchesQuery.isLoading) return
          const preferredBranchId = getActiveBranchId(user, branchId)
          const activeBranch =
            preferredBranchId != null
              ? branchesQuery.data?.find((branch) => branch.id === preferredBranchId)
              : undefined
          const matchedAdminId =
            activeBranch?.administration_id ??
            departmentsQuery.data[0]?.id ??
            null
          if (matchedAdminId != null) {
            useAuthStore.setState({ departmentId: matchedAdminId })
          }
        } else if (departmentsQuery.data[0]) {
          useAuthStore.setState({ departmentId: departmentsQuery.data[0].id })
        }
      }
    }
  }, [
    departmentsQuery.data,
    departmentsQuery.isLoading,
    departmentId,
    scopedDepartmentId,
    organizationWide,
    branchesQuery.data,
    branchesQuery.isLoading,
    branchId,
    user,
    setDepartmentId,
    setDepartments,
    setDepartmentsLoading,
  ])

  useEffect(() => {
    setBranchesLoading(branchesQuery.isLoading)
    if (branchesQuery.data) {
      setBranches(branchesQuery.data)

      if (!userCanPickBranch && scopedBranchId != null) {
        if (branchId !== scopedBranchId) {
          setBranchId(scopedBranchId)
        }
        return
      }

      const preferredBranchId = getActiveBranchId(user, branchId)
      const fallbackBranchId = preferredBranchId ?? branchesQuery.data[0]?.id ?? null

      if (fallbackBranchId != null && branchId !== fallbackBranchId) {
        const isCurrentAllowed = branchId != null && branchesQuery.data.some((branch) => branch.id === branchId)
        if (!isCurrentAllowed) {
          setBranchId(fallbackBranchId)
        }
      } else if (!branchId && fallbackBranchId != null) {
        setBranchId(fallbackBranchId)
      }
    }
  }, [
    branchesQuery.data,
    branchesQuery.isLoading,
    branchId,
    scopedBranchId,
    userCanPickBranch,
    user,
    setBranchId,
    setBranches,
    setBranchesLoading,
  ])

  useEffect(() => {
    setWarehousesLoading(warehousesQuery.isLoading)
    if (warehousesQuery.data) {
      setWarehouses(warehousesQuery.data)
      const stillValid =
        warehouseId != null && warehousesQuery.data.some((warehouse) => warehouse.id === warehouseId)
      if (!stillValid) {
        if (warehousesQuery.data[0]) {
          selectWarehouse(warehousesQuery.data[0].id)
        } else {
          useAuthStore.getState().setWarehouseId(null)
        }
      }
    }
  }, [
    warehousesQuery.data,
    warehousesQuery.isLoading,
    warehouseId,
    selectWarehouse,
    setWarehouses,
    setWarehousesLoading,
  ])
}
