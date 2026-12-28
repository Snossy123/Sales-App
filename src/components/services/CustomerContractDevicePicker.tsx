import { useMemo, useState } from 'react'
import type { CustomerContractDevice, DeviceOrigin } from '../../api/types'
import { describeDeviceSerials } from '../../lib/deviceSerials'
import { normalizeScannedInput } from '../../lib/scanner'
import { normalizeDigits } from '../../lib/normalizeDigits'
import { isGpsUsernameComplete } from '../../lib/gpsUsername'
import type { DeviceLineDraft } from '../pos/DeviceLineCard'
import { GpsUsernameInput } from '../pos/GpsUsernameInput'
import { SearchableSelect } from '../SearchableSelect'
import {
  posLabelClass,
  posRequiredWrap,
  posScanClass,
} from '../pos/posFormStyles'

export const MANUAL_CONTRACT_DEVICE_ID = 'manual'
export const REGISTER_CONTRACT_DEVICE_ID = 'register'

export const DEVICE_ORIGIN_LABELS: Record<DeviceOrigin, string> = {
  company_stock: 'مصدر الجهاز: مخزن الشركة',
  legacy: 'مصدر الجهاز: قديم من الشركة',
  external: 'مصدر الجهاز: خارج الشركة',
}

export type ContractDeviceOption =
  | CustomerContractDevice
  | { id: typeof MANUAL_CONTRACT_DEVICE_ID | typeof REGISTER_CONTRACT_DEVICE_ID }

export function contractDeviceLabel(device: CustomerContractDevice): string {
  const serial = device.serial_number?.trim() || 'بدون سريال'
  const physicalSerial = device.physical_serial?.trim()
    ? `Physical: ${device.physical_serial.trim()}`
    : null
  const sim = device.sim_number?.trim()
  const invoice = device.invoice_number?.trim()
  const model = device.product_model?.name_ar || device.product_model?.name
  const origin = device.origin ? DEVICE_ORIGIN_LABELS[device.origin] : null
  return [serial, physicalSerial, sim, origin, model, invoice].filter(Boolean).join(' — ')
}

export function applyContractDeviceIdentity(
  line: DeviceLineDraft,
  identity: {
    productUnitId?: number
    serialNumber: string
    physicalSerial?: string
    simNumber: string
    username?: string
    vehicleType?: DeviceLineDraft['vehicleType']
    vehiclePlateLetters?: string
    vehiclePlateNumbers?: string
    chassisNumber?: string
    engineNumber?: string
  },
): DeviceLineDraft {
  return {
    ...line,
    productUnitId: identity.productUnitId,
    serialNumber: identity.serialNumber,
    physicalSerial: identity.physicalSerial?.trim() || line.physicalSerial || undefined,
    simNumber: identity.simNumber,
    username: identity.username?.trim() || line.username || identity.serialNumber,
    vehicleType: identity.vehicleType || line.vehicleType || 'other',
    vehiclePlateLetters: identity.vehiclePlateLetters ?? line.vehiclePlateLetters,
    vehiclePlateNumbers: identity.vehiclePlateNumbers ?? line.vehiclePlateNumbers,
    chassisNumber: identity.chassisNumber ?? line.chassisNumber,
    engineNumber: identity.engineNumber ?? line.engineNumber,
  }
}

export function buildRegisterCustomerDevicePayload(input: {
  origin: 'legacy' | 'external'
  serialNumber: string
  physicalSerial: string
  simNumber: string
  username: string
}): RegisterCustomerDevicePayload {
  return {
    origin: input.origin,
    serial_number: input.serialNumber.trim(),
    physical_serial: input.physicalSerial.trim(),
    sim_number: input.simNumber.trim() || undefined,
    username: input.username.trim() || undefined,
  }
}

export function identityFromCustomerDevice(device: CustomerContractDevice): {
  productUnitId?: number
  serialNumber: string
  physicalSerial: string
  simNumber: string
  username: string
  vehicleType: DeviceLineDraft['vehicleType']
  vehiclePlateLetters: string
  vehiclePlateNumbers: string
  chassisNumber: string
  engineNumber: string
} {
  const serial = device.serial_number?.trim() ?? ''
  return {
    productUnitId: device.product_unit_id ?? undefined,
    serialNumber: serial,
    physicalSerial: device.physical_serial?.trim() ?? '',
    simNumber: device.sim_number?.trim() ?? '',
    username: device.username?.trim() || serial,
    vehicleType: (device.vehicle_type as DeviceLineDraft['vehicleType']) || 'other',
    vehiclePlateLetters: device.vehicle_plate_letters ?? '',
    vehiclePlateNumbers: device.vehicle_plate_numbers ?? '',
    chassisNumber: device.chassis_number ?? '',
    engineNumber: device.engine_number ?? '',
  }
}

export interface RegisterCustomerDevicePayload {
  origin: 'legacy' | 'external'
  serial_number: string
  physical_serial?: string
  sim_number?: string
  username?: string
}

interface CustomerContractDevicePickerProps {
  devices: CustomerContractDevice[]
  loading?: boolean
  selectedDevice: CustomerContractDevice | null
  manual: boolean
  serialNumber: string
  physicalSerial?: string
  simNumber: string
  username: string
  onSelectDevice: (device: CustomerContractDevice) => void
  onManual: () => void
  onClear?: () => void
  onSerialChange: (value: string) => void
  onPhysicalSerialChange?: (value: string) => void
  onSimChange: (value: string) => void
  onUsernameChange: (value: string) => void
  showIdentityFields: boolean
  identityLocked: boolean
  allowSerialEdit?: boolean
  allowUsernameEdit?: boolean
  showErrors?: boolean
  registerOrigin?: 'legacy' | 'external'
  onRegisterOriginChange?: (origin: 'legacy' | 'external') => void
  onRegister?: (payload: RegisterCustomerDevicePayload) => void
  registering?: boolean
  registerError?: string | null
}

const REGISTER_OPTION: ContractDeviceOption = { id: REGISTER_CONTRACT_DEVICE_ID }

export function CustomerContractDevicePicker({
  devices,
  loading = false,
  selectedDevice,
  manual,
  serialNumber,
  physicalSerial = '',
  simNumber,
  username,
  onSelectDevice,
  onManual,
  onClear,
  onSerialChange,
  onPhysicalSerialChange,
  onSimChange,
  onUsernameChange,
  showIdentityFields,
  identityLocked,
  allowSerialEdit = false,
  allowUsernameEdit = false,
  showErrors = false,
  registerOrigin = 'legacy',
  onRegisterOriginChange,
  onRegister,
  registering = false,
  registerError,
}: CustomerContractDevicePickerProps) {
  const [search, setSearch] = useState('')
  const options = useMemo<ContractDeviceOption[]>(() => {
    const q = search.trim().toLowerCase()
    const listed = q
      ? devices.filter((device) => contractDeviceLabel(device).toLowerCase().includes(q))
      : devices
    return [...listed, REGISTER_OPTION]
  }, [devices, search])
  const selected = manual ? REGISTER_OPTION : selectedDevice
  const showPhysicalSerialField = Boolean(manual && onRegister && onPhysicalSerialChange)
  const serialError = showErrors && !serialNumber.trim()
  const physicalSerialError = showErrors && showPhysicalSerialField && !physicalSerial.trim()
  const simTrimmed = simNumber.trim()
  const simHasNonDigits = simTrimmed !== '' && /\D/.test(simTrimmed)
  const simError = showErrors && (!simTrimmed || simHasNonDigits)
  const usernameError = showErrors && !isGpsUsernameComplete(username)

  return (
    <div className="space-y-md">
      <SearchableSelect
        label="جهاز العميل"
        options={options}
        value={selected}
        onChange={(option) => {
          if (!option) {
            onClear?.()
            return
          }
          if (option.id === REGISTER_CONTRACT_DEVICE_ID || option.id === MANUAL_CONTRACT_DEVICE_ID) {
            onManual()
            return
          }
          onSelectDevice(option)
        }}
        onSearchChange={setSearch}
        getOptionValue={(option) => option.id}
        getOptionLabel={(option) =>
          option.id === REGISTER_CONTRACT_DEVICE_ID || option.id === MANUAL_CONTRACT_DEVICE_ID
            ? 'تسجيل جهاز غير موجود في السيستم'
            : contractDeviceLabel(option)
        }
        placeholder={devices.length ? 'اختر جهازًا أو سجّل جهازًا جديدًا' : 'لا توجد أجهزة — سجّل الجهاز'}
        loading={loading}
        emptyMessage={search.trim() ? 'لا يوجد جهاز مطابق' : 'لا توجد أجهزة'}
        hasError={showErrors && !manual && !selectedDevice}
      />

      {selectedDevice && !manual && (
        <div className="flex flex-wrap gap-x-md gap-y-xs text-xs text-on-surface-variant">
          <span>المصدر: {DEVICE_ORIGIN_LABELS[selectedDevice.origin ?? 'company_stock']}</span>
          <span dir="auto">{describeDeviceSerials(selectedDevice).label}</span>
          {selectedDevice.renewal_type === 'permanent' ? (
            <span className="font-semibold text-emerald-700">الاشتراك الحالي: مدى الحياة</span>
          ) : selectedDevice.subscription_renewal_date ? (
            <span className="font-semibold text-primary">
              تاريخ الانتهاء الحالي: <span dir="ltr">{selectedDevice.subscription_renewal_date.slice(0, 10)}</span>
            </span>
          ) : null}
        </div>
      )}

      {devices.length === 0 && !loading && !manual && (
        <p className="text-xs text-on-surface-variant">
          لا توجد أجهزة مسجلة لهذا العميل — سجّل الجهاز قبل عمل الخدمة
        </p>
      )}

      {manual && onRegisterOriginChange && (
        <div className="space-y-sm rounded-lg border border-outline-variant bg-surface-container-lowest p-sm">
          <p className="text-sm font-medium">مصدر الجهاز</p>
          <div className="flex flex-wrap gap-sm">
            <label className="flex items-center gap-xs text-sm">
              <input
                type="radio"
                name="device-origin"
                checked={registerOrigin === 'legacy'}
                onChange={() => onRegisterOriginChange?.('legacy')}
              />
              جهاز قديم من الشركة
            </label>
          </div>
        </div>
      )}

      {showIdentityFields && (
        <div className="grid grid-cols-1 gap-sm sm:grid-cols-2 lg:grid-cols-3">
          <div className={posRequiredWrap(serialError)}>
            <label className={posLabelClass}>
              {allowSerialEdit && selectedDevice ? 'السيريال الجديد' : 'السيريال'}
            </label>
            <input
              value={serialNumber}
              onChange={(e) => onSerialChange(normalizeDigits(normalizeScannedInput(e.target.value)))}
              placeholder="امسح أو أدخل السريال"
              className={`${posScanClass}${serialError ? ' border-error' : ''}`}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              disabled={identityLocked && !allowSerialEdit}
            />
            {serialError && <p className="mt-xs text-xs text-error">السريال مطلوب</p>}
          </div>
          {showPhysicalSerialField && (
            <div className={posRequiredWrap(physicalSerialError)}>
              <label className={posLabelClass}>السريال الفعلي</label>
              <input
                value={physicalSerial}
                onChange={(e) => onPhysicalSerialChange?.(normalizeDigits(normalizeScannedInput(e.target.value)))}
                placeholder="امسح أو أدخل السريال الفعلي"
                className={`${posScanClass}${physicalSerialError ? ' border-error' : ''}`}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
              />
              {physicalSerialError && <p className="mt-xs text-xs text-error">السريال الفعلي مطلوب</p>}
            </div>
          )}
          <div className={posRequiredWrap(simError)}>
            <label className={posLabelClass}>رقم الشريحة / الكارت</label>
            <input
              value={simNumber}
              onChange={(e) => onSimChange(normalizeDigits(normalizeScannedInput(e.target.value)))}
              placeholder="امسح أو أدخل رقم الشريحة"
              className={`${posScanClass}${simError || simHasNonDigits ? ' border-error' : ''}`}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              inputMode="numeric"
              disabled={identityLocked}
            />
            {simHasNonDigits ? (
              <p className="mt-xs text-xs text-error">
                رقم الشريحة يجب أن يحتوي على أرقام فقط (تم الاحتفاظ بما أدخلته للمراجعة).
              </p>
            ) : simError ? (
              <p className="mt-xs text-xs text-error">رقم الشريحة مطلوب</p>
            ) : null}
          </div>
          <div className={posRequiredWrap(usernameError)}>
            <label className={posLabelClass}>{allowUsernameEdit ? 'اسم المستخدم الجديد' : 'اسم المستخدم'}</label>
            <GpsUsernameInput
              value={username}
              onChange={onUsernameChange}
              hasError={usernameError}
              disabled={identityLocked && !allowUsernameEdit}
            />
            {usernameError && <p className="mt-xs text-xs text-error">اسم المستخدم مطلوب</p>}
          </div>
        </div>
      )}

      {manual && onRegister && (
        <div className="space-y-xs">
          <button
            type="button"
            disabled={
              registering ||
              !serialNumber.trim() ||
              (showPhysicalSerialField && !physicalSerial.trim()) ||
              !simNumber.trim() ||
              !isGpsUsernameComplete(username)
            }
            onClick={() =>
              onRegister(
                buildRegisterCustomerDevicePayload({
                  origin: registerOrigin,
                  serialNumber,
                  physicalSerial: showPhysicalSerialField ? physicalSerial : serialNumber,
                  simNumber,
                  username,
                }),
              )
            }
            className="rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary disabled:opacity-50"
          >
            {registering ? 'جاري التسجيل…' : 'تسجيل الجهاز وربطه بالعميل'}
          </button>
          {registerError && <p className="text-sm text-error">{registerError}</p>}
        </div>
      )}
    </div>
  )
}
