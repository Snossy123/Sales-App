import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { CustodyVoucher, Employee, PaginatedResponse, ProductUnit } from '../../api/types'
import { normalizeScannedInput } from '../../lib/scanner'
import { normalizeDigits } from '../../lib/normalizeDigits'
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

const normalizeCode = (value: string) => normalizeDigits(normalizeScannedInput(value)).toLowerCase()

export function EmployeeSpareVoucherForm({ mode, branchId, onClose, onChangeParty, onSuccess }: Props) {
  const [employeeId, setEmployeeId] = useState<number | ''>('')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [search, setSearch] = useState('')
  const [scanMessage, setScanMessage] = useState('')
  const scanRef = useRef<HTMLInputElement>(null)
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
    const term = normalizeCode(search)
    return term ? available.filter((unit) => [unit.serial_number, unit.imei, unit.physical_serial]
      .some((value) => normalizeCode(value ?? '').includes(term))) : available
  }, [available, search])
  const selectedUnits = available.filter((unit) => selectedIds.includes(unit.id))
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
  const toggle = (id: number) => {
    setScanMessage('')
    setSelectedIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])
  }
  const addScannedUnit = (raw: string) => {
    const code = normalizeCode(raw)
    if (!code) return
    if (!employeeId) {
      setScanMessage('اختر الموظف أولًا.')
      return
    }
    if (inventory.isFetching) {
      setScanMessage('انتظر حتى يكتمل تحميل أجهزة الفرع.')
      return
    }
    const match = available.find((unit) => [unit.serial_number, unit.imei, unit.physical_serial, productUnitDisplayCode(unit)]
      .some((value) => normalizeCode(value ?? '') === code))
    if (!match) {
      setScanMessage('هذا السريال غير موجود ضمن الأجهزة المتاحة للصرف في الفرع.')
      return
    }
    if (selectedIds.includes(match.id)) {
      setScanMessage('هذا الجهاز مضاف بالفعل إلى الإذن.')
      setSearch('')
      return
    }
    setSelectedIds((ids) => [...ids, match.id])
    setSearch('')
    setScanMessage(`تمت إضافة الجهاز ${productUnitDisplayCode(match)}.`)
    scanRef.current?.focus()
  }

  return (
    <Modal open onClose={() => { if (!mutation.isPending) onClose() }} title={mode === 'issue' ? 'إذن صرف لموظف' : 'إذن استلام من موظف'}>
      {saved ? (
        <div className="space-y-4">
          <p className="text-sm text-secondary">تم حفظ الإذن {saved.voucher_number}{mode === 'issue' ? ' وتسجيل الأجهزة في عهدة الموظف وخصمها من المخزون المتاح.' : ' وإعادة الأجهزة إلى المخزون المتاح.'}</p>
          <CustodyVoucherDetails voucher={saved} />
          <div className="flex justify-end"><button type="button" className="rounded-lg bg-primary px-4 py-2 text-sm text-on-primary" onClick={onClose}>إغلاق</button></div>
        </div>
      ) : (
        <fieldset disabled={mutation.isPending} className="space-y-4">
          <button type="button" className="text-sm font-bold text-primary hover:underline" onClick={onChangeParty}>تغيير الجهة</button>
          <div>
            <label htmlFor="spare-employee" className="mb-1 block text-sm font-medium">الموظف</label>
            <select id="spare-employee" className="w-full rounded-lg border border-outline-variant px-3 py-2 text-sm" value={employeeId}
              onChange={(event) => { setEmployeeId(event.target.value ? Number(event.target.value) : ''); setSelectedIds([]); setScanMessage('') }}>
              <option value="">اختر الموظف</option>
              {(employees.data ?? []).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="spare-search" className="mb-1 block text-sm font-medium">{mode === 'issue' ? 'الأجهزة المتاحة للصرف' : 'الأجهزة الاحتياطية لدى الموظف'}</label>
            <div className="flex gap-2">
              <input ref={scanRef} id="spare-search" type="search" autoComplete="off" className="min-h-11 min-w-0 flex-1 rounded-lg border border-outline-variant px-3 py-2 text-sm" placeholder="امسح السريال ثم اضغط Enter"
                value={search} onChange={(event) => { setSearch(event.target.value); setScanMessage('') }} onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  addScannedUnit(event.currentTarget.value)
                }} />
              <button type="button" className="min-h-11 rounded-lg border border-outline-variant px-3 text-sm font-medium text-primary disabled:opacity-50" disabled={!search.trim() || inventory.isFetching} onClick={() => addScannedUnit(search)}>إضافة</button>
            </div>
            <p className="mt-1 text-xs text-on-surface-variant">امسح الأجهزة تباعًا، أو اخترها من القائمة. {mode === 'issue' ? `سيتم خصم ${selectedIds.length} من المخزون المتاح عند حفظ الإذن.` : `ستعود ${selectedIds.length} أجهزة إلى المخزون المتاح عند حفظ الإذن.`}</p>
            <p aria-live="polite" className={`mt-1 min-h-5 text-xs ${scanMessage.startsWith('تمت إضافة') ? 'text-primary' : 'text-error'}`}>{scanMessage}</p>
            {selectedUnits.length > 0 && <div className="mt-2 rounded-lg bg-primary/5 p-2">
              <div className="mb-1 text-xs font-semibold text-on-surface">الأجهزة المسجلة في الإذن ({selectedUnits.length})</div>
              <div className="flex flex-wrap gap-2">{selectedUnits.map((unit) => <span key={unit.id} className="inline-flex items-center gap-1 rounded-md border border-primary/20 bg-surface px-2 py-1 text-xs text-on-surface"><span dir="ltr" className="font-mono">{productUnitDisplayCode(unit)}</span><button type="button" aria-label={`إزالة الجهاز ${productUnitDisplayCode(unit)}`} className="px-1 text-error" onClick={() => toggle(unit.id)}>×</button></span>)}</div>
            </div>}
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
              onClick={() => mutation.mutate()}>{mutation.isPending ? 'جاري الحفظ...' : `حفظ الإذن (${selectedIds.length})`}</button>
          </div>
        </fieldset>
      )}
    </Modal>
  )
}
