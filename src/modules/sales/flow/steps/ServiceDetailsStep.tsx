import { Application, Calendar, Exchange, Fingerprint, SettingTwo, Tool, Toolkit, PeoplePlus } from '@icon-park/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, getErrorMessage } from '../../../../api/client'
import type {
  CustomerContractDevice,
  Employee,
  PaginatedResponse,
  Service,
  ServiceCategory,
} from '../../../../api/types'
import { SearchableSelect } from '../../../../components/SearchableSelect'
import {
  CustomerContractDevicePicker,
  identityFromCustomerDevice,
  type RegisterCustomerDevicePayload,
} from '../../../../components/services/CustomerContractDevicePicker'
import {
  createServiceLine,
  ServiceLineCard,
  validateServiceLineCash,
  validateServiceLineInstallment,
} from '../../../../components/services/ServiceLineCard'
import {
  ServicePaymentSection,
  validateServicePayment,
} from '../../../../components/services/ServicePaymentSection'
import { PosSectionCard } from '../../../../components/pos/PosSectionCard'
import { posRequiredWrap, posSourceToggle } from '../../../../components/pos/posFormStyles'
import { catalogTermPrice } from '../../../../lib/gpsProductPricing'
import { isGpsUsernameComplete } from '../../../../lib/gpsUsername'
import { eligibleTechnicians } from '../../../../lib/posTechnicians'
import type { ApiPaginated } from '../../../../lib/sales'
import { normalizeScannedDigits, normalizeScannedInput } from '../../../../lib/scanner'
import {
  COMBINER_FEE_CHIPS,
  newFeeLineKey,
  type FeeLineInstance,
} from '../../../../lib/serviceCombiner'
import { useOrgSettingsStore } from '../../../../stores/orgSettingsStore'
import { feeLinesNeedTechnician, resolveFeeLineCategory } from '../posFlowHelpers'
import type { PosFlowDraft } from '../posFlowTypes'

const SERVICE_PICKER_ICONS = {
  build: Tool,
  tune: SettingTwo,
  event_repeat: Calendar,
  home_repair_service: Toolkit,
  handyman: Tool,
  swap_horiz: Exchange,
  person: PeoplePlus,
  memory: Application,
  password: Fingerprint,
  miscellaneous_services: Application,
}

function ServicePickerIcon({ name, filled = false }: { name: string; filled?: boolean }) {
  const PickerIcon = SERVICE_PICKER_ICONS[name as keyof typeof SERVICE_PICKER_ICONS] ?? Application
  return (
    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden="true">
      <PickerIcon theme={filled ? 'filled' : 'outline'} size={22} fill="currentColor" />
    </span>
  )
}

const SERVICE_CATEGORY_ICONS: Partial<Record<ServiceCategory, string>> = {
  maintenance: 'build',
  software: 'tune',
  subscription: 'event_repeat',
  installation: 'home_repair_service',
  uninstall: 'handyman',
  transfer: 'swap_horiz',
  site_transfer: 'swap_horiz',
  ownership_transfer: 'person',
  user_transfer: 'swap_horiz',
  programming: 'memory',
  reset_password: 'password',
  other: 'miscellaneous_services',
}

function isOwnershipTransferCatalogService(service: Pick<Service, 'category' | 'name' | 'name_ar'>): boolean {
  const name = `${service.name_ar ?? ''} ${service.name ?? ''}`
  return service.category === 'ownership_transfer' || name.includes('نقل ملك')
}

interface ServiceDetailsStepProps {
  draft: PosFlowDraft
  onPatch: (partial: Partial<PosFlowDraft>) => void
  showErrors?: boolean
  requireService?: boolean
}

export function ServiceDetailsStep({
  draft,
  onPatch,
  showErrors = false,
  requireService = true,
}: ServiceDetailsStepProps) {
  const queryClient = useQueryClient()
  const customer = draft.selectedCustomer
  const salesSettings = useOrgSettingsStore((s) => s.sales)
  const minDownPercent = salesSettings?.min_down_payment_percent ?? 10
  const maxInstallmentCount = salesSettings?.max_installment_months ?? 24
  const [registerOrigin, setRegisterOrigin] = useState<'legacy' | 'external'>('legacy')
  const [technicianSearch, setTechnicianSearch] = useState('')

  const servicesQuery = useQuery({
    queryKey: ['services', 'pos-flow'],
    queryFn: async () => {
      const { data } = await api.get<ApiPaginated<Service>>('/services', {
        params: { per_page: 100, 'filter[is_active]': '1' },
      })
      return data.data ?? []
    },
  })

  const devicesQuery = useQuery({
    queryKey: ['customers', customer?.id, 'devices'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CustomerContractDevice[] }>(
        `/customers/${customer!.id}/devices`,
      )
      return data.data ?? []
    },
    enabled: Boolean(customer?.id),
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'pos-flow-services'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 100, 'filter[status]': 'active', include: 'section,job' },
      })
      return eligibleTechnicians(data.data ?? [])
    },
  })

  const registerMutation = useMutation({
    mutationFn: async (payload: RegisterCustomerDevicePayload) => {
      const { data } = await api.post<{ data: CustomerContractDevice }>(
        `/customers/${customer!.id}/devices`,
        payload,
      )
      return data.data
    },
    onSuccess: (device) => {
      queryClient.invalidateQueries({ queryKey: ['customers', customer?.id, 'devices'] })
      selectDevice(device)
    },
  })

  const selectDevice = (device: CustomerContractDevice) => {
    const identity = identityFromCustomerDevice(device)
    onPatch({
      selectedCustomerDevice: device,
      serviceManualDevice: false,
      serviceSerial: identity.serialNumber,
      serviceSim: identity.simNumber,
      serviceUsername: identity.username,
      newServiceUsername: '',
      newSoftwareSerial: '',
      newProgrammingSim: '',
      feeLines: draft.feeLines.map((item) =>
        item.productUnitId ? item : { ...item, productUnitId: identity.productUnitId },
      ),
    })
  }

  const catalogServices = servicesQuery.data ?? []
  const pickerServices = catalogServices.filter(
    (service) => !isOwnershipTransferCatalogService(service),
  )

  const toggleCatalogService = (service: Service) => {
    const existing = draft.feeLines.find(
      (item) => (item.serviceId ?? item.line.service_id) === service.id,
    )
    if (existing) {
      onPatch({ feeLines: draft.feeLines.filter((item) => item.key !== existing.key) })
      return
    }
    const term =
      draft.collectionScope === 'contract' ? draft.contractPayment.paymentTerm : 'cash'
    const cashPrice = Number(service.cash_price ?? service.default_price)
    const installmentPrice = Number(service.installment_price ?? service.default_price)
    const line = createServiceLine(
      {
        service_id: service.id,
        description: service.name_ar || service.name,
        unit_price: catalogTermPrice(cashPrice, installmentPrice, term),
        cashPrice,
        installmentPrice,
      },
      { contractDate: draft.contractDate, minDownPercent, paymentTerm: term },
    )
    const matchingChip = COMBINER_FEE_CHIPS.find(
      (chip) => chip.code === service.code || chip.category === service.category,
    )
    const nextEntry: FeeLineInstance = {
      key: newFeeLineKey(),
      chipId: matchingChip?.id,
      serviceId: service.id,
      serviceCategory: service.category,
      line: {
        ...line,
        paymentTerm: term,
        unit_price: catalogTermPrice(cashPrice, installmentPrice, term),
      },
      productUnitId: draft.selectedCustomerDevice?.product_unit_id ?? undefined,
    }
    onPatch({ feeLines: [...draft.feeLines, nextEntry] })
  }

  const collectionScope = draft.collectionScope ?? 'contract'
  const servicesTotal = draft.feeLines.reduce(
    (sum, item) => sum + Number(item.line.unit_price),
    0,
  )
  const accessoriesTotal = draft.accessoryCart.reduce(
    (sum, line) => sum + line.unit_price * line.quantity,
    0,
  )
  const contractTotal = servicesTotal + accessoriesTotal
  const paymentErrors =
    collectionScope === 'contract'
      ? validateServicePayment(
          draft.contractPayment,
          contractTotal,
          minDownPercent,
          maxInstallmentCount,
        )
      : { valid: true, errors: [] }

  const listedDeviceSelected =
    Boolean(draft.selectedCustomerDevice?.product_unit_id) && !draft.serviceManualDevice
  const userTransferSelected = draft.feeLines.some(
    (item) => resolveFeeLineCategory(item, catalogServices) === 'user_transfer',
  )
  const userTransferValid =
    !userTransferSelected ||
    (listedDeviceSelected &&
      isGpsUsernameComplete(draft.newServiceUsername) &&
      draft.newServiceUsername.trim() !==
        identityFromCustomerDevice(draft.selectedCustomerDevice!).username)

  const softwareSelected = draft.feeLines.some(
    (item) => resolveFeeLineCategory(item, catalogServices) === 'software',
  )
  const softwareValid =
    !softwareSelected ||
    (listedDeviceSelected &&
      Boolean(draft.newSoftwareSerial.trim()) &&
      draft.newSoftwareSerial.trim() !==
        identityFromCustomerDevice(draft.selectedCustomerDevice!).serialNumber)

  const programmingSelected = draft.feeLines.some(
    (item) => resolveFeeLineCategory(item, catalogServices) === 'programming',
  )
  const programmingValid =
    !programmingSelected ||
    (listedDeviceSelected &&
      Boolean(draft.newProgrammingSim.trim()) &&
      draft.newProgrammingSim.trim() !==
        identityFromCustomerDevice(draft.selectedCustomerDevice!).simNumber)

  const needsFeeTechnician = feeLinesNeedTechnician(draft.feeLines, catalogServices)

  const technicians = (employeesQuery.data ?? []).filter((employee) => {
    const q = technicianSearch.trim().toLowerCase()
    if (!q) return true
    return employee.name.toLowerCase().includes(q)
  })

  const applyContractTerm = (term: 'cash' | 'installment') => {
    onPatch({
      contractPayment: { ...draft.contractPayment, paymentTerm: term },
      feeLines: draft.feeLines.map((item) => ({
        ...item,
        line: {
          ...item.line,
          paymentTerm: term,
          unit_price: catalogTermPrice(item.line.cashPrice, item.line.installmentPrice, term),
        },
      })),
    })
  }

  return (
    <div className="space-y-md">
      {customer ? (
        <div className="space-y-sm">
          {userTransferSelected ? (
            <p className="text-sm text-on-surface-variant">
              {draft.selectedCustomerDevice
                ? `اليوزر الحالي: ${draft.selectedCustomerDevice.username || '—'} — أدخل يوزرًا جديدًا مختلفًا.`
                : 'يجب اختيار جهاز مسجل للعميل لتنفيذ نقل اليوزر.'}
            </p>
          ) : null}
          {showErrors && !userTransferValid ? (
            <p role="alert" className="text-sm text-error">
              اختر جهاز العميل وأدخل يوزرًا جديدًا مختلفًا عن الحالي.
            </p>
          ) : null}

          <CustomerContractDevicePicker
            devices={devicesQuery.data ?? []}
            loading={devicesQuery.isLoading}
            selectedDevice={draft.selectedCustomerDevice}
            manual={draft.serviceManualDevice}
            serialNumber={draft.serviceSerial}
            simNumber={draft.serviceSim}
            username={draft.serviceUsername}
            onSelectDevice={selectDevice}
            onManual={() =>
              onPatch({
                selectedCustomerDevice: null,
                serviceManualDevice: true,
                newServiceUsername: '',
                newSoftwareSerial: '',
                newProgrammingSim: '',
              })
            }
            onClear={() =>
              onPatch({
                selectedCustomerDevice: null,
                serviceManualDevice: false,
                serviceSerial: '',
                serviceSim: '',
                serviceUsername: '',
                newServiceUsername: '',
                newSoftwareSerial: '',
                newProgrammingSim: '',
              })
            }
            onSerialChange={(value) => onPatch({ serviceSerial: value })}
            onSimChange={(value) => onPatch({ serviceSim: value })}
            onUsernameChange={(value) => onPatch({ serviceUsername: value })}
            showIdentityFields
            identityLocked={listedDeviceSelected}
            showErrors={showErrors && (requireService || draft.feeLines.length > 0)}
            registerOrigin={registerOrigin}
            onRegisterOriginChange={setRegisterOrigin}
            onRegister={(payload) => registerMutation.mutate(payload)}
            registering={registerMutation.isPending}
            registerError={
              registerMutation.isError ? getErrorMessage(registerMutation.error) : null
            }
          />

          {userTransferSelected ? (
            <label className="mt-sm block text-sm font-medium">
              اسم المستخدم الجديد
              <input
                value={draft.newServiceUsername}
                onChange={(event) =>
                  onPatch({ newServiceUsername: normalizeScannedInput(event.target.value) })
                }
                disabled={!listedDeviceSelected}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                maxLength={100}
                placeholder="أدخل اسم المستخدم الجديد بالكامل"
                className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-2 disabled:opacity-50"
              />
            </label>
          ) : null}

          {softwareSelected ? (
            <div className="mt-sm space-y-xs">
              <p className="text-sm text-on-surface-variant">
                السيريال الحالي: {draft.selectedCustomerDevice?.serial_number || '—'}
              </p>
              <label className="block text-sm font-medium">
                السيريال الجديد للسوفت وير
                <input
                  value={draft.newSoftwareSerial}
                  onChange={(event) =>
                    onPatch({ newSoftwareSerial: normalizeScannedDigits(event.target.value) })
                  }
                  disabled={!listedDeviceSelected}
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={100}
                  placeholder="امسح أو أدخل السيريال الجديد"
                  className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-2 disabled:opacity-50"
                />
              </label>
              <p className="text-xs text-on-surface-variant">
                يُحفظ السيريال الفعلي (Physical Serial) كما هو.
              </p>
              {showErrors && !softwareValid ? (
                <p role="alert" className="text-sm text-error">
                  اختر جهاز العميل وأدخل سيريالًا جديدًا مختلفًا عن الحالي.
                </p>
              ) : null}
            </div>
          ) : null}

          {programmingSelected ? (
            <div className="mt-sm space-y-xs">
              <p className="text-sm text-on-surface-variant">
                الشريحة الحالية: {draft.selectedCustomerDevice?.sim_number || '—'}
              </p>
              <label className="block text-sm font-medium">
                الشريحة الجديدة
                <input
                  value={draft.newProgrammingSim}
                  onChange={(event) =>
                    onPatch({ newProgrammingSim: normalizeScannedDigits(event.target.value) })
                  }
                  disabled={!listedDeviceSelected}
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={100}
                  placeholder="امسح أو أدخل رقم الشريحة الجديد"
                  className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-2 disabled:opacity-50"
                />
              </label>
              {showErrors && !programmingValid ? (
                <p role="alert" className="text-sm text-error">
                  اختر جهاز العميل وأدخل رقم شريحة جديدًا مختلفًا عن الحالي.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div>
        <p className="mb-sm text-sm font-bold text-on-surface">
          اختر الخدمة{' '}
          <span className="text-xs font-normal text-on-surface-variant">
            (كل خدمة نشطة تظهر هنا تلقائيًا)
          </span>
        </p>
        <div className="grid grid-cols-2 gap-sm sm:grid-cols-3 lg:grid-cols-4">
          {pickerServices.map((service) => {
            const active = draft.feeLines.some(
              (item) => (item.serviceId ?? item.line.service_id) === service.id,
            )
            const cashPrice = Number(service.cash_price ?? service.default_price)
            const installmentPrice = Number(service.installment_price ?? service.default_price)
            return (
              <button
                key={service.id}
                type="button"
                onClick={() => toggleCatalogService(service)}
                className={`flex min-h-20 flex-col items-center justify-center gap-xs rounded-xl border px-sm py-sm text-center text-sm font-bold transition-colors ${
                  active
                    ? 'border-primary bg-primary text-on-primary shadow-sm'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary/40 hover:bg-surface-container'
                }`}
              >
                <ServicePickerIcon
                  name={SERVICE_CATEGORY_ICONS[service.category] ?? 'miscellaneous_services'}
                  filled={active}
                />
                <span>{service.name_ar || service.name}</span>
                <span className="text-[11px] font-normal opacity-80">
                  كاش {cashPrice.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  {installmentPrice !== cashPrice
                    ? ` — قسط ${installmentPrice.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`
                    : ''}
                </span>
              </button>
            )
          })}
        </div>
        {servicesQuery.isLoading ? (
          <p className="mt-sm text-sm text-on-surface-variant">جاري تحميل الخدمات...</p>
        ) : null}
        {servicesQuery.isSuccess && pickerServices.length === 0 ? (
          <p className="mt-sm text-sm text-on-surface-variant">
            لا توجد خدمات نشطة. أضف خدمة من صفحة الخدمات أولًا.
          </p>
        ) : null}
        {showErrors && requireService && draft.feeLines.length === 0 ? (
          <p className="mt-sm text-sm text-error">اختر خدمة واحدة على الأقل</p>
        ) : null}
      </div>

      {draft.feeLines.map((item, index) => (
        <ServiceLineCard
          key={item.key}
          line={item.line}
          index={index}
          heading={item.line.description || undefined}
          contractDate={draft.contractDate}
          minDownPercent={minDownPercent}
          maxInstallmentCount={maxInstallmentCount}
          onChange={(line) =>
            onPatch({
              feeLines: draft.feeLines.map((entry) =>
                entry.key === item.key ? { ...entry, line } : entry,
              ),
            })
          }
          onRemove={() =>
            onPatch({ feeLines: draft.feeLines.filter((entry) => entry.key !== item.key) })
          }
          showErrors={showErrors}
          showPayment={collectionScope === 'service'}
          devices={devicesQuery.data}
          productUnitId={item.productUnitId}
          onSelectDevice={(device) =>
            onPatch({
              feeLines: draft.feeLines.map((entry) =>
                entry.key === item.key
                  ? { ...entry, productUnitId: device?.product_unit_id ?? undefined }
                  : entry,
              ),
            })
          }
        />
      ))}

      {draft.feeLines.length > 0 ? (
        <>
          {needsFeeTechnician ? (
            <div
              className={`rounded-xl border bg-surface-container-lowest p-md shadow-sm ${
                showErrors && !draft.feeTechnician ? 'border-error/40' : 'border-outline-variant'
              }`}
            >
              <div className={posRequiredWrap(showErrors && !draft.feeTechnician)}>
                <SearchableSelect
                  label="الفني"
                  options={technicians}
                  value={draft.feeTechnician}
                  onChange={(feeTechnician) => onPatch({ feeTechnician })}
                  onSearchChange={setTechnicianSearch}
                  getOptionValue={(employee) => employee.id}
                  getOptionLabel={(employee) =>
                    `${employee.name}${employee.job_title ? ` — ${employee.job_title}` : ''}`
                  }
                  placeholder="ابحث باسم الفني..."
                  loading={employeesQuery.isLoading}
                  emptyMessage="لا يوجد فني مطابق"
                  hasError={showErrors && !draft.feeTechnician}
                />
                {showErrors && !draft.feeTechnician ? (
                  <p className="mt-xs text-xs text-error">الفني مطلوب لخدمات الفك والتركيب</p>
                ) : (
                  <p className="mt-xs text-xs text-on-surface-variant">
                    يُسند نفس الفني لخدمات الفك والتركيب فقط
                  </p>
                )}
              </div>
            </div>
          ) : null}

          <PosSectionCard number={2} title="التحصيل" subtitle="كيف يُحسب الدفع لهذا العقد">
            <div className="flex h-11 gap-xs">
              {(
                [
                  { id: 'contract', label: 'تحصيل على الإجمالي' },
                  { id: 'service', label: 'تحصيل على مستوى الخدمة' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    onPatch({ collectionScope: option.id })
                    if (option.id === 'contract') {
                      applyContractTerm(draft.contractPayment.paymentTerm)
                    }
                  }}
                  className={posSourceToggle(collectionScope === option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </PosSectionCard>

          {collectionScope === 'contract' ? (
            <ServicePaymentSection
              total={contractTotal}
              payment={draft.contractPayment}
              onChange={(partial) => {
                if (partial.paymentTerm) {
                  onPatch({
                    contractPayment: { ...draft.contractPayment, ...partial },
                    feeLines: draft.feeLines.map((item) => ({
                      ...item,
                      line: {
                        ...item.line,
                        paymentTerm: partial.paymentTerm!,
                        unit_price: catalogTermPrice(
                          item.line.cashPrice,
                          item.line.installmentPrice,
                          partial.paymentTerm!,
                        ),
                      },
                    })),
                  })
                } else {
                  onPatch({ contractPayment: { ...draft.contractPayment, ...partial } })
                }
              }}
              minDownPercent={minDownPercent}
              maxInstallmentCount={maxInstallmentCount}
            />
          ) : null}

          {showErrors && collectionScope === 'contract' && !paymentErrors.valid
            ? paymentErrors.errors.map((error) => (
                <p key={error} className="text-sm text-error">
                  {error}
                </p>
              ))
            : null}
          {showErrors &&
          collectionScope === 'service' &&
          draft.feeLines.some(
            (item) =>
              !validateServiceLineCash(item.line, maxInstallmentCount).valid ||
              !validateServiceLineInstallment(item.line, minDownPercent, maxInstallmentCount).valid,
          ) ? (
            <p className="text-sm text-error">راجع بيانات الدفع لكل خدمة</p>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
