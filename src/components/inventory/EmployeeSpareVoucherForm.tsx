import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { CustodyVoucher, Employee, PaginatedResponse, ProductUnit } from '../../api/types'
import { normalizeScannedDigits } from '../../lib/scanner'
import { productUnitDisplayCode } from '../../lib/inventoryBuckets'
import { Modal } from '../Modal'
import { CustodyVoucherDetails } from './CustodyVoucherDetails'

interface Props {
  mode: 'receive' | 'issue'
  branchId?: number | null
  onClose: () => void
  onChangeParty: () => void
  onSuccess?: () => void
}

export function EmployeeSpareVoucherForm({ mode, branchId, onClose, onChangeParty, onSuccess }: Props) {
  const [employeeId, setEmployeeId] = useState<number | ''>('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [search, setSearch] = useState('')
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState<CustodyVoucher | null>(null)
  const employees = useQuery({
    queryKey: ['employees', 'spare-voucher', branchId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 100, 'filter[branch_id]': branchId },
      })
      return data.data ?? []
    },
    enabled: Boolean(branchId),
  })
  const inventory = useQuery({
    queryKey: ['branch-inventory', 'spare-voucher', branchId],
    queryFn: async () => {
      const { data } = await api.get<{ units: ProductUnit[] }>('/inventory/branch', { params: { branch_id: branchId } })
      return data.units ?? []
    },
    enabled: Boolean(branchId),
  })
  const available = useMemo(() => (inventory.data ?? []).filter((unit) => mode === 'issue'
    ? unit.inventory_bucket === 'new' && unit.state === 'available' && !unit.owner_customer_id && !unit.sales_invoice_id && (!unit.origin || unit.origin === 'company_stock')
    : unit.inventory_bucket === 'custody_spare' && unit.custody_employee_id === employeeId,
  ), [inventory.data, mode, employeeId])
  const visible = useMemo(() => {
    const term = normalizeScannedDigits(search).trim().toLowerCase()
    return term ? available.filter((unit) => [unit.serial_number, unit.imei, unit.physical_serial]
      .some((value) => value?.toLowerCase().includes(term))) : available
  }, [available, search])
  const mutation = useMutation({
    mutationFn: async () => {
      const { data } = await api.post<CustodyVoucher>(`/inventory/custody/${mode}`, {
        branch_id: branchId,
        employee_id: employeeId,
        recipient_type: 'employee',
        product_unit_ids: selectedIds,
        notes: notes || undefined,
      })
      return data
    },
    onSuccess: (voucher) => { setSaved(voucher); onSuccess?.() },
  })
  const toggle = (id: number) => setSelectedIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])

  return (
    <Modal open onClose={() => { if (!mutation.isPending) onClose() }} title={mode === 'issue' ? 'إذن صرف لموظف' : 'إذن استلام من موظف'}>
      {saved ? (
        <div className="space-y-4">
          <p className="text-sm text-secondary">تم حفظ الإذن {saved.voucher_number}.</p>
          <CustodyVoucherDetails voucher={saved} />
          <div className="flex justify-end"><button type="button" className="rounded-lg bg-primary px-4 py-2 text-sm text-on-primary" onClick={onClose}>إغلاق</button></div>
        </div>
      ) : (
        <fieldset disabled={mutation.isPending} className="space-y-4">
          <button type="button" className="text-sm font-bold text-primary hover:underline" onClick={onChangeParty}>تغيير الجهة</button>
          <div>
            <label htmlFor="spare-employee" className="mb-1 block text-sm font-medium">الموظف</label>
            <select id="spare-employee" className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm" value={employeeId}
              onChange={(event) => { setEmployeeId(event.target.value ? Number(event.target.value) : ''); setSelectedIds([]) }}>
              <option value="">اختر الموظف</option>
              {(employees.data ?? []).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="spare-search" className="mb-1 block text-sm font-medium">الأجهزة الاحتياطية</label>
            <input id="spare-search" type="search" className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm" placeholder="ابحث أو امسح السريال"
              value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                const code = normalizeScannedDigits(search).trim().toLowerCase()
                const match = available.find((unit) => [unit.serial_number, unit.imei, unit.physical_serial]
                  .some((value) => value?.toLowerCase() === code))
                if (match) { toggle(match.id); setSearch('') }
              }} />
            <p className="mt-1 text-xs text-on-surface-variant">اختر جهازاً أو أكثر. المحدد: {selectedIds.length}</p>
            <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-lg border border-outline-variant p-2">
              {inventory.isFetching ? <p className="p-2 text-sm">جارٍ تحميل الأجهزة...</p> : null}
              {inventory.isError ? <p role="alert" className="p-2 text-sm text-error">{getErrorMessage(inventory.error)}</p> : null}
              {!inventory.isFetching && !inventory.isError && visible.length === 0 ? <p className="p-2 text-sm text-on-surface-variant">لا توجد أجهزة متاحة</p> : null}
              {visible.map((unit) => <label key={unit.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-primary/10">
                <input type="checkbox" checked={selectedIds.includes(unit.id)} onChange={() => toggle(unit.id)} />
                <span dir="ltr" className="font-mono">{productUnitDisplayCode(unit)}</span>
                <span>{unit.product_model?.name_ar ?? unit.product_model?.name ?? 'جهاز'}</span>
              </label>)}
            </div>
          </div>
          <div><label htmlFor="spare-notes" className="mb-1 block text-sm font-medium">ملاحظات</label>
            <textarea id="spare-notes" className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
          {mutation.isError ? <p role="alert" className="text-sm text-error">{getErrorMessage(mutation.error)}</p> : null}
          <div className="flex justify-end gap-2">
            <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={onClose}>إلغاء</button>
            <button type="button" className="rounded-lg bg-primary px-4 py-2 text-sm text-on-primary disabled:opacity-50" disabled={!branchId || !employeeId || selectedIds.length === 0 || mutation.isPending}
              onClick={() => mutation.mutate()}>{mutation.isPending ? 'جاري الحفظ...' : 'حفظ'}</button>
          </div>
        </fieldset>
      )}
    </Modal>
  )
}
