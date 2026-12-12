import { describe, expect, it } from 'vitest'
import { createDeviceLine } from '../../../components/pos/DeviceLineCard'
import { createServiceLine } from '../../../components/services/ServiceLineCard'
import {
  buildDeviceCheckout,
  buildMixedCatalogCheckout,
  buildOwnershipTransferCheckout,
  buildRenewalCheckout,
  buildServiceCheckout,
  detailsReady,
  flowTotals,
} from './posFlowCheckout'
import { emptyPosFlowDraft } from './posFlowTypes'

describe('buildDeviceCheckout', () => {
  it('includes checkout payment fields when provided', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'new_device'
    draft.selectedCustomer = {
      id: 1,
      name: 'Test customer',
      phone: '01000000000',
      status: 'active',
    }
    const line = createDeviceLine(3000, { id: 5, serial_number: 'DEV-5' }, {
      contractDate: draft.contractDate,
      minDownPercent: 10,
    })
    draft.deviceLines = [line]

    const payload = buildDeviceCheckout(draft, {
      contextBranchId: 1,
      warehouseId: 2,
      units: [{ id: 5, product_model_id: 1, imei: 'IMEI-5', state: 'available', serial_number: 'DEV-5' }],
      maxInstallmentCount: 12,
      enableInstallationFee: true,
      payment: {
        payment_method: 'instapay',
        collection_payment_account_id: 9,
        sender_transfer_number: '01012345678',
      },
    })

    expect(payload).toMatchObject({
      contract_kind: 'new_contract',
      warehouse_id: 2,
      payment_method: 'instapay',
      collection_payment_account_id: 9,
      sender_transfer_number: '01012345678',
    })
  })
})

describe('buildRenewalCheckout', () => {
  it('sends product_unit_id with soft and physical serials, promotion, and payment fields', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'renewal'
    draft.selectedCustomer = {
      id: 1,
      name: 'Test customer',
      phone: '01000000000',
      status: 'active',
    }
    draft.selectedCustomerDevice = {
      id: 'unit:9',
      product_unit_id: 9,
      serial_number: 'SOFT-200',
      physical_serial: 'PHYSICAL-100',
      sim_number: '01000000000',
      username: 'gps.user',
    }
    draft.selectedPromotionId = 4
    draft.renewalSerial = 'SOFT-200'
    draft.renewalPhysicalSerial = 'PHYSICAL-100'
    draft.renewalSim = '01000000000'
    draft.renewalUsername = 'gps.user'
    const line = createDeviceLine(825, { id: 9, serial_number: 'SOFT-200' }, {
      contractDate: draft.contractDate,
      minDownPercent: 10,
    })
    line.physicalSerial = 'PHYSICAL-100'
    line.simNumber = '01000000000'
    line.username = 'gps.user'
    line.vehicleType = 'other'
    draft.deviceLines = [line]

    const payload = buildRenewalCheckout(draft, {
      contextBranchId: 1,
      maxInstallmentCount: 12,
      payment: {
        payment_method: 'wallet',
        collection_payment_account_id: 3,
        sender_transfer_number: '01111111111',
      },
    })

    expect(payload.promotion_id).toBe(4)
    expect(payload.payment_method).toBe('wallet')
    expect(payload.collection_payment_account_id).toBe(3)
    expect(payload.sender_transfer_number).toBe('01111111111')
    expect(payload.lines[0]).toMatchObject({
      product_unit_id: 9,
      serial_number: 'SOFT-200',
      physical_serial: 'PHYSICAL-100',
      sim_number: '01000000000',
      username: 'gps.user',
    })
  })

  it('requires a selected customer device before renewal checkout', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'renewal'
    draft.selectedCustomer = {
      id: 1,
      name: 'Test customer',
      phone: '01000000000',
      status: 'active',
    }
    draft.customerConfirmed = true
    draft.renewalManualDevice = true
    draft.renewalSerial = 'SOFT-200'
    draft.renewalPhysicalSerial = 'PHYSICAL-100'
    draft.renewalSim = '01000000000'
    draft.renewalUsername = 'gps.user'
    draft.deviceLines = []

    const errors = detailsReady(draft, {
      warehouseId: null,
      minDownPercent: 10,
      maxInstallmentCount: 12,
    })

    expect(errors).toContain('اختار الجهاز أو سجّله وربطه بالعميل')
  })
})

describe('buildOwnershipTransferCheckout', () => {
  it('keeps separate fee lines including lifetime subscription upgrade and one shared installment plan', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'ownership_transfer'
    draft.selectedCustomer = {
      id: 1,
      name: 'Test customer',
      phone: '01000000000',
      status: 'active',
    }
    draft.transferPaymentTerm = 'installment'
    draft.transferDownPayment = 500
    draft.transferInstallmentCount = 2
    draft.transferIncludeDisassemblyAndAssembly = true
    draft.transferOwnershipFeeAmount = 1000
    draft.transferSubscriptionUpgradeAmount = 300
    draft.transferUninstallFeeAmount = 200
    draft.transferInstallationFeeAmount = 300

    const totals = flowTotals(draft, true)
    expect(totals).toEqual({
      subtotal: 1800,
      fees: 0,
      paidNow: 500,
      remaining: 1300,
    })

    const payload = buildOwnershipTransferCheckout(draft, {
      contextBranchId: 1,
      maxInstallmentCount: 12,
      services: [
        {
          id: 10,
          name: 'Ownership',
          name_ar: 'رسوم نقل ملكية',
          category: 'ownership_transfer',
          default_price: 1000,
          is_active: true,
        },
        {
          id: 11,
          name: 'Uninstall',
          name_ar: 'رسوم فك',
          category: 'uninstall',
          default_price: 200,
          is_active: true,
        },
        {
          id: 12,
          name: 'Installation',
          name_ar: 'رسوم تركيب',
          category: 'installation',
          default_price: 300,
          is_active: true,
        },
        {
          id: 13,
          name: 'Subscription Lifetime',
          name_ar: 'ترقية اشتراك مدى الحياة',
          category: 'subscription',
          default_price: 300,
          is_active: true,
        },
      ],
    })

    const feeLines = payload.lines.filter((line) => line.line_type === 'service')
    expect(feeLines).toHaveLength(4)
    expect(feeLines.map((line) => line.unit_price)).toEqual([1000, 300, 200, 300])
    expect(feeLines[1]).toMatchObject({
      service_id: 13,
      service_category: 'subscription',
    })
    expect(feeLines.every((line) => line.installment_plan === undefined)).toBe(true)
    expect(payload.collection_scope).toBe('contract')
    expect(payload.payment_term).toBe('installment')
    expect(payload.installment_plan).toMatchObject({
      down_payment: 500,
      installment_count: 2,
      installment_amount: 650,
    })
  })
})

describe('buildServiceCheckout & buildMixedCatalogCheckout', () => {
  it('sends newSoftwareSerial, previous_sim_number for programming, newServiceUsername for user_transfer, and technician only for install/uninstall', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'catalog'
    draft.selectedCustomer = {
      id: 1,
      name: 'Test customer',
      phone: '01000000000',
      status: 'active',
    }
    draft.selectedCustomerDevice = {
      id: 'unit:9',
      product_unit_id: 9,
      serial_number: 'OLD-100',
      physical_serial: 'PHYSICAL-100',
      sim_number: '01000000000',
      username: 'gps.old',
    }
    draft.newSoftwareSerial = 'NEW-200'
    draft.newProgrammingSim = '01222222222'
    draft.newServiceUsername = 'gps.new'
    draft.feeTechnician = { id: 7, employee_code: 'EMP-7', name: 'Tech Ali', status: 'active' }
    draft.feeLines = [
      {
        key: 'software-1',
        chipId: 'software',
        serviceCategory: 'software',
        productUnitId: 9,
        line: createServiceLine(
          {
            service_id: 4,
            description: 'Software',
            unit_price: 150,
            cashPrice: 150,
            installmentPrice: 150,
          },
          { contractDate: draft.contractDate },
        ),
      },
      {
        key: 'prog-1',
        chipId: 'programming',
        serviceCategory: 'programming',
        productUnitId: 9,
        line: createServiceLine(
          {
            service_id: 5,
            description: 'Programming',
            unit_price: 100,
            cashPrice: 100,
            installmentPrice: 100,
          },
          { contractDate: draft.contractDate },
        ),
      },
      {
        key: 'user-1',
        serviceCategory: 'user_transfer',
        productUnitId: 9,
        line: createServiceLine(
          {
            service_id: 6,
            description: 'User transfer',
            unit_price: 50,
            cashPrice: 50,
            installmentPrice: 50,
          },
          { contractDate: draft.contractDate },
        ),
      },
      {
        key: 'install-1',
        chipId: 'installation',
        serviceCategory: 'installation',
        productUnitId: 9,
        line: createServiceLine(
          {
            service_id: 7,
            description: 'Installation',
            unit_price: 200,
            cashPrice: 200,
            installmentPrice: 200,
          },
          { contractDate: draft.contractDate },
        ),
      },
    ]

    const payload = buildServiceCheckout(draft, {
      contextBranchId: 1,
      maxInstallmentCount: 12,
      total: 500,
    })

    expect(payload.lines[0]).toMatchObject({
      product_unit_id: 9,
      serial_number: 'NEW-200',
      physical_serial: 'PHYSICAL-100',
      technician_id: undefined,
    })
    expect(payload.lines[1]).toMatchObject({
      sim_number: '01222222222',
      previous_sim_number: '01000000000',
      technician_id: undefined,
    })
    expect(payload.lines[2]).toMatchObject({
      username: 'gps.new',
      technician_id: undefined,
    })
    expect(payload.lines[3]).toMatchObject({
      technician_id: 7,
    })
  })

  it('supports per-service collection scope vs contract collection scope with accessories', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'catalog'
    draft.selectedCustomer = {
      id: 1,
      name: 'Test customer',
      phone: '01000000000',
      status: 'active',
    }
    draft.collectionScope = 'service'
    const feeLine = createServiceLine(
      {
        service_id: 8,
        description: 'Maintenance',
        unit_price: 400,
        cashPrice: 400,
        installmentPrice: 400,
      },
      { contractDate: draft.contractDate, paymentTerm: 'installment', minDownPercent: 10 },
    )
    feeLine.downPayment = 100
    feeLine.installmentAmount = 100
    draft.feeLines = [
      {
        key: 'maint-1',
        serviceId: 8,
        serviceCategory: 'maintenance',
        line: feeLine,
      },
    ]
    draft.accessoryCart = [
      {
        key: 'a-1',
        line_type: 'accessory',
        product_model_id: 1,
        name: 'Relay',
        quantity: 1,
        unit_price: 150,
      },
    ]

    expect(flowTotals(draft, true)).toEqual({
      subtotal: 550,
      fees: 0,
      paidNow: 250,
      remaining: 300,
    })

    const payload = buildMixedCatalogCheckout(draft, {
      contextBranchId: 1,
      warehouseId: 2,
      maxInstallmentCount: 12,
      total: 550,
    })

    expect(payload.collection_scope).toBe('service')
    expect(payload.payment_term).toBeUndefined()
    expect(payload.lines[0]).toMatchObject({
      line_type: 'service',
      payment_term: 'installment',
      installment_plan: {
        down_payment: 100,
        installment_amount: 100,
        installment_count: 3,
      },
    })
    expect(payload.lines[1]).toMatchObject({
      line_type: 'accessory',
      payment_term: 'cash',
      cash_schedule: 'immediate',
    })
  })
})

describe('detailsReady validation', () => {
  it('blocks new_device when quantity exceeds available stock', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'new_device'
    draft.quantity = 3
    draft.deviceLines = [
      createDeviceLine(3000, { id: 1 }, { contractDate: draft.contractDate, minDownPercent: 10 }),
      createDeviceLine(3000, { id: 2 }, { contractDate: draft.contractDate, minDownPercent: 10 }),
      createDeviceLine(3000, undefined, { contractDate: draft.contractDate, minDownPercent: 10 }),
    ]

    const errors = detailsReady(draft, {
      warehouseId: 1,
      minDownPercent: 10,
      maxInstallmentCount: 12,
      availableUnits: 2,
      allowNegativeInventory: false,
      units: [
        { id: 1, product_model_id: 1, imei: 'IMEI-1', state: 'available' },
        { id: 2, product_model_id: 1, imei: 'IMEI-2', state: 'available' },
      ],
    })

    expect(errors).toContain('الكمية أكبر من المتاح في المخزن')
  })

  it('does not require technician for non-install/uninstall catalog services, and validates software/programming/user_transfer', () => {
    const draft = emptyPosFlowDraft()
    draft.action = 'catalog'
    draft.selectedCustomerDevice = {
      id: 'unit:9',
      product_unit_id: 9,
      serial_number: 'OLD-100',
      sim_number: '01000000000',
      username: 'gps.old',
    }
    draft.feeLines = [
      {
        key: 'soft-1',
        serviceCategory: 'software',
        line: createServiceLine(
          {
            service_id: 4,
            description: 'Software',
            unit_price: 150,
            cashPrice: 150,
            installmentPrice: 150,
          },
          { contractDate: draft.contractDate },
        ),
      },
    ]

    const errorsMissingSerial = detailsReady(draft, {
      warehouseId: null,
      minDownPercent: 10,
      maxInstallmentCount: 12,
    })
    expect(errorsMissingSerial).not.toContain('اختار الفني')
    expect(errorsMissingSerial).toContain('اختر جهاز العميل وأدخل سيريالًا جديدًا مختلفًا عن الحالي')

    draft.newSoftwareSerial = 'NEW-200'
    const errorsValid = detailsReady(draft, {
      warehouseId: null,
      minDownPercent: 10,
      maxInstallmentCount: 12,
    })
    expect(errorsValid).toEqual([])
  })
})
