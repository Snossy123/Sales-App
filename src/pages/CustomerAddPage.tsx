import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { Customer } from '../api/types'
import { useProcedureDraft } from '../hooks/useProcedureDraft'
import { useAuthStore } from '../stores/authStore'
import { userCanPerform } from '../lib/access'
import {
  PROCEDURE_DRAFT_IDS,
  readProcedureDraft,
  useProcedureDraftStore,
} from '../stores/procedureDraftStore'
import {
  CustomerAttachmentsSection,
  uploadCustomerAttachments,
  type PendingAttachment,
} from '../components/customers/CustomerAttachmentsSection'
import { CustomerLegacyDevicesFields } from '../components/customers/CustomerLegacyDevicesFields'
import { CustomerPhoneFields } from '../components/customers/CustomerPhoneFields'
import { Icon } from '../components/Icon'
import { TextArea } from '../components/ui/TextArea'
import { TextInput } from '../components/ui/TextInput'
import { SalesPageShell } from '../components/SalesPageShell'
import {
  defaultPhoneEntries,
  emptyGuarantorForm,
  hasGuarantorData,
  phoneEntriesToPayload,
  type CustomerPhoneEntry,
  type GuarantorFormState,
} from '../lib/customerForm'
import {
  emptyLegacyDeviceDraft,
  hydrateLegacyDeviceDraft,
  legacyDevicesAreComplete,
  registerCustomerLegacyDevices,
  type LegacyDeviceDraft,
} from '../lib/customerLegacyDevices'

const inputClass = 'w-full rounded border border-outline-variant px-sm py-2'

type CustomerCreateDraft = {
  form: { name: string; national_id: string; address: string; distinctive_mark: string }
  phones: CustomerPhoneEntry[]
  withGuarantor: boolean
  guarantor: GuarantorFormState
  isLegacyCustomer: boolean
  legacyDevices: LegacyDeviceDraft[]
}

const emptyCustomerFields = { name: '', national_id: '', address: '', distinctive_mark: '' }

export function CustomerAddPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const userId = user?.id ?? null
  const branchId = useAuthStore((s) => s.branchId)
  const canCreateDistributor = userCanPerform(user, 'distributors.add') || userCanPerform(user, 'distributors.manage')
  const saved = readProcedureDraft<CustomerCreateDraft>(PROCEDURE_DRAFT_IDS.customerCreate, userId)
  const [phones, setPhones] = useState<CustomerPhoneEntry[]>(() => saved?.phones ?? defaultPhoneEntries())
  const [form, setForm] = useState(() => saved?.form ?? emptyCustomerFields)
  const [withGuarantor, setWithGuarantor] = useState(() => saved?.withGuarantor ?? false)
  const [guarantor, setGuarantor] = useState(() => saved?.guarantor ?? emptyGuarantorForm)
  const [createDistributorProfile, setCreateDistributorProfile] = useState(false)
  const [pendingFiles, setPendingFiles] = useState<PendingAttachment[]>([])
  const [isLegacyCustomer, setIsLegacyCustomer] = useState(() => saved?.isLegacyCustomer ?? false)
  const [legacyDevices, setLegacyDevices] = useState<LegacyDeviceDraft[]>(
    () => (saved?.legacyDevices ?? [emptyLegacyDeviceDraft()]).map(hydrateLegacyDeviceDraft),
  )
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [deviceWarning, setDeviceWarning] = useState<string | null>(null)

  const customerDraftSnapshot = useMemo<CustomerCreateDraft>(
    () => ({ form, phones, withGuarantor, guarantor, isLegacyCustomer, legacyDevices }),
    [form, phones, withGuarantor, guarantor, isLegacyCustomer, legacyDevices],
  )
  const isCustomerDraftMeaningful = Boolean(
    form.name.trim() ||
      form.national_id.trim() ||
      form.address.trim() ||
      form.distinctive_mark.trim() ||
      phones.some((phone) => phone.number.trim()) ||
      withGuarantor ||
      isLegacyCustomer,
  )

  useProcedureDraft({
    id: PROCEDURE_DRAFT_IDS.customerCreate,
    userId,
    titleAr: 'إضافة عميل',
    resumePath: '/customers/add',
    snapshot: customerDraftSnapshot,
    isMeaningful: isCustomerDraftMeaningful,
  })

  const handleGuarantorModeChange = (next: boolean) => {
    setWithGuarantor(next)
    if (!next) {
      setGuarantor(emptyGuarantorForm)
    }
  }

  const createMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        ...form,
        ...phoneEntriesToPayload(phones),
        ...(branchId ? { branch_id: branchId } : {}),
        ...(createDistributorProfile ? { create_distributor_profile: true } : {}),
      }

      if (withGuarantor && hasGuarantorData(guarantor)) {
        payload.guarantors = [guarantor]
      }

      const { data } = await api.post<Customer>('/customers', payload)

      if (pendingFiles.length > 0) {
        await uploadCustomerAttachments(data.id, pendingFiles)
      }

      let deviceError: string | null = null
      if (isLegacyCustomer) {
        const result = await registerCustomerLegacyDevices(data.id, legacyDevices, {
          afterCustomerCreate: true,
        })
        deviceError = result.error
      }

      return { customer: data, deviceError }
    },
    onSuccess: ({ customer, deviceError }) => {
      useProcedureDraftStore.getState().clearDraft(PROCEDURE_DRAFT_IDS.customerCreate, userId)
      if (deviceError) {
        setDeviceWarning(deviceError)
        navigate(`/customers/${customer.id}`, { state: { deviceWarning: deviceError } })
        return
      }
      navigate(`/customers/${customer.id}`)
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitAttempted(true)
    if (isLegacyCustomer && !legacyDevicesAreComplete(legacyDevices)) return
    createMutation.mutate()
  }

  return (
    <SalesPageShell
      title="إضافة عميل"
      subtitle="تسجيل بيانات العميل والضامن والمرفقات"
      actions={
        <Link
          to="/customers"
          className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container"
        >
          <Icon name="arrow_forward" size={18} />
          العودة للقائمة
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-md">
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-md">
          <h3 className="mb-sm text-sm font-bold text-on-surface">بيانات العميل</h3>
          <div className="grid grid-cols-12 gap-sm">
            <label className="col-span-12 block text-sm sm:col-span-4">
              <span className="mb-xs block text-on-surface-variant">السيد *</span>
              <TextInput
                mode="arabic"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className={inputClass}
              />
            </label>
            <label className="col-span-12 block text-sm sm:col-span-4">
              <span className="mb-xs block text-on-surface-variant">الرقم القومي</span>
              <TextInput
                mode="phone"
                value={form.national_id}
                onChange={(e) => setForm({ ...form, national_id: e.target.value })}
                dir="ltr"
                className={inputClass}
              />
            </label>
            <label className="col-span-12 block text-sm sm:col-span-4">
              <span className="mb-xs block text-on-surface-variant">العنوان</span>
              <TextInput
                mode="arabic"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={inputClass}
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
        <section className="rounded-lg border border-outline-variant bg-surface-container-lowest p-md">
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

        <CustomerLegacyDevicesFields
          enabled={isLegacyCustomer}
          onEnabledChange={setIsLegacyCustomer}
          devices={legacyDevices}
          onChange={setLegacyDevices}
          showErrors={submitAttempted && isLegacyCustomer}
        />

        <CustomerAttachmentsSection
          mode="create"
          pendingFiles={pendingFiles}
          onPendingChange={setPendingFiles}
        />

        {canCreateDistributor ? (
          <label className="flex cursor-pointer items-center gap-xs rounded-lg border border-outline-variant bg-surface-container-lowest p-sm text-sm text-on-surface">
            <input
              type="checkbox"
              checked={createDistributorProfile}
              onChange={(e) => setCreateDistributorProfile(e.target.checked)}
              className="size-4 shrink-0 accent-primary"
            />
            <span>تفعيل العميل كموزّع (إنشاء ملف موزع اختياريًا — لا يتم تلقائيًا)</span>
          </label>
        ) : null}

        {createMutation.isError && (
          <p className="text-sm text-error">{getErrorMessage(createMutation.error)}</p>
        )}
        {deviceWarning && <p className="text-sm text-error">{deviceWarning}</p>}

        <button
          type="submit"
          disabled={createMutation.isPending}
          className="w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-on-primary sm:w-auto sm:px-xl disabled:opacity-50"
        >
          {createMutation.isPending ? 'جاري الحفظ...' : 'حفظ العميل'}
        </button>
      </form>
    </SalesPageShell>
  )
}
