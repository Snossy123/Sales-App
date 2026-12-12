import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type {
  AccessoryPackage,
  AccessoryWarehouseStock,
  Branch,
  Department,
  PaginatedResponse,
  ProductModel,
  Warehouse,
} from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { ToastBanner } from '../components/ToastBanner'
import { NumericInput } from '../components/ui/NumericInput'
import { userCanPerform } from '../lib/access'
import { useAuthStore } from '../stores/authStore'


const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'

type Tab = 'add' | 'distribute' | 'return'
type TargetKind = 'accessory' | 'package'

function warehouseLabel(warehouse?: Warehouse | null, warehouseId?: number): string {
  const name = warehouse?.name_ar || warehouse?.name || warehouseId
  const kind = warehouse?.is_central ? 'إدارة' : 'فرع'
  return `${name} (${kind})`
}

function stockQty(row: AccessoryWarehouseStock): number {
  return row.available ?? Math.max(0, Number(row.quantity ?? 0) - Number(row.reserved ?? 0))
}

export function AccessoryStockPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canAdd = userCanPerform(user, 'accessory_stock.add')
  const canDistribute = userCanPerform(user, 'accessory_stock.distribute')
  const canReturn = userCanPerform(user, 'accessory_stock.return')
  const [tab, setTab] = useState<Tab>('add')
  const [targetKind, setTargetKind] = useState<TargetKind>('accessory')
  const [departmentId, setDepartmentId] = useState<number | ''>('')
  const [branchId, setBranchId] = useState<number | ''>('')
  const [productModelId, setProductModelId] = useState<number | ''>('')
  const [packageId, setPackageId] = useState<number | ''>('')
  const [quantity, setQuantity] = useState('1')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const departmentsQuery = useQuery({
    queryKey: ['administrations', 'accessory-stock'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Department>>('/administrations', {
        params: { per_page: 100 },
      })
      return data.data
    },
  })

  const branchesQuery = useQuery({
    queryKey: ['branches', 'accessory-stock', departmentId],
    enabled: departmentId !== '',
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 100, 'filter[administration_id]': departmentId },
      })
      return data.data
    },
  })

  const accessoriesQuery = useQuery({
    queryKey: ['accessories', 'stock-page'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ProductModel>>('/accessories', {
        params: { per_page: 100, 'filter[is_active]': 1 },
      })
      return data.data
    },
  })

  const stocksQuery = useQuery({
    queryKey: ['accessories', 'stocks'],
    queryFn: async () => {
      const { data } = await api.get<{ data: AccessoryWarehouseStock[] }>('/accessories/stocks')
      return data.data
    },
  })

  const packagesQuery = useQuery({
    queryKey: ['accessory-packages', 'stock-page'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<AccessoryPackage>>('/accessory-packages', {
        params: { per_page: 100, include: 'items.productModel', 'filter[is_active]': 1 },
      })
      return data.data
    },
  })

  const selectedPackage = useMemo(
    () => (packagesQuery.data ?? []).find((pkg) => pkg.id === packageId),
    [packageId, packagesQuery.data],
  )

  const stockMatrix = useMemo(() => {
    const stocks = stocksQuery.data ?? []
    const catalog = accessoriesQuery.data ?? []
    const extraFromStocks: ProductModel[] = []
    const seenIds = new Set(catalog.map((item) => item.id))
    for (const row of stocks) {
      const product = row.product_model
      if (!product || seenIds.has(product.id)) continue
      seenIds.add(product.id)
      extraFromStocks.push(product)
    }
    const accessories = [...catalog, ...extraFromStocks]

    const warehouses: Warehouse[] = []
    const warehouseSeen = new Set<number>()
    for (const row of stocks) {
      if (warehouseSeen.has(row.warehouse_id)) continue
      warehouseSeen.add(row.warehouse_id)
      warehouses.push(
        row.warehouse ?? {
          id: row.warehouse_id,
          name: String(row.warehouse_id),
          code: '',
        },
      )
    }
    warehouses.sort((a, b) => {
      if (Boolean(a.is_central) !== Boolean(b.is_central)) return a.is_central ? -1 : 1
      return (a.name_ar || a.name || '').localeCompare(b.name_ar || b.name || '', 'ar')
    })

    const qtyByKey = new Map<string, number>()
    for (const row of stocks) {
      qtyByKey.set(`${row.warehouse_id}:${row.product_model_id}`, stockQty(row))
    }

    return { accessories, warehouses, qtyByKey }
  }, [accessoriesQuery.data, stocksQuery.data])

  const packagePreview = useMemo(() => {
    if (!selectedPackage) return []
    const multiplier = Math.max(1, Number(quantity) || 1)
    return (selectedPackage.items ?? []).map((item) => ({
      key: item.product_model_id,
      name: item.product_model?.name_ar || item.product_model?.name || item.product_model_id,
      quantity: item.quantity * multiplier,
    }))
  }, [quantity, selectedPackage])

  const tabs: { id: Tab; label: string }[] = [
    canAdd ? { id: 'add' as const, label: 'استلام' } : null,
    canDistribute ? { id: 'distribute' as const, label: 'توزيع للفرع' } : null,
    canReturn ? { id: 'return' as const, label: 'مرتجع للإدارة' } : null,
  ].filter((item): item is { id: Tab; label: string } => item !== null)
  const activeTab = tabs.some((item) => item.id === tab) ? tab : tabs[0]?.id

  const mutation = useMutation({
    mutationFn: async () => {
      if (!activeTab) throw new Error('لا توجد صلاحية لهذا الإجراء')
      const payload = {
        administration_id: Number(departmentId),
        quantity: Math.max(1, Number(quantity) || 1),
        ...(targetKind === 'package'
          ? { accessory_package_id: Number(packageId) }
          : { product_model_id: Number(productModelId) }),
        ...(activeTab !== 'add' ? { branch_id: Number(branchId) } : {}),
      }
      const path =
        activeTab === 'add'
          ? '/accessory-stock/add'
          : activeTab === 'distribute'
            ? '/accessory-stock/distribute'
            : '/accessory-stock/return'
      const { data } = await api.post(path, payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['accessories'] })
      queryClient.invalidateQueries({ queryKey: ['accessories', 'stocks'] })
      setQuantity('1')
      setError('')
      setSuccess(
        activeTab === 'add' ? 'تم استلام الكمية' : activeTab === 'distribute' ? 'تم التوزيع' : 'تم الاسترجاع',
      )
    },
    onError: (err) => setError(getErrorMessage(err)),
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (departmentId === '') {
      setError('اختر الإدارة')
      return
    }
    if (targetKind === 'accessory' && productModelId === '') {
      setError('اختر الإدارة والإكسسوار')
      return
    }
    if (targetKind === 'package' && packageId === '') {
      setError('اختر الإدارة والباكدج')
      return
    }
    if (!activeTab) return
    if (activeTab !== 'add' && branchId === '') {
      setError('اختر الفرع')
      return
    }
    mutation.mutate()
  }

  return (
    <div>
      <PageHeader
        title="مخزون الإكسسوارات"
        subtitle="استلام وتوزيع ومرتجع بالكمية (بدون سيريال)"
      />

      {error && (
        <div className="mb-md rounded-lg border border-error/30 bg-error-container/30 p-md text-sm text-error">
          {error}
        </div>
      )}
      {success && <ToastBanner message={success} onDismiss={() => setSuccess('')} />}

      {activeTab && <div className="mb-md flex gap-sm">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-md py-2 text-sm ${
              activeTab === item.id
                ? 'bg-primary text-on-primary'
                : 'border border-outline-variant bg-surface-container-lowest'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>}

      {activeTab && <form
        onSubmit={onSubmit}
        className="mb-lg grid grid-cols-1 gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-md md:grid-cols-2"
      >
        <label className="text-sm">
          الإدارة
          <select
            className={inputClass}
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value ? Number(e.target.value) : '')
              setBranchId('')
            }}
            required
          >
            <option value="">اختر</option>
            {(departmentsQuery.data ?? []).map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name_ar || dept.name}
              </option>
            ))}
          </select>
        </label>

        {activeTab !== 'add' && (
          <label className="text-sm">
            الفرع
            <select
              className={inputClass}
              value={branchId}
              onChange={(e) => setBranchId(e.target.value ? Number(e.target.value) : '')}
              required
            >
              <option value="">اختر</option>
              {(branchesQuery.data ?? []).map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name_ar || branch.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="text-sm">
          النوع
          <select
            className={inputClass}
            value={targetKind}
            onChange={(e) => {
              setTargetKind(e.target.value as TargetKind)
              setProductModelId('')
              setPackageId('')
            }}
          >
            <option value="accessory">إكسسوار</option>
            <option value="package">باكدج</option>
          </select>
        </label>

        {targetKind === 'accessory' ? (
          <label className="text-sm">
            الإكسسوار
            <select
              className={inputClass}
              value={productModelId}
              onChange={(e) => setProductModelId(e.target.value ? Number(e.target.value) : '')}
              required
            >
              <option value="">اختر</option>
              {(accessoriesQuery.data ?? []).map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name_ar || acc.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="text-sm">
            الباكدج
            <select
              className={inputClass}
              value={packageId}
              onChange={(e) => setPackageId(e.target.value ? Number(e.target.value) : '')}
              required
            >
              <option value="">اختر</option>
              {(packagesQuery.data ?? []).map((pkg) => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.name_ar || pkg.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="text-sm">
          الكمية
          <NumericInput
            type="number"
            min={1}
            className={inputClass}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </label>

        {targetKind === 'package' && packagePreview.length > 0 && (
          <div className="md:col-span-2 rounded-lg border border-outline-variant bg-surface-container px-sm py-2 text-sm">
            <p className="mb-1 font-medium">القطع التي ستتحرك</p>
            <ul className="list-disc pe-5">
              {packagePreview.map((item) => (
                <li key={item.key}>
                  {item.name} × {item.quantity}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={mutation.isPending}
            className="flex items-center gap-xs rounded-lg bg-primary px-md py-2 text-sm text-on-primary"
          >
            <Icon name="check" size={18} />
            تنفيذ
          </button>
        </div>
      </form>}

      <h2 className="mb-sm text-base font-medium">أرصدة المخازن</h2>
      <AsyncState
        isLoading={stocksQuery.isLoading || accessoriesQuery.isLoading}
        isError={stocksQuery.isError || accessoriesQuery.isError}
        error={stocksQuery.error ?? accessoriesQuery.error}
      >
        {stockMatrix.accessories.length === 0 || stockMatrix.warehouses.length === 0 ? (
          <p className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md text-sm text-on-surface-variant">
            لا توجد أرصدة بعد
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface-container-lowest">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container">
                  <th className="sticky start-0 z-10 bg-surface-container px-sm py-2 text-start font-medium">
                    المخزن
                  </th>
                  {stockMatrix.accessories.map((item) => (
                    <th
                      key={item.id}
                      className="whitespace-nowrap px-sm py-2 text-center font-medium"
                    >
                      {item.name_ar || item.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stockMatrix.warehouses.map((warehouse) => (
                  <tr key={warehouse.id} className="border-b border-outline-variant last:border-b-0">
                    <td className="sticky start-0 z-10 whitespace-nowrap bg-surface-container-lowest px-sm py-2 font-medium">
                      {warehouseLabel(warehouse, warehouse.id)}
                    </td>
                    {stockMatrix.accessories.map((item) => (
                      <td key={item.id} className="px-sm py-2 text-center tabular-nums">
                        {stockMatrix.qtyByKey.get(`${warehouse.id}:${item.id}`) ?? 0}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AsyncState>
    </div>
  )
}
