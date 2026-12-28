import { useMemo, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import type { Customer, CustomerContractDevice } from '../../api/types'
import { useEnterToNextField } from '../../hooks/useEnterToNextField'
import { Modal } from '../Modal'
import { TextArea } from '../ui/TextArea'
import { TextInput } from '../ui/TextInput'
import { CustomerLegacyDevicesFields } from './CustomerLegacyDevicesFields'
import { CustomerPhoneFields } from './CustomerPhoneFields'
import {
  CustomerAttachmentsSection,
  uploadCustomerAttachments,
  type PendingAttachment,
} from './CustomerAttachmentsSection'
import {
  customerToPhoneEntries,
  defaultPhoneEntries,
  emptyGuarantorForm,
  getMissingCustomerFields,
  guarantorToForm,
  hasGuarantorData,
  isReferralCustomer,
  phoneEntriesToPayload,
  type CustomerPhoneEntry,
} from '../../lib/customerForm'
import { useAuthStore } from '../../stores/authStore'
import {
  emptyLegacyDeviceDraft,
  legacyDevicesAreComplete,
  registerCustomerLegacyDevices,
  type LegacyDeviceDraft,
} from '../../lib/customerLegacyDevices'

const inputClass = 'w-full rounded border border-outline-variant px-sm py-2'
const missingInputClass = 'w-full rounded border border-amber-500 bg-amber-50/40 px-sm py-2'

interface CustomerCreateModalProps {
  open: boolean
  onClose: () => void
  onCreated?: (customer: Customer, devices?: CustomerContractDevice[]) => void
  onUpdated?: (customer: Customer) => void
  mode?: 'create' | 'edit'
  initialCustomer?: Customer | null
  startWithDevices?: boolean
}

const emptyForm = { name: '', national_id: '', address: '', distinctive_mark: '' }

export function CustomerCreateModal(props: CustomerCreateModalProps) {
  if (!props.open) return null
  if (props.mode === 'edit' && props.initialCustomer?.id) {
    return <CustomerEditPrefillLoader {...props} />
  }
  return <CustomerCreateForm key="create" {...props} />
}

function CustomerEditPrefillLoader(props: CustomerCreateModalProps) {
  const customerId = props.initialCustomer!.id
  const detailQuery = useQuery({
    queryKey: ['customer', customerId, 'modal-prefill'],
    enabled: props.open,
    queryFn: async () => {
      const { data } = await api.get<Customer>(`/customers/${customerId}`, {
        params: { include: 'guarantors,branch,distributor,distributorProfile,salesUser,referredByCustomer' },
      })
      return data
    },
  })

  if (detailQuery.isLoading) {
    return createPortal(
      <Modal
        open={props.open}
        onClose={props.onClose}
        title={`إكمال / تعديل بيانات العميل: ${props.initialCustomer?.name ?? ''}`}
        size="lg"
      >
        <div className="space-y-sm py-md" aria-busy="true" aria-label="جاري تحميل بيانات العميل">
          <div className="h-10 animate-pulse rounded bg-surface-container/60" />
          <div className="h-10 animate-pulse rounded bg-surface-container/60" />
          <div className="h-20 animate-pulse rounded bg-surface-container/60" />
        </div>
      </Modal>,
      document.body,
    )
  }

  const prefill = detailQuery.data ?? props.initialCustomer!
  return (
    <CustomerCreateForm
      key={`edit-${prefill.id}-${detailQuery.dataUpdatedAt}`}
      {...props}
      initialCustomer={prefill}
    />
  )
}

function CustomerCreateForm({
  open,
  onClose,
  onCreated,
  onUpdated,
  mode = 'create',
  initialCustomer = null,
  startWithDevices = false,
}: CustomerCreateModalProps) {
  const isEdit = mode === 'edit' && Boolean(initialCustomer?.id)
  const queryClient = useQueryClient()
  const branchId = useAuthStore((s) => s.branchId)
  const onEnterToNextField = useEnterToNextField()

  const [phones, setPhones] = useState<CustomerPhoneEntry[]>(() =>
    isEdit && initialCustomer ? customerToPhoneEntries(initialCustomer) : defaultPhoneEntries(),
  )
  const [form, setForm] = useState(() =>
    isEdit && initialCustomer
      ? {
          name: initialCustomer.name ?? '',
          national_id: initialCustomer.national_id ?? '',
          address: initialCustomer.address ?? '',
          distinctive_mark: initialCustomer.distinctive_mark ?? '',
        }
      : emptyForm,
  )
  const [withGuarantor, setWithGuarantor] = useState(() =>
    Boolean(isEdit && initialCustomer?.guarantors?.length),
  )
  const [guarantor, setGuarantor] = useState(() =>
    isEdit && initialCustomer?.guarantors?.[0]
      ? guarantorToForm(initialCustomer.guarantors[0])
      : emptyGuarantorForm,
  )
  const [pendingFiles, setPendingFiles] = useState<PendingAttachment[]>([])
  const [isLegacyCustomer, setIsLegacyCustomer] = useState(!isEdit && startWithDevices)
  const [legacyDevices, setLegacyDevices] = useState<LegacyDeviceDraft[]>([emptyLegacyDeviceDraft()])
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [savedCustomer, setSavedCustomer] = useState<Customer | null>(null)
  const [deviceError, setDeviceError] = useState<string | null>(null)

  const liveMissing = useMemo(() => {
    const primaryPhone = phones[0]?.number ?? ''
    return getMissingCustomerFields({
      name: form.name,
      phone: primaryPhone,
      national_id: form.national_id,
      address: form.address,
    })
  }, [form.address, form.name, form.national_id, phones])

  const missingSet = useMemo(() => new Set(liveMissing.map((m) => m.field)), [liveMissing])
  const referralFlag = isEdit && isReferralCustomer(initialCustomer)

  const handleGuarantorModeChange = (next: boolean) => {
    setWithGuarantor(next)
    if (!next) setGuarantor(emptyGuarantorForm)
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (isEdit && initialCustomer) {
        const payload: Record<string, unknown> = {
          ...form,
          ...phoneEntriesToPayload(phones),
        }
        if (withGuarantor && hasGuarantorData(guarantor)) {
          payload.guarantors = [guarantor]
        } else if (!withGuarantor) {
          payload.guarantors = []
        }
        const { data } = await api.put<Customer>(`/customers/${initialCustomer.id}`, payload)
        if (pendingFiles.length > 0) {
          await uploadCustomerAttachments(data.id, pendingFiles)
        }
        return { customer: data, devices: [] as CustomerContractDevice[], deviceError: null }
      }

      let customer = savedCustomer
      if (!customer) {
        const payload: Record<string, unknown> = {
          ...form,
          ...phoneEntriesToPayload(phones),
          ...(branchId ? { branch_id: branchId } : {}),
        }
        if (withGuarantor && hasGuarantorData(guarantor)) {
          payload.guarantors = [guarantor]
        }
        const { data } = await api.post<Customer>('/customers', payload)
        customer = data
        if (pendingFiles.length > 0) {
          await uploadCustomerAttachments(customer.id, pendingFiles)
        }
      }

      if (!isLegacyCustomer) {
        return { customer, devices: [] as CustomerContractDevice[], deviceError: null }
      }

      const result = await registerCustomerLegacyDevices(customer.id, legacyDevices)
      return { customer, devices: result.registered, deviceError: result.error }
    },
    onSuccess: ({ customer, devices, deviceError: nextDeviceError }) => {
      setSavedCustomer(customer)
      setDeviceError(nextDeviceError)
      void queryClient.invalidateQueries({ queryKey: ['customers'] })
      void queryClient.invalidateQueries({ queryKey: ['customer', customer.id] })
      void queryClient.invalidateQueries({ queryKey: ['customers', customer.id, 'devices'] })
      if (nextDeviceError) return
      if (isEdit) {
        onUpdated?.(customer)
      } else {
        onCreated?.(customer, devices)
      }
      onClose()
    },
  })

  const [validationError, setValidationError] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setSubmitAttempted(true)
    setValidationError(null)
    if (!form.name.trim()) {
      setValidationError('يرجى إدخال اسم العميل.')
      return
    }
    const primaryPhone = (phones[0]?.number ?? '').trim()
    if (!/^01[0125][0-9]{8}$/.test(primaryPhone)) {
      setValidationError('يرجى إدخال رقم هاتف مصري صحيح مكون من 11 رقمًا ويبدأ بـ 01.')
      return
    }
    if (form.national_id.trim() && !/^[0-9]{14}$/.test(form.national_id.trim())) {
      setValidationError('الرقم القومي يجب أن يتكون من 14 رقمًا بالضبط.')
      return
    }
    if (withGuarantor && hasGuarantorData(guarantor)) {
      if (!guarantor.name.trim() || !guarantor.phone.trim()) {
        setValidationError('يرجى إكمال اسم ورقم هاتف الضامن أو اختيار «بدون ضامن».')
        return
      }
    }
    if (!isEdit && isLegacyCustomer && !legacyDevicesAreComplete(legacyDevices)) {
      setValidationError('يرجى استكمال بيانات الأجهزة القديمة أو إيقاف خيار الجهاز القديم.')
      return
    }
    saveMutation.mutate()
  }

  if (!open) return null

  return createPortal(
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `إكمال / تعديل بيانات العميل: ${initialCustomer?.name ?? ''}` : 'إضافة عميل'}
      size="lg"
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        onKeyDown={onEnterToNextField}
        className="max-h-[min(70vh,640px)] space-y-md overflow-y-auto pe-xs"
      >
        {isEdit && referralFlag && (
          <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-on-surface">
            هذا العميل مرتبط بترشيح — سيتم الاحتفاظ بمصدر العميل ورابط الترشيح والمسودة والجهاز تلقائيًا بعد الحفظ.
          </div>
        )}

        {liveMissing.length > 0 && (isEdit || submitAttempted) && (
          <div role="alert" className="rounded-lg border border-amber-500/50 bg-amber-50 px-3 py-2.5 text-xs text-amber-950">
            <p className="font-bold">حقول أساسية ناقصة أو غير صالحة:</p>
            <ul className="mt-1 list-disc space-y-0.5 ps-5">
              {liveMissing.map((item) => (
                <li key={item.field}>{item.label}</li>
              ))}
            </ul>
          </div>
        )}

        <section>
          <h3 className="mb-sm text-sm font-bold text-on-surface">بيانات العميل</h3>
          <div className="grid grid-cols-12 gap-sm">
            <label className="col-span-12 block text-sm sm:col-span-4">
              <span className="mb-xs block text-on-surface-variant">السيد *</span>
              <TextInput
                mode="arabic"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className={isEdit && missingSet.has('name') ? missingInputClass : inputClass}
              />
            </label>
            <label className="col-span-12 block text-sm sm:col-span-4">
              <span className="mb-xs block text-on-surface-variant">
                الرقم القومي (14 رقم — مطلوب للتعاقد)
                {(isEdit || submitAttempted) && missingSet.has('national_id') && <span className="ms-1 text-xs font-bold text-amber-800">ناقص</span>}
              </span>
              <TextInput
                mode="phone"
                value={form.national_id}
                onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                dir="ltr"
                className={(isEdit || submitAttempted) && missingSet.has('national_id') ? missingInputClass : inputClass}
              />
            </label>
            <label className="col-span-12 block text-sm sm:col-span-4">
              <span className="mb-xs block text-on-surface-variant">
                العنوان (مطلوب للتعاقد)
                {(isEdit || submitAttempted) && missingSet.has('address') && <span className="ms-1 text-xs font-bold text-amber-800">ناقص</span>}
              </span>
              <TextInput
                mode="arabic"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={(isEdit || submitAttempted) && missingSet.has('address') ? missingInputClass : inputClass}
              />
            </label>
            <CustomerPhoneFields phones={phones} onChange={setPhones} />
            <label className="col-span-12 block text-sm">
              <span className="mb-xs block text-on-surface-variant">علامة مميزة بالتفصيل</span>
              <TextArea
                mode="arabic"
                value={form.distinctive_mark}
                onChange={(e) => setForm({ ...form, distinctive_mark: e.target.value })}
                rows={3}
                className={inputClass}
              />
            </label>
            <div className="col-span-12 block text-sm">
              <span className="mb-xs block text-on-surface-variant">الضامن</span>
              <div className="flex w-fit gap-1 rounded-lg border border-outline-variant p-0.5 text-sm">
                <button
                  type="button"
                  onClick={() => handleGuarantorModeChange(true)}
                  className={`rounded px-md py-1.5 font-medium ${
                    withGuarantor ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                  }`}
                >
                  ضامن
                </button>
                <button
                  type="button"
                  onClick={() => handleGuarantorModeChange(false)}
                  className={`rounded px-md py-1.5 font-medium ${
                    !withGuarantor ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                  }`}
                >
                  بدون ضامن
                </button>
              </div>
            </div>
          </div>
        </section>

        {withGuarantor && (
          <section className="rounded-lg border border-outline-variant p-sm">
            <h3 className="mb-sm text-sm font-bold text-on-surface">بيانات الضامن</h3>
            <div className="grid grid-cols-12 gap-sm">
              <label className="col-span-12 block text-sm sm:col-span-4">
                <span className="mb-xs block text-on-surface-variant">الاسم *</span>
                <TextInput
                  mode="arabic"
                  value={guarantor.name}
                  onChange={(e) => setGuarantor({ ...guarantor, name: e.target.value })}
                  required
                  className={inputClass}
                />
              </label>
              <label className="col-span-12 block text-sm sm:col-span-4">
                <span className="mb-xs block text-on-surface-variant">الرقم القومي</span>
                <TextInput
                  mode="phone"
                  value={guarantor.national_id}
                  onChange={(e) => setGuarantor({ ...guarantor, national_id: e.target.value })}
                  dir="ltr"
                  className={inputClass}
                />
              </label>
              <label className="col-span-12 block text-sm sm:col-span-4">
                <span className="mb-xs block text-on-surface-variant">الصلة</span>
                <TextInput
                  mode="arabic"
                  value={guarantor.relationship}
                  onChange={(e) => setGuarantor({ ...guarantor, relationship: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="col-span-12 block text-sm sm:col-span-6">
                <span className="mb-xs block text-on-surface-variant">العنوان</span>
                <TextInput
                  mode="arabic"
                  value={guarantor.address}
                  onChange={(e) => setGuarantor({ ...guarantor, address: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="col-span-12 block text-sm sm:col-span-6">
                <span className="mb-xs block text-on-surface-variant">رقم الهاتف *</span>
                <TextInput
                  mode="phone"
                  value={guarantor.phone}
                  onChange={(e) => setGuarantor({ ...guarantor, phone: e.target.value })}
                  required
                  dir="ltr"
                  className={inputClass}
                />
              </label>
            </div>
          </section>
        )}

        {!isEdit && (
          <CustomerLegacyDevicesFields
            enabled={isLegacyCustomer}
            onEnabledChange={setIsLegacyCustomer}
            devices={legacyDevices}
            onChange={setLegacyDevices}
            showErrors={submitAttempted && isLegacyCustomer}
            compact
          />
        )}

        <CustomerAttachmentsSection
          mode="create"
          pendingFiles={pendingFiles}
          onPendingChange={setPendingFiles}
        />

        {validationError && (
          <p role="alert" className="rounded-lg border border-error/40 bg-error/5 px-3 py-2 text-sm text-error">
            {validationError}
          </p>
        )}
        {saveMutation.isError && (
          <p role="alert" className="rounded-lg border border-error/40 bg-error/5 px-3 py-2 text-sm text-error">
            {getErrorMessage(saveMutation.error)}
          </p>
        )}
        {deviceError && (
          <p className="text-sm text-error">تم حفظ العميل. {deviceError}</p>
        )}

        <div className="flex justify-end gap-sm">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-outline-variant px-md py-2 text-sm font-bold text-on-surface-variant"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="rounded-lg bg-primary px-md py-2 text-sm font-bold text-on-primary disabled:opacity-50"
          >
            {saveMutation.isPending
              ? 'جاري الحفظ...'
              : isEdit
                ? 'حفظ والعودة للعقد'
                : savedCustomer && deviceError
                  ? 'إعادة تسجيل الجهاز'
                  : 'حفظ العميل'}
          </button>
        </div>
      </form>
    </Modal>,
    document.body,
  )
}
