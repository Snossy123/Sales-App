import { AppDatePicker } from '../AppDatePicker'
import { useState } from 'react'
import type { ContractKind, Employee, GpsProduct } from '../../api/types'
import type { DiscountMode } from '../../lib/discount'
import { isGpsUsernameComplete } from '../../lib/gpsUsername'
import { normalizeDigits } from '../../lib/normalizeDigits'
import {
  computeInstallmentCount,
  computeMinDownPayment,
  installmentCountExceedsMaxMessage,
  suggestInstallmentAmount,
} from '../../lib/sales'
import { renewalTypeLabels } from '../../lib/contractFields'
import {
  cashRemainder,
  linePaidNow,
  isCustomCashSchedule,
  validateCashScheduleItems,
  type CashSchedule,
  type CashScheduleItem,
} from '../../lib/cashSchedule'
import { nextInstallmentInterval } from '../../lib/installmentSchedule'
import { validateNewSerial } from '../../lib/serialValidation'
import { Icon } from '../Icon'
import {
  DEVICE_INTERVAL_TYPES,
  DEVICE_PAYMENT_TERMS,
  fieldErrorClass,
  useDeviceLineEditor,
} from './useDeviceLineEditor'
import { CashInstallmentScheduleEditor } from './CashInstallmentScheduleEditor'
import { CashScheduleSelector } from './CashScheduleSelector'
import { GpsUsernameInput } from './GpsUsernameInput'
import { OptionalDiscountFields } from './OptionalDiscountFields'
import { SearchableSelect } from '../SearchableSelect'
import { PosMoneyInput } from './PosMoneyInput'
import {
  posInputClass,
  posLabelClass,
  posModeToggleGroupClass,
  posRequiredWrap,
  posScanClass,
  posSelectClass,
  posSectionTitleClass,
  posStaticFieldClass,
} from './posFormStyles'

export type VehicleType = 'car' | 'tuk_tuk' | 'motorcycle' | 'other'
export type RenewalType = 'annual' | 'permanent'
export type LinePaymentTerm = 'cash' | 'installment'
export type IntervalType = 'monthly' | 'weekly'

export interface DeviceLineDraft {
  key: string
  productUnitId?: number
  imei?: string
  serialNumber: string
  physicalSerial?: string
  simNumber: string
  username: string
  unitPrice: number
  discountAmount: number
  discountPercent: number
  discountMode: DiscountMode
  paymentTerm: LinePaymentTerm
  cashSchedule: CashSchedule
  cashScheduleItems: CashScheduleItem[]
  installmentAmount: number
  downPayment: number
  intervalType: IntervalType
  firstDueDate: string
  technician: Employee | null
  vehicleType: VehicleType | ''
  vehiclePlateLetters: string
  vehiclePlateNumbers: string
  chassisNumber: string
  engineNumber: string
  renewalType: RenewalType
  subscriptionRenewalDate?: string
}

export interface DeviceLineFieldErrors {
  serialNumber?: string
  simNumber?: string
  username?: string
  technician?: string
  vehicleType?: string
  vehiclePlateLetters?: string
  vehiclePlateNumbers?: string
  chassisNumber?: string
  engineNumber?: string
}

const colBox =
  'rounded-lg border border-outline-variant/70 bg-surface-container-lowest p-sm sm:p-md'

export function lineNetTotal(line: DeviceLineDraft): number {
  return Math.max(0, line.unitPrice - line.discountAmount)
}

export function lineInstallmentCount(
  line: DeviceLineDraft,
  _maxInstallmentCount?: number,
): number {
  const net = lineNetTotal(line)
  return computeInstallmentCount(
    net,
    line.installmentAmount,
    line.downPayment,
  )
}

export function validateCashLine(
  line: DeviceLineDraft,
  maxInstallmentCount = 24,
): { valid: boolean; errors: string[] } {
  if (line.paymentTerm !== 'cash') return { valid: true, errors: [] }

  const errors: string[] = []
  const net = lineNetTotal(line)
  if (line.downPayment < 0) {
    errors.push('المقدم لا يمكن أن يكون سالبًا')
  }
  if (line.downPayment > net + 0.009) {
    errors.push('المقدم يجب أن يكون أقل من أو يساوي صافي الجهاز')
  }
  if (isCustomCashSchedule(line.cashSchedule)) {
    errors.push(
      ...validateCashScheduleItems(
        line.cashScheduleItems,
        cashRemainder(net, line.downPayment),
        maxInstallmentCount,
      ),
    )
  }

  return { valid: errors.length === 0, errors }
}

export function validateInstallmentLine(
  line: DeviceLineDraft,
  minDownPercent: number,
  maxInstallmentCount: number,
): { valid: boolean; errors: string[] } {
  if (line.paymentTerm !== 'installment') return { valid: true, errors: [] }

  const errors: string[] = []
  const net = lineNetTotal(line)
  const minDown = computeMinDownPayment(net, minDownPercent)
  const count = lineInstallmentCount(line, maxInstallmentCount)

  if (line.downPayment < 0) {
    errors.push('المقدم لا يمكن أن يكون سالبًا')
  }
  if (line.installmentAmount <= 0) {
    errors.push('قيمة القسط يجب أن تكون أكبر من صفر')
  }
  if (line.downPayment > net + 0.009) {
    errors.push('المقدم يجب أن يكون أقل من أو يساوي صافي الجهاز')
  } else if (line.downPayment >= net - 0.009) {
    errors.push('المقدم يجب أن يكون أقل من صافي الجهاز')
  }
  if (line.downPayment < minDown - 0.009) {
    errors.push(`المقدم أقل من الحد الأدنى (${minDownPercent}%)`)
  }
  if (count < 1 && line.installmentAmount > 0 && line.downPayment < net) {
    errors.push('لا يمكن حساب عدد أقساط صالح')
  }
  const exceedsMax = installmentCountExceedsMaxMessage(count, maxInstallmentCount)
  if (exceedsMax) {
    errors.push(exceedsMax)
  }

  return { valid: errors.length === 0, errors }
}

const SIM_PATTERN = /^01[0125][0-9]{8}$/

export function validateDeviceLine(
  line: DeviceLineDraft,
  minDownPercent: number,
  maxInstallmentCount: number,
  options?: { requireTechnician?: boolean; skipPayment?: boolean; requireVehicle?: boolean },
): { valid: boolean; fieldErrors: DeviceLineFieldErrors; errors: string[] } {
  const fieldErrors: DeviceLineFieldErrors = {}
  const requireTechnician = options?.requireTechnician !== false
  const requireVehicle = options?.requireVehicle === true
  const serial = line.serialNumber.trim()
  const sim = line.simNumber.trim()

  const serialError = validateNewSerial(serial, { required: true })
  if (serialError) {
    fieldErrors.serialNumber = serialError
  }
  if (!sim) {
    fieldErrors.simNumber = 'رقم الشريحة مطلوب'
  } else if (!SIM_PATTERN.test(sim)) {
    fieldErrors.simNumber = 'رقم الشريحة يجب أن يكون 11 رقمًا ويبدأ بـ 01'
  }
  if (!isGpsUsernameComplete(line.username)) {
    fieldErrors.username = 'اسم المستخدم مطلوب'
  }
  if (requireTechnician && !line.technician) {
    fieldErrors.technician = 'الفني مطلوب'
  }
  if (requireVehicle) {
    if (!line.vehicleType) {
      fieldErrors.vehicleType = 'نوع المركبة مطلوب'
    } else if (line.vehicleType === 'car' || line.vehicleType === 'motorcycle') {
      if (!line.vehiclePlateLetters.trim()) {
        fieldErrors.vehiclePlateLetters = 'حروف اللوحة مطلوبة'
      }
      if (!line.vehiclePlateNumbers.trim()) {
        fieldErrors.vehiclePlateNumbers = 'أرقام اللوحة مطلوبة'
      }
    } else if (line.vehicleType === 'tuk_tuk') {
      if (!line.chassisNumber.trim()) {
        fieldErrors.chassisNumber = 'رقم الشاسيه مطلوب'
      }
      if (!line.engineNumber.trim()) {
        fieldErrors.engineNumber = 'رقم الموتور مطلوب'
      }
    }
  }

  const cashValidation = validateCashLine(line, maxInstallmentCount)
  const installmentValidation = validateInstallmentLine(line, minDownPercent, maxInstallmentCount)
  const paymentErrors = options?.skipPayment
    ? []
    : [...cashValidation.errors, ...installmentValidation.errors]
  const fieldErrorMessages = Object.values(fieldErrors)
  const errors = [...fieldErrorMessages, ...paymentErrors]

  return {
    valid: errors.length === 0,
    fieldErrors,
    errors,
  }
}

interface DeviceLineCardProps {
  index: number
  line: DeviceLineDraft
  contractDate: string
  contractKind: ContractKind
  product?: GpsProduct
  cashPrice: number
  installmentPrice: number
  onChange: (line: DeviceLineDraft) => void
  minDownPercent: number
  maxInstallmentCount: number
  employees: Employee[]
  employeesLoading: boolean
  showErrors?: boolean
  showPayment?: boolean
  hidePaymentSection?: boolean
  /** Shown when lifetime upgrade is billed in ownership transfer fees (section 3). */
  ownershipLifetimeUpgradeInFees?: number
  lockedFromSource?: boolean
  annualRenewalOnly?: boolean
  embedded?: boolean
}

export function DeviceLineCard({
  index,
  line,
  contractDate,
  contractKind,
  product,
  cashPrice,
  installmentPrice,
  onChange,
  minDownPercent,
  maxInstallmentCount,
  employees,
  employeesLoading,
  showErrors = false,
  showPayment = true,
  hidePaymentSection = false,
  ownershipLifetimeUpgradeInFees = 0,
  lockedFromSource = false,
  annualRenewalOnly = false,
  embedded = false,
}: DeviceLineCardProps) {
  const [expanded, setExpanded] = useState(true)
  const {
    patch,
    patchScanned,
    focusNextAfterScan,
    serialInputRef,
    simInputRef,
    usernameInputRef,
    setTechnicianSearch,
    filteredEmployees,
    net,
    renewalDate,
    computedCount,
    fieldErrors,
    installmentValidation,
    cashValidation,
    cashRemainderAmount,
    totalAfterDown,
    lastDueDate,
    hasDeviceErrors,
    hasPaymentErrors,
    switchToInstallment,
    switchToCash,
    handleRenewalTypeChange,
    handleDiscountChange,
    applyCashSchedule,
    setIntervalType,
    setDownPayment,
    setInstallmentAmount,
    isCustomSchedule,
  } = useDeviceLineEditor({
    index,
    line,
    contractDate,
    contractKind,
    product,
    cashPrice,
    installmentPrice,
    onChange,
    minDownPercent,
    maxInstallmentCount,
    employees,
    showErrors,
    hidePaymentSection,
    lockedFromSource,
    autoFocusSerial: embedded || expanded,
  })

  const fieldGap = embedded ? 'gap-md' : 'gap-sm'
  const paymentBox = embedded
    ? `rounded-xl bg-surface-container-low p-md ${hasPaymentErrors ? 'bg-error/[0.06]' : ''}`
    : `${colBox} ${hasPaymentErrors ? 'border-error/25 bg-error/[0.06]' : ''}`
  const totalsBox = embedded
    ? 'grid grid-cols-1 gap-md rounded-xl bg-tertiary/10 px-md py-sm text-sm sm:grid-cols-3'
    : 'grid grid-cols-1 gap-sm rounded-lg border border-tertiary/25 bg-tertiary/10 px-sm py-sm text-sm sm:grid-cols-3'

  const fields = (
    <>
          {!lockedFromSource && (
            <>
              <div className={`grid grid-cols-1 ${fieldGap} sm:grid-cols-2 lg:grid-cols-3`}>
                <div data-tour={index === 0 ? 'pos-device-serial' : undefined} className={posRequiredWrap(Boolean(fieldErrors.serialNumber))}>
                  <label className={posLabelClass}>السريال</label>
                  <input
                    ref={serialInputRef}
                    value={line.serialNumber}
                    onChange={(e) => patchScanned('serialNumber', e.target.value)}
                    onKeyDown={(e) => focusNextAfterScan(e, simInputRef)}
                    placeholder="امسح أو أدخل السريال"
                    className={fieldErrorClass(Boolean(fieldErrors.serialNumber), posScanClass)}
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                    data-tour={index === 0 ? 'pos-serial-scan' : undefined}
                  />
                  {fieldErrors.serialNumber && (
                    <p className="mt-xs text-xs text-error">{fieldErrors.serialNumber}</p>
                  )}
                </div>
                <div className={posRequiredWrap(Boolean(fieldErrors.simNumber))}>
                  <label className={posLabelClass}>رقم الشريحة / الكارت</label>
                  <input
                    ref={simInputRef}
                    value={line.simNumber}
                    onChange={(e) => patchScanned('simNumber', e.target.value)}
                    onKeyDown={(e) => focusNextAfterScan(e, usernameInputRef)}
                    placeholder="امسح أو أدخل رقم الشريحة"
                    className={fieldErrorClass(Boolean(fieldErrors.simNumber), posScanClass)}
                    dir="ltr"
                    autoComplete="off"
                    spellCheck={false}
                    inputMode="numeric"
                  />
                  {fieldErrors.simNumber && (
                    <p className="mt-xs text-xs text-error">{fieldErrors.simNumber}</p>
                  )}
                </div>
                <div className={posRequiredWrap(Boolean(fieldErrors.username))}>
                  <label className={posLabelClass}>اسم المستخدم</label>
                  <GpsUsernameInput
                    inputRef={usernameInputRef}
                    value={line.username}
                    onChange={(next) => patch({ username: next })}
                    hasError={Boolean(fieldErrors.username)}
                  />
                  {fieldErrors.username && (
                    <p className="mt-xs text-xs text-error">{fieldErrors.username}</p>
                  )}
                </div>
              </div>

              <div
                className={`grid grid-cols-1 ${fieldGap} sm:grid-cols-2 ${
                  line.vehicleType === 'car' ||
                  line.vehicleType === 'motorcycle' ||
                  line.vehicleType === 'tuk_tuk'
                    ? 'lg:grid-cols-3'
                    : ''
                }`}
              >
                <div className={posRequiredWrap(Boolean(fieldErrors.vehicleType))}>
                  <label className={posLabelClass}>نوع المركبة</label>
                  <select
                    value={line.vehicleType}
                    onChange={(e) => patch({ vehicleType: e.target.value as VehicleType | '' })}
                    className={fieldErrorClass(Boolean(fieldErrors.vehicleType), posSelectClass)}
                  >
                    <option value="">— اختر —</option>
                    <option value="car">سيارة</option>
                    <option value="tuk_tuk">توك توك</option>
                    <option value="motorcycle">دراجة نارية</option>
                    <option value="other">أخرى</option>
                  </select>
                  {fieldErrors.vehicleType && (
                    <p className="mt-xs text-xs text-error">{fieldErrors.vehicleType}</p>
                  )}
                </div>

                {(line.vehicleType === 'car' || line.vehicleType === 'motorcycle') && (
                  <>
                    <div className={posRequiredWrap(Boolean(fieldErrors.vehiclePlateLetters))}>
                      <label className={posLabelClass}>حروف اللوحة</label>
                      <input
                        value={line.vehiclePlateLetters}
                        onChange={(e) => patch({ vehiclePlateLetters: e.target.value })}
                        className={fieldErrorClass(
                          Boolean(fieldErrors.vehiclePlateLetters),
                          posInputClass,
                        )}
                      />
                      {fieldErrors.vehiclePlateLetters && (
                        <p className="mt-xs text-xs text-error">{fieldErrors.vehiclePlateLetters}</p>
                      )}
                    </div>
                    <div className={posRequiredWrap(Boolean(fieldErrors.vehiclePlateNumbers))}>
                      <label className={posLabelClass}>أرقام اللوحة</label>
                      <input
                        value={line.vehiclePlateNumbers}
                        onChange={(e) => patch({ vehiclePlateNumbers: normalizeDigits(e.target.value) })}
                        dir="ltr"
                        className={fieldErrorClass(
                          Boolean(fieldErrors.vehiclePlateNumbers),
                          posInputClass,
                        )}
                      />
                      {fieldErrors.vehiclePlateNumbers && (
                        <p className="mt-xs text-xs text-error">{fieldErrors.vehiclePlateNumbers}</p>
                      )}
                    </div>
                  </>
                )}

                {line.vehicleType === 'tuk_tuk' && (
                  <>
                    <div className={posRequiredWrap(Boolean(fieldErrors.chassisNumber))}>
                      <label className={posLabelClass}>الشاسيه</label>
                      <input
                        value={line.chassisNumber}
                        onChange={(e) => patch({ chassisNumber: normalizeDigits(e.target.value) })}
                        dir="ltr"
                        className={fieldErrorClass(Boolean(fieldErrors.chassisNumber), posInputClass)}
                      />
                      {fieldErrors.chassisNumber && (
                        <p className="mt-xs text-xs text-error">{fieldErrors.chassisNumber}</p>
                      )}
                    </div>
                    <div className={posRequiredWrap(Boolean(fieldErrors.engineNumber))}>
                      <label className={posLabelClass}>الموتور</label>
                      <input
                        value={line.engineNumber}
                        onChange={(e) => patch({ engineNumber: normalizeDigits(e.target.value) })}
                        dir="ltr"
                        className={fieldErrorClass(Boolean(fieldErrors.engineNumber), posInputClass)}
                      />
                      {fieldErrors.engineNumber && (
                        <p className="mt-xs text-xs text-error">{fieldErrors.engineNumber}</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          <div
            className={`grid grid-cols-1 ${fieldGap} ${lockedFromSource ? '' : 'sm:grid-cols-2'}`}
          >
            {!lockedFromSource && (
              <div className={posRequiredWrap(Boolean(fieldErrors.technician))}>
                <SearchableSelect
                  label="الفني"
                  options={filteredEmployees}
                  value={line.technician}
                  onChange={(technician) => patch({ technician })}
                  onSearchChange={setTechnicianSearch}
                  getOptionValue={(emp) => emp.id}
                  getOptionLabel={(emp) =>
                    `${emp.name}${emp.job_title ? ` — ${emp.job_title}` : ''}`
                  }
                  placeholder="ابحث باسم الفني..."
                  loading={employeesLoading}
                  emptyMessage={employees.length === 0 ? 'لا يوجد فني متاح' : 'لا يوجد فني مطابق'}
                  hasError={Boolean(fieldErrors.technician)}
                />
                {fieldErrors.technician && (
                  <p className="mt-xs text-xs text-error">{fieldErrors.technician}</p>
                )}
              </div>
            )}
            <div>
              <label className={posLabelClass}>الاشتراك</label>
              {annualRenewalOnly ? (
                <p className={posStaticFieldClass}>{renewalTypeLabels.annual}</p>
              ) : (
                <select
                  value={line.renewalType}
                  onChange={(e) => handleRenewalTypeChange(e.target.value as RenewalType)}
                  className={posSelectClass}
                >
                  <option value="annual">{renewalTypeLabels.annual}</option>
                  <option value="permanent">{renewalTypeLabels.permanent}</option>
                </select>
              )}
              {line.renewalType === 'annual' && renewalDate && (
                <p className="mt-xs text-xs text-on-surface-variant">تاريخ تجديد الاشتراك: {renewalDate}</p>
              )}
              {hidePaymentSection &&
              line.renewalType === 'permanent' &&
              ownershipLifetimeUpgradeInFees > 0 ? (
                <p className="mt-xs text-xs text-primary">
                  يُضاف{' '}
                  {ownershipLifetimeUpgradeInFees.toLocaleString('ar-EG', {
                    numberingSystem: 'latn',
                  })}{' '}
                  ج.م إلى رسوم العملية (قسم 3).
                </p>
              ) : null}
            </div>
          </div>

          <div data-tour={index === 0 ? 'pos-discount' : undefined} className="w-full min-w-0">
            <OptionalDiscountFields
              label="خصم الجهاز"
              baseAmount={line.unitPrice}
              amount={line.discountAmount}
              percent={line.discountPercent}
              onChange={handleDiscountChange}
            />
          </div>

          {showPayment ? (
          <div
            className={paymentBox}
            data-tour={index === 0 ? 'pos-payment' : undefined}
          >
            {hidePaymentSection ? (
              <p className="text-sm text-on-surface-variant">
                لا يُنشأ تعاقد دفع جديد — الأقساط المتبقية تنتقل من التعاقد الأصلي للمالك
                الجديد.
              </p>
            ) : (
              <>
            <div className="mb-sm flex flex-col gap-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <h4 className={posSectionTitleClass}>طريقة الدفع — الجهاز</h4>
              <div className="flex w-full flex-col gap-sm sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                <div className={`${posModeToggleGroupClass} w-full sm:w-[11rem] text-xs`}>
                  {DEVICE_PAYMENT_TERMS.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() =>
                        term === 'installment' ? switchToInstallment() : switchToCash()
                      }
                      className={`flex h-full flex-1 items-center justify-center rounded-md text-xs font-medium transition-colors ${
                        line.paymentTerm === term
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      {term === 'cash' ? 'كاش' : 'تقسيط'}
                    </button>
                  ))}
                </div>
                {line.paymentTerm === 'installment' && (
                  <div className={`${posModeToggleGroupClass} w-full sm:w-[11rem] text-xs`}>
                    {DEVICE_INTERVAL_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setIntervalType(type)}
                        className={`flex h-full flex-1 items-center justify-center rounded-md text-xs font-medium transition-colors ${
                          line.intervalType === type
                            ? 'bg-primary text-on-primary'
                            : 'text-on-surface-variant'
                        }`}
                      >
                        {type === 'monthly' ? 'شهري' : 'أسبوعي'}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {line.paymentTerm === 'installment' ? (
              <div className={embedded ? 'space-y-md' : 'space-y-sm'}>
                <div className={`grid grid-cols-1 ${fieldGap} sm:grid-cols-2 xl:grid-cols-4`}>
                  <div data-tour={index === 0 ? 'pos-down-payment' : undefined}>
                    <label className={posLabelClass}>المقدم</label>
                    <PosMoneyInput
                      min={0}
                      step="0.01"
                      value={line.downPayment}
                      onChange={(e) => setDownPayment(e.target.value)}
                    />
                  </div>
                  <div data-tour={index === 0 ? 'pos-installment-amount' : undefined}>
                    <label className={posLabelClass}>قيمة القسط</label>
                    <PosMoneyInput
                      min={0}
                      step="0.01"
                      value={line.installmentAmount}
                      onChange={(e) => setInstallmentAmount(e.target.value)}
                    />
                  </div>
                  <div data-tour={index === 0 ? 'pos-installment-count' : undefined}>
                    <label className={posLabelClass}>عدد الأقساط</label>
                    <div
                      className={`${posStaticFieldClass} bg-surface-container-low font-medium tabular-nums`}
                    >
                      {computedCount > 0 ? computedCount : '—'}
                    </div>
                    <p className="mt-1 text-[11px] text-on-surface-variant">
                      الحد الأقصى {maxInstallmentCount} قسط
                    </p>
                  </div>
                  <div>
                    <label className={posLabelClass}>أول استحقاق</label>
                    <AppDatePicker
                      value={line.firstDueDate}
                      onChange={(e) => patch({ firstDueDate: e })}
                      className={posInputClass}
                    />
                  </div>
                </div>
                <div className={totalsBox}>
                  <div className="tabular-nums">
                    <span className="text-on-surface-variant">قيمة القسط: </span>
                    <strong className="text-on-surface">
                      {line.installmentAmount > 0
                        ? line.installmentAmount.toLocaleString('ar-EG', { numberingSystem: 'latn' })
                        : '—'}{' '}
                      ج.م
                    </strong>
                  </div>
                  <div className="tabular-nums">
                    <span className="text-on-surface-variant">إجمالي بعد المقدم: </span>
                    <strong className="text-on-surface">
                      {totalAfterDown.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                    </strong>
                  </div>
                  <div className="tabular-nums" dir="ltr">
                    <span className="text-on-surface-variant">آخر قسط: </span>
                    <strong className="text-on-surface">{lastDueDate ?? '—'}</strong>
                  </div>
                </div>
                {!installmentValidation.valid &&
                  installmentValidation.errors.map((msg) => (
                    <p key={msg} className="text-xs text-error">
                      {msg}
                    </p>
                  ))}
              </div>
            ) : (
              <div className={embedded ? 'space-y-md' : 'space-y-sm'}>
                <div className={totalsBox} aria-label="تفاصيل مبالغ الكاش">
                  {[
                    ['سعر الجهاز', line.unitPrice],
                    ['الخصم', line.discountAmount],
                    ['الصافي بعد الخصم', net],
                    ['المطلوب الآن', linePaidNow('cash', line.cashSchedule, net, line.downPayment)],
                    ['المتبقي بعد المطلوب الآن', Math.max(0, net - linePaidNow('cash', line.cashSchedule, net, line.downPayment))],
                  ].map(([label, amount]) => <div key={String(label)} className="tabular-nums">
                    <span className="text-on-surface-variant">{label}: </span>
                    <strong className="text-on-surface">{Number(amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م</strong>
                  </div>)}
                </div>
                <CashScheduleSelector
                  schedule={line.cashSchedule}
                  contractDate={contractDate}
                  lineTotal={net}
                  downPayment={line.downPayment}
                  onChange={applyCashSchedule}
                />
                {isCustomSchedule ? (
                  <CashInstallmentScheduleEditor
                    items={line.cashScheduleItems}
                    remainder={cashRemainderAmount}
                    maxCount={maxInstallmentCount}
                    contractDate={contractDate}
                    onChange={(cashScheduleItems) => patch({ cashScheduleItems })}
                  />
                ) : null}
                <div>
                  <label className={posLabelClass}>{line.cashSchedule === 'immediate' ? 'المبلغ المطلوب الآن' : 'مقدم (اختياري)'}</label>
                  <PosMoneyInput
                    min={0}
                    max={net}
                    step="0.01"
                    value={line.downPayment || ''}
                    disabled={line.cashSchedule === 'immediate'}
                    onChange={(e) => setDownPayment(e.target.value)}
                  />
                  {line.downPayment > 0 && cashRemainderAmount > 0 && (
                    <p className="mt-xs text-xs text-on-surface-variant">
                      المتبقي:{' '}
                      <span className="font-medium tabular-nums text-on-surface">
                        {cashRemainderAmount.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </span>
                    </p>
                  )}
                </div>
                {showErrors &&
                  !cashValidation.valid &&
                  cashValidation.errors.map((msg) => (
                    <p key={msg} className="text-xs text-error">
                      {msg}
                    </p>
                  ))}
              </div>
            )}
              </>
            )}
          </div>
          ) : null}
    </>
  )

  if (embedded) {
    return (
      <div className="space-y-md">{fields}</div>
    )
  }

  return (
    <div
      className={`rounded-lg border shadow-sm ${
        hasDeviceErrors
          ? 'border-error/35 bg-error/[0.04]'
          : 'border-outline-variant bg-surface-container-low'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={`flex w-full flex-wrap items-center gap-sm px-sm py-sm transition-colors sm:px-md ${
          hasDeviceErrors ? 'bg-error/10 hover:bg-error/15' : 'bg-primary/10 hover:bg-primary/15'
        }`}
      >
        <Icon
          name="expand_more"
          size={22}
          className={`shrink-0 text-primary transition-transform ${expanded ? 'rotate-180' : ''}`}
        />
        <span className="font-semibold text-on-surface">
          {lockedFromSource ? 'تجديد الاشتراك' : `جهاز ${index + 1}`}
        </span>
      </button>

      {expanded ? <div className="space-y-md p-sm sm:p-md">{fields}</div> : null}
    </div>
  )
}

export function createDeviceLine(
  unitPrice: number,
  unit?: { id: number; imei?: string; serial_number?: string | null },
  options?: { contractDate?: string; minDownPercent?: number; defaultPaymentTerm?: 'cash' | 'installment' },
): DeviceLineDraft {
  const contractDate = options?.contractDate ?? new Date().toISOString().split('T')[0]
  const minDownPercent = options?.minDownPercent ?? 10
  const paymentTerm = options?.defaultPaymentTerm ?? 'installment'
  const minDown = paymentTerm === 'cash' ? unitPrice : computeMinDownPayment(unitPrice, minDownPercent)

  return {
    key: `${unit?.id ?? 'new'}-${Date.now()}-${Math.random()}`,
    productUnitId: unit?.id,
    imei: unit?.imei,
    serialNumber: unit?.serial_number ?? '',
    simNumber: '',
    username: '',
    unitPrice,
    discountAmount: 0,
    discountPercent: 0,
    discountMode: 'amount',
    paymentTerm,
    cashSchedule: 'immediate',
    cashScheduleItems: [],
    installmentAmount: suggestInstallmentAmount(unitPrice, 6, minDownPercent),
    downPayment: minDown,
    intervalType: 'monthly',
    firstDueDate: nextInstallmentInterval(contractDate, 'monthly'),
    technician: null,
    vehicleType: '',
    vehiclePlateLetters: '',
    vehiclePlateNumbers: '',
    chassisNumber: '',
    engineNumber: '',
    renewalType: 'annual',
  }
}
