import type {
  AccessoryCheckoutPayload,
  CheckoutPayload,
  ProductUnit,
  Service,
} from '../../../api/types'
import {
  lineInstallmentCount,
  lineNetTotal,
  validateDeviceLine,
} from '../../../components/pos/DeviceLineCard'
import { identityFromCustomerDevice } from '../../../components/services/CustomerContractDevicePicker'
import {
  lineInstallmentCount as serviceLineInstallmentCount,
  linePaidNow as serviceLinePaidNow,
  validateServiceLineCash,
  validateServiceLineInstallment,
} from '../../../components/services/ServiceLineCard'
import { validateServicePayment } from '../../../components/services/ServicePaymentSection'
import { cashLineCheckoutFields, linePaidNow } from '../../../lib/cashSchedule'
import { isGpsUsernameComplete } from '../../../lib/gpsUsername'
import { allocateOwnershipTransferFeePlans } from '../../../lib/ownershipTransferFeePlans'
import { linesMissingStockUnit, MISSING_STOCK_UNIT_MESSAGE } from '../../../lib/posCheckout'
import { checkoutSourceIds } from '../../../lib/posCheckoutSource'
import { isRenewalSourceReady } from '../../../lib/posRenewalSource'
import { computeInstallmentCount } from '../../../lib/sales'
import {
  addDays,
  feeLinesNeedTechnician,
  findOwnershipTransferServices,
  isSourceReady,
  resolvedBranchId,
  resolveFeeLineCategory,
} from './posFlowHelpers'
import type { PosFlowDraft } from './posFlowTypes'

export type CheckoutPaymentFields = Pick<
  CheckoutPayload,
  'payment_method' | 'collection_payment_account_id' | 'sender_transfer_number'
>

function sourceFields(draft: PosFlowDraft, contextBranchId: number | null) {
  return checkoutSourceIds({
    transactionSource: draft.transactionSource,
    branchId: resolvedBranchId(draft, contextBranchId),
    distributorId: draft.selectedDistributor?.id,
    salesRepId: draft.selectedSalesRep?.id,
  })
}

function deviceLinesPayload(
  draft: PosFlowDraft,
  units: ProductUnit[],
  maxInstallmentCount: number,
  kind: 'new_contract' | 'subscription_renewal' | 'ownership_transfer',
): CheckoutPayload['lines'] {
  return draft.deviceLines.map((line, index) => {
    const unit = kind === 'new_contract' ? units[index] : undefined
    const renewalDate = line.renewalType === 'annual' ? addDays(draft.contractDate, 365) : undefined
    const base = {
      line_type: 'device' as const,
      product_unit_id:
        kind === 'new_contract' ? line.productUnitId ?? unit?.id : line.productUnitId,
      unit_price: line.unitPrice,
      discount: line.discountAmount,
      serial_number: line.serialNumber.trim() || undefined,
      physical_serial: line.physicalSerial?.trim() || undefined,
      sim_number: line.simNumber.trim() || undefined,
      username: line.username.trim() || undefined,
      payment_term: kind === 'ownership_transfer' ? ('cash' as const) : line.paymentTerm,
      technician_id: line.technician?.id,
      vehicle_type: line.vehicleType || undefined,
      vehicle_plate_letters: line.vehiclePlateLetters.trim() || undefined,
      vehicle_plate_numbers: line.vehiclePlateNumbers.trim() || undefined,
      chassis_number: line.chassisNumber.trim() || undefined,
      engine_number: line.engineNumber.trim() || undefined,
      renewal_type: line.renewalType,
      subscription_renewal_date: renewalDate,
      ...(kind === 'subscription_renewal'
        ? { line_contract_kind: 'subscription_renewal' as const, description: 'تجديد اشتراك سنوي' }
        : {}),
    }
    if (kind !== 'ownership_transfer' && line.paymentTerm === 'installment') {
      return {
        ...base,
        installment_plan: {
          installment_count: lineInstallmentCount(line, maxInstallmentCount),
          installment_amount: line.installmentAmount,
          down_payment: line.downPayment,
          interval_type: line.intervalType,
          interval_days: line.intervalType === 'weekly' ? 7 : 30,
          first_due_date: line.firstDueDate,
        },
      }
    }
    return { ...base, ...cashLineCheckoutFields(line) }
  })
}

export function buildDeviceCheckout(
  draft: PosFlowDraft,
  input: {
    contextBranchId: number | null
    warehouseId: number | null
    units: ProductUnit[]
    maxInstallmentCount: number
    enableInstallationFee: boolean
    payment?: CheckoutPaymentFields
  },
): CheckoutPayload {
  const customerId = draft.selectedCustomer!.id
  const grossFee =
    input.enableInstallationFee && draft.applyInstallationFee ? Number(draft.installationFee) : 0
  const transportation =
    draft.deviceLines.length > 0 && draft.applyTransportationFee
      ? Math.max(0, Number(draft.transportationFee) || 0)
      : 0

  const payload: CheckoutPayload = {
    customer_id: customerId,
    ...sourceFields(draft, input.contextBranchId),
    contract_kind: 'new_contract',
    installation_fee: grossFee,
    transportation_fee: transportation,
    discount_amount: draft.feeDiscountAmount,
    invoice_date: draft.contractDate,
    notes: draft.notes.trim() || undefined,
    lines: deviceLinesPayload(draft, input.units, input.maxInstallmentCount, 'new_contract'),
    ...(input.payment ?? {}),
  }
  if (input.warehouseId) payload.warehouse_id = input.warehouseId
  if (draft.distributorBalanceAmount > 0) {
    payload.distributor_balance_amount = draft.distributorBalanceAmount
  }
  return payload
}

export function buildRenewalCheckout(
  draft: PosFlowDraft,
  input: {
    contextBranchId: number | null
    maxInstallmentCount: number
    payment?: CheckoutPaymentFields
  },
): CheckoutPayload {
  const payload: CheckoutPayload = {
    customer_id: draft.selectedCustomer!.id,
    ...sourceFields(draft, input.contextBranchId),
    contract_kind: 'subscription_renewal',
    invoice_date: draft.contractDate,
    notes: draft.notes.trim() || undefined,
    lines: deviceLinesPayload(draft, [], input.maxInstallmentCount, 'subscription_renewal'),
    ...(input.payment ?? {}),
  }
  if (draft.sourceRenewalCandidate?.sales_invoice_id) {
    payload.source_sales_invoice_id = draft.sourceRenewalCandidate.sales_invoice_id
  }
  if (draft.customerRewardCouponId) {
    payload.customer_reward_coupon_id = Number(draft.customerRewardCouponId)
  }
  if (draft.distributorBalanceAmount > 0) {
    payload.distributor_balance_amount = draft.distributorBalanceAmount
  }
  return payload
}

export function buildServiceCheckout(
  draft: PosFlowDraft,
  input: {
    contextBranchId: number | null
    maxInstallmentCount: number
    total: number
    catalogServices?: Service[]
    payment?: CheckoutPaymentFields
  },
): CheckoutPayload {
  const selectedDevice = draft.selectedCustomerDevice
  const deviceIdentity = selectedDevice ? identityFromCustomerDevice(selectedDevice) : null
  const collectionScope = draft.collectionScope ?? 'contract'

  const lines: CheckoutPayload['lines'] = draft.feeLines.map((item) => {
    const category = resolveFeeLineCategory(item, input.catalogServices)
    const baseSerial =
      deviceIdentity?.serialNumber || (draft.serviceManualDevice ? draft.serviceSerial.trim() : '')
    const basePhysicalSerial =
      deviceIdentity?.physicalSerial ||
      (draft.serviceManualDevice ? draft.serviceSerial.trim() : '')
    const baseSim =
      deviceIdentity?.simNumber || (draft.serviceManualDevice ? draft.serviceSim.trim() : '')
    const baseUsername =
      deviceIdentity?.username || (draft.serviceManualDevice ? draft.serviceUsername.trim() : '')

    const serialNumber =
      category === 'software'
        ? draft.newSoftwareSerial.trim() || draft.serviceSerial.trim() || baseSerial
        : baseSerial
    const simNumber =
      category === 'programming' ? draft.newProgrammingSim.trim() : baseSim
    const username =
      category === 'user_transfer' ? draft.newServiceUsername.trim() : baseUsername

    const base = {
      line_type: 'service' as const,
      service_id: item.line.service_id,
      description: item.line.description,
      unit_price: item.line.unit_price,
      technician_id: ['uninstall', 'installation'].includes(category ?? '')
        ? draft.feeTechnician?.id
        : undefined,
      product_unit_id: item.productUnitId ?? selectedDevice?.product_unit_id ?? undefined,
      serial_number: serialNumber.trim() || undefined,
      physical_serial: basePhysicalSerial.trim() || undefined,
      sim_number: simNumber.trim() || undefined,
      previous_sim_number:
        category === 'programming' ? baseSim.trim() || undefined : undefined,
      username: username.trim() || undefined,
      payment_term:
        collectionScope === 'contract'
          ? draft.contractPayment.paymentTerm
          : item.line.paymentTerm,
    }

    if (collectionScope === 'contract') {
      return base
    }
    if (item.line.paymentTerm === 'installment') {
      return {
        ...base,
        installment_plan: {
          down_payment: item.line.downPayment,
          installment_amount: item.line.installmentAmount,
          installment_count: serviceLineInstallmentCount(
            item.line,
            input.maxInstallmentCount,
          ),
          interval_type: item.line.intervalType,
          interval_days: item.line.intervalType === 'weekly' ? 7 : 30,
          first_due_date: item.line.firstDueDate,
        },
      }
    }
    return {
      ...base,
      ...cashLineCheckoutFields(item.line),
    }
  })

  const payload: CheckoutPayload = {
    customer_id: draft.selectedCustomer!.id,
    ...sourceFields(draft, input.contextBranchId),
    contract_kind: 'mixed',
    invoice_date: draft.contractDate,
    notes: draft.notes.trim() || undefined,
    collection_scope: collectionScope,
    ...(collectionScope === 'contract'
      ? { payment_term: draft.contractPayment.paymentTerm }
      : {}),
    lines,
    ...(input.payment ?? {}),
  }
  if (collectionScope === 'contract' && draft.contractPayment.paymentTerm === 'installment') {
    payload.installment_plan = {
      down_payment: draft.contractPayment.downPayment,
      installment_amount: draft.contractPayment.installmentAmount,
      installment_count: computeInstallmentCount(
        input.total,
        draft.contractPayment.installmentAmount,
        draft.contractPayment.downPayment,
      ),
      interval_type: draft.contractPayment.intervalType,
      interval_days: draft.contractPayment.intervalType === 'weekly' ? 7 : 30,
      first_due_date: draft.contractPayment.firstDueDate,
    }
  }
  if (selectedDevice?.sales_invoice_id) {
    payload.source_sales_invoice_id = selectedDevice.sales_invoice_id
  }
  if (draft.distributorBalanceAmount > 0) {
    payload.distributor_balance_amount = draft.distributorBalanceAmount
  }
  if (draft.customerRewardCouponId) {
    payload.customer_reward_coupon_id = Number(draft.customerRewardCouponId)
  }
  return payload
}

export function buildOwnershipTransferCheckout(
  draft: PosFlowDraft,
  input: {
    contextBranchId: number | null
    maxInstallmentCount: number
    services?: Service[]
    payment?: CheckoutPaymentFields
  },
): CheckoutPayload {
  const paymentTerm = draft.transferPaymentTerm ?? 'cash'
  const includeDisassembly = draft.transferIncludeDisassemblyAndAssembly ?? false
  const {
    ownership: ownershipSvc,
    uninstall: uninstallSvc,
    installation: installationSvc,
    subscriptionLifetime: subscriptionLifetimeSvc,
  } = findOwnershipTransferServices(input.services ?? [])

  const ownershipAmount =
    draft.transferOwnershipFeeAmount ??
    (ownershipSvc ? Number(ownershipSvc.cash_price ?? ownershipSvc.default_price) || 0 : 0)
  const uninstallAmount =
    draft.transferUninstallFeeAmount ??
    (uninstallSvc ? Number(uninstallSvc.cash_price ?? uninstallSvc.default_price) || 0 : 0)
  const installationAmount =
    draft.transferInstallationFeeAmount ??
    (installationSvc
      ? Number(installationSvc.cash_price ?? installationSvc.default_price) || 0
      : 0)
  const subscriptionAmount = draft.transferSubscriptionUpgradeAmount ?? 0

  const feeAllocation = allocateOwnershipTransferFeePlans({
    fees: {
      ownership: ownershipAmount,
      subscription: subscriptionAmount,
      uninstall: uninstallAmount,
      installation: installationAmount,
    },
    includeDisassemblyAndAssembly: includeDisassembly,
    paymentTerm,
    downPayment: draft.transferDownPayment ?? 0,
    installmentCount: Math.max(1, draft.transferInstallmentCount ?? 1),
    intervalType: draft.transferIntervalType ?? 'monthly',
    firstDueDate: draft.transferFirstDueDate ?? new Date().toISOString().split('T')[0],
  })

  const feeMeta: Record<
    (typeof feeAllocation.lines)[number]['key'],
    { serviceId?: number; description: string; serviceCategory: string }
  > = {
    ownership: {
      serviceId: ownershipSvc?.id,
      description: ownershipSvc?.name_ar || ownershipSvc?.name || 'رسوم نقل ملكية',
      serviceCategory: 'ownership_transfer',
    },
    subscription: {
      serviceId: subscriptionLifetimeSvc?.id,
      description:
        subscriptionLifetimeSvc?.name_ar ||
        subscriptionLifetimeSvc?.name ||
        'ترقية اشتراك مدى الحياة',
      serviceCategory: 'subscription',
    },
    uninstall: {
      serviceId: uninstallSvc?.id,
      description: uninstallSvc?.name_ar || uninstallSvc?.name || 'رسوم فك',
      serviceCategory: 'uninstall',
    },
    installation: {
      serviceId: installationSvc?.id,
      description: installationSvc?.name_ar || installationSvc?.name || 'رسوم تركيب',
      serviceCategory: 'installation',
    },
  }

  const transferServiceLines: NonNullable<CheckoutPayload['lines']> = feeAllocation.lines.map(
    (feeLine) => {
      const meta = feeMeta[feeLine.key]
      return {
        line_type: 'service' as const,
        service_id: meta.serviceId,
        description: meta.description,
        service_category: meta.serviceCategory,
        quantity: 1,
        unit_price: feeLine.amount,
        payment_term: feeLine.paymentTerm,
        cash_schedule: feeLine.paymentTerm === 'cash' ? ('immediate' as const) : undefined,
      }
    },
  )

  const payload: CheckoutPayload = {
    customer_id: draft.selectedCustomer!.id,
    ...sourceFields(draft, input.contextBranchId),
    contract_kind: 'ownership_transfer',
    collection_scope: 'contract',
    payment_term: paymentTerm,
    invoice_date: draft.contractDate,
    notes: draft.notes.trim() || undefined,
    source_sales_invoice_id:
      draft.sourceTransferInvoice?.id ?? draft.sourceTransferDevice?.sales_invoice_id ?? undefined,
    lines: [
      ...deviceLinesPayload(draft, [], input.maxInstallmentCount, 'ownership_transfer'),
      ...transferServiceLines,
    ],
    ...(input.payment ?? {}),
  }

  if (feeAllocation.sharedInstallmentPlan) {
    payload.installment_plan = feeAllocation.sharedInstallmentPlan
  }

  return payload
}

export function buildMixedCatalogCheckout(
  draft: PosFlowDraft,
  input: {
    contextBranchId: number | null
    warehouseId: number | null
    maxInstallmentCount: number
    total: number
    catalogServices?: Service[]
    payment?: CheckoutPaymentFields
  },
): CheckoutPayload {
  const servicePayload = buildServiceCheckout(draft, {
    contextBranchId: input.contextBranchId,
    maxInstallmentCount: input.maxInstallmentCount,
    total: input.total,
    catalogServices: input.catalogServices,
    payment: input.payment,
  })
  const collectionScope = draft.collectionScope ?? 'contract'
  const accessoryTerm =
    collectionScope === 'contract' ? draft.contractPayment.paymentTerm : ('cash' as const)

  const accessoryLines: CheckoutPayload['lines'] = draft.accessoryCart.map((line) => {
    const paymentFields =
      accessoryTerm === 'cash'
        ? { payment_term: 'cash' as const, cash_schedule: 'immediate' as const }
        : { payment_term: 'installment' as const }

    return line.line_type === 'accessory'
      ? {
          line_type: 'accessory' as const,
          product_model_id: line.product_model_id,
          description: line.name,
          quantity: line.quantity,
          unit_price: line.unit_price,
          ...paymentFields,
        }
      : {
          line_type: 'package' as const,
          accessory_package_id: line.accessory_package_id,
          description: line.name,
          quantity: line.quantity,
          unit_price: line.unit_price,
          ...paymentFields,
        }
  })
  return {
    ...servicePayload,
    contract_kind: 'mixed',
    warehouse_id: input.warehouseId ?? undefined,
    lines: [...(servicePayload.lines ?? []), ...accessoryLines],
  }
}

export function buildAccessoryCheckout(
  draft: PosFlowDraft,
  input: { contextBranchId: number | null; warehouseId: number },
): AccessoryCheckoutPayload {
  const branchId = resolvedBranchId(draft, input.contextBranchId)
  return {
    customer_id: draft.selectedCustomer!.id,
    branch_id: Number(branchId),
    warehouse_id: input.warehouseId,
    invoice_date: draft.contractDate,
    notes: draft.notes.trim() || undefined,
    distributor_id:
      draft.transactionSource === 'distributor' ? draft.selectedDistributor?.id : undefined,
    sales_user_id: draft.transactionSource === 'sales' ? draft.selectedSalesRep?.id : undefined,
    distributor_balance_amount:
      draft.distributorBalanceAmount > 0 ? draft.distributorBalanceAmount : undefined,
    lines: draft.accessoryCart.map((line) =>
      line.line_type === 'accessory'
        ? {
            line_type: 'accessory' as const,
            product_model_id: line.product_model_id,
            quantity: line.quantity,
            unit_price: line.unit_price,
            payment_term: 'cash' as const,
            cash_schedule: 'immediate' as const,
          }
        : {
            line_type: 'package' as const,
            accessory_package_id: line.accessory_package_id,
            quantity: line.quantity,
            unit_price: line.unit_price,
            payment_term: 'cash' as const,
            cash_schedule: 'immediate' as const,
          },
    ),
  }
}

export function flowTotals(draft: PosFlowDraft, enableInstallationFee: boolean) {
  if (draft.action === 'catalog') {
    const accessories = draft.accessoryCart.reduce(
      (sum, line) => sum + line.unit_price * line.quantity,
      0,
    )
    const services = draft.feeLines.reduce((sum, item) => sum + Number(item.line.unit_price), 0)
    const subtotal = accessories + services
    const collectionScope = draft.collectionScope ?? 'contract'
    const paidNow =
      draft.feeLines.length === 0
        ? accessories
        : collectionScope === 'service'
          ? accessories + draft.feeLines.reduce((sum, item) => sum + serviceLinePaidNow(item.line), 0)
          : draft.contractPayment.paymentTerm === 'cash'
            ? subtotal
            : Math.min(subtotal, Math.max(0, draft.contractPayment.downPayment))
    return { subtotal, fees: 0, paidNow, remaining: Math.max(0, subtotal - paidNow) }
  }
  if (draft.action === 'ownership_transfer') {
    const ownershipFee = draft.transferOwnershipFeeAmount ?? 0
    const subscriptionUpgrade = draft.transferSubscriptionUpgradeAmount ?? 0
    const uninstallFee = draft.transferUninstallFeeAmount ?? 0
    const installationFee = draft.transferInstallationFeeAmount ?? 0
    const subtotal =
      ownershipFee +
      subscriptionUpgrade +
      (draft.transferIncludeDisassemblyAndAssembly ? uninstallFee + installationFee : 0)
    const paidNow =
      draft.transferPaymentTerm === 'installment'
        ? Math.min(subtotal, Math.max(0, draft.transferDownPayment ?? 0))
        : subtotal
    return { subtotal, fees: 0, paidNow, remaining: Math.max(0, subtotal - paidNow) }
  }

  const devicesSubtotal = draft.deviceLines.reduce((sum, line) => sum + lineNetTotal(line), 0)
  const grossFee =
    draft.action === 'new_device' && enableInstallationFee && draft.applyInstallationFee
      ? Number(draft.installationFee)
      : 0
  const netFee = Math.max(0, grossFee - draft.feeDiscountAmount) * draft.deviceLines.length
  const transportation =
    draft.action === 'new_device' && draft.deviceLines.length > 0 && draft.applyTransportationFee
      ? Math.max(0, Number(draft.transportationFee) || 0)
      : 0
  const fees = netFee + transportation
  let paidNow = fees
  for (const line of draft.deviceLines) {
    paidNow += linePaidNow(line.paymentTerm, line.cashSchedule, lineNetTotal(line), line.downPayment)
  }
  const total = devicesSubtotal + fees
  return { subtotal: devicesSubtotal, fees, paidNow, remaining: Math.max(0, total - paidNow) }
}

export function detailsReady(
  draft: PosFlowDraft,
  input: {
    warehouseId: number | null
    minDownPercent: number
    maxInstallmentCount: number
    availableUnits?: number
    allowNegativeInventory?: boolean
    units?: ProductUnit[]
    catalogServices?: Service[]
    checkoutPaymentError?: string
  },
): string[] {
  const errors: string[] = []
  if (draft.action === 'new_device') {
    if (input.warehouseId == null) {
      errors.push('اختار مخزن من الشريط العلوي')
    }
    if (draft.deviceLines.length === 0) errors.push('أضف جهازاً واحداً على الأقل')
    if (
      !input.allowNegativeInventory &&
      input.availableUnits != null &&
      draft.quantity > input.availableUnits
    ) {
      errors.push('الكمية أكبر من المتاح في المخزن')
    }
    if (
      input.units &&
      linesMissingStockUnit(draft.deviceLines, input.units, {
        manualDeviceEntry: false,
        allowNegativeInventory: Boolean(input.allowNegativeInventory),
      })
    ) {
      errors.push(MISSING_STOCK_UNIT_MESSAGE)
    }
    const invalid = draft.deviceLines.some(
      (line) =>
        !validateDeviceLine(line, input.minDownPercent, input.maxInstallmentCount).valid,
    )
    if (invalid) errors.push('أكمل بيانات كل جهاز والدفع')
  }
  if (draft.action === 'ownership_transfer') {
    if (!draft.sourceTransferInvoice && !draft.sourceTransferDevice) {
      errors.push('اختار التعاقد السابق أو الجهاز لنقل الملكية')
    }
    const line = draft.deviceLines[0]
    if (
      !line ||
      !validateDeviceLine(line, input.minDownPercent, input.maxInstallmentCount, {
        requireTechnician: false,
        skipPayment: true,
      }).valid
    ) {
      errors.push('أكمل بيانات الجهاز المنقول')
    }
  }
  if (draft.action === 'renewal') {
    if (!draft.selectedCustomerDevice || draft.renewalManualDevice) {
      errors.push('اختار الجهاز أو سجّله وربطه بالعميل')
    } else if (
      !isRenewalSourceReady({
        candidate: draft.sourceRenewalCandidate,
        serialNumber: draft.renewalSerial,
        simNumber: draft.renewalSim,
        username: draft.renewalUsername,
      })
    ) {
      errors.push('اختار الجهاز أو سجّله وربطه بالعميل')
    }
    const line = draft.deviceLines[0]
    if (
      !line ||
      !validateDeviceLine(line, input.minDownPercent, input.maxInstallmentCount, {
        requireTechnician: false,
      }).valid
    ) {
      errors.push('أكمل بيانات التجديد والدفع')
    }
  }
  if (draft.action === 'catalog') {
    if (draft.feeLines.length === 0 && draft.accessoryCart.length === 0) {
      errors.push('أضف خدمة أو إكسسوار واحد على الأقل')
    }
    if (
      draft.serviceManualDevice &&
      (!draft.serviceSerial.trim() || !draft.serviceSim.trim() || !draft.serviceUsername.trim())
    ) {
      errors.push('أكمل السيريال والشريحة واسم المستخدم للجهاز')
    }
    const listedDeviceSelected =
      Boolean(draft.selectedCustomerDevice?.product_unit_id) && !draft.serviceManualDevice
    if (
      draft.feeLines.some(
        (item) => resolveFeeLineCategory(item, input.catalogServices) === 'user_transfer',
      )
    ) {
      const currentUsername = draft.selectedCustomerDevice
        ? identityFromCustomerDevice(draft.selectedCustomerDevice).username
        : ''
      if (
        !listedDeviceSelected ||
        !isGpsUsernameComplete(draft.newServiceUsername) ||
        draft.newServiceUsername.trim() === currentUsername
      ) {
        errors.push('اختر جهاز العميل وأدخل يوزرًا جديدًا مختلفًا عن الحالي')
      }
    }
    if (
      draft.feeLines.some(
        (item) => resolveFeeLineCategory(item, input.catalogServices) === 'software',
      )
    ) {
      const currentSerial = draft.selectedCustomerDevice
        ? identityFromCustomerDevice(draft.selectedCustomerDevice).serialNumber
        : ''
      if (
        !listedDeviceSelected ||
        !draft.newSoftwareSerial.trim() ||
        draft.newSoftwareSerial.trim() === currentSerial
      ) {
        errors.push('اختر جهاز العميل وأدخل سيريالًا جديدًا مختلفًا عن الحالي')
      }
    }
    if (
      draft.feeLines.some(
        (item) => resolveFeeLineCategory(item, input.catalogServices) === 'programming',
      )
    ) {
      const currentSim = draft.selectedCustomerDevice
        ? identityFromCustomerDevice(draft.selectedCustomerDevice).simNumber
        : ''
      if (
        !listedDeviceSelected ||
        !draft.newProgrammingSim.trim() ||
        draft.newProgrammingSim.trim() === currentSim
      ) {
        errors.push('اختر جهاز العميل وأدخل رقم شريحة جديدًا مختلفًا عن الحالي')
      }
    }
    if (feeLinesNeedTechnician(draft.feeLines, input.catalogServices) && !draft.feeTechnician) {
      errors.push('اختار الفني')
    }
    if (draft.feeLines.length > 0) {
      const collectionScope = draft.collectionScope ?? 'contract'
      if (collectionScope === 'contract') {
        const serviceTotal = draft.feeLines.reduce(
          (sum, item) => sum + Number(item.line.unit_price),
          0,
        )
        const accessoryTotal = draft.accessoryCart.reduce(
          (sum, line) => sum + line.unit_price * line.quantity,
          0,
        )
        const payment = validateServicePayment(
          draft.contractPayment,
          serviceTotal + accessoryTotal,
          input.minDownPercent,
          input.maxInstallmentCount,
        )
        if (!payment.valid) errors.push(...payment.errors)
      } else {
        const invalidLine = draft.feeLines.some(
          (item) =>
            !item.line.description.trim() ||
            item.line.unit_price <= 0 ||
            !validateServiceLineCash(item.line, input.maxInstallmentCount).valid ||
            !validateServiceLineInstallment(
              item.line,
              input.minDownPercent,
              input.maxInstallmentCount,
            ).valid,
        )
        if (invalidLine) errors.push('راجع بيانات الدفع لكل خدمة')
      }
    }
    if (draft.accessoryCart.length > 0 && input.warehouseId == null) {
      errors.push('اختار مخزن من الشريط العلوي')
    }
  }
  if (input.checkoutPaymentError) {
    errors.push(input.checkoutPaymentError)
  }
  return errors
}

export function canLeaveStep(
  draft: PosFlowDraft,
  step: PosFlowDraft['step'],
  extra?: {
    warehouseId?: number | null
    minDownPercent?: number
    maxInstallmentCount?: number
    availableUnits?: number
    allowNegativeInventory?: boolean
    units?: ProductUnit[]
    catalogServices?: Service[]
  },
): boolean {
  if (step === 'intake') {
    return (
      draft.customerConfirmed &&
      Boolean(draft.selectedCustomer) &&
      isSourceReady(draft) &&
      Boolean(draft.contractDate)
    )
  }
  if (step === 'action') return Boolean(draft.action)
  if (step === 'details') {
    return (
      detailsReady(draft, {
        warehouseId: extra?.warehouseId ?? null,
        minDownPercent: extra?.minDownPercent ?? 10,
        maxInstallmentCount: extra?.maxInstallmentCount ?? 24,
        availableUnits: extra?.availableUnits,
        allowNegativeInventory: extra?.allowNegativeInventory,
        units: extra?.units,
        catalogServices: extra?.catalogServices,
      }).length === 0
    )
  }
  return true
}
