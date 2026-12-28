import { CheckoutPaymentSection } from '../components/pos/CheckoutPaymentSection'
import { useCheckoutPayment } from '../hooks/useCheckoutPayment'
import { Application, Calendar, Exchange, Fingerprint, SettingTwo, Tool, Toolkit, PeoplePlus } from '@icon-park/react'
import { useMemo, useState, useEffect, useRef, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type {
  AccessoryPackage,
  AccessoryWarehouseStock,
  Branch,
  CheckoutPayload,
  Customer,
  Distributor,
  Employee,
  GpsProduct,
  PaginatedResponse,
  ProductModel,
  SalesInvoice,
  SalesRep,
  Service,
  ServiceCategory,
  CustomerContractDevice,
} from '../api/types'
import {
  computeInstallmentCount,
  distributorLabel,
  type ApiPaginated,
  serviceContractPrintPath,
} from '../lib/sales'
import { resolveCustomerTransactionSource } from '../lib/posCustomerSource'
import { normalizeScannedDigits, normalizeScannedInput } from '../lib/scanner'
import { isGpsUsernameComplete } from '../lib/gpsUsername'
import { cashLineCheckoutFields, linePaidNow } from '../lib/cashSchedule'
import { catalogTermPrice, resolveGpsUnitPrice } from '../lib/gpsProductPricing'
import {
  accessoryLineTotal,
  COMBINER_CHIPS,
  deriveCombinerContractKind,
  newAccessoryLineKey,
  newFeeLineKey,
  normalizeAccessoryLines,
  normalizeFeeLineInstances,
  type CombinerAccessoryLine,
  type CombinerChipId,
  type FeeLineInstance,
} from '../lib/serviceCombiner'
import { Icon } from '../components/Icon'
import { MyContractsButton } from '../components/contracts/MyContractsButton'
import { CustomerCreateModal } from '../components/customers/CustomerCreateModal'
import { PosContractTypeTabs } from '../components/pos/PosContractTypeTabs'
import { PosSectionCard } from '../components/pos/PosSectionCard'
import { SalesPageShell } from '../components/SalesPageShell'
import {
  ServiceContractHeader,
  type TransactionSource,
} from '../components/services/ServiceContractHeader'
import {
  createServiceLine,
  lineInstallmentCount as serviceLineInstallmentCount,
  linePaidNow as serviceLinePaidNow,
  lineTotal as serviceLineTotal,
  ServiceLineCard,
  validateServiceLineCash,
  validateServiceLineInstallment,
} from '../components/services/ServiceLineCard'
import {
  createDeviceLine,
  lineInstallmentCount as deviceLineInstallmentCount,
  lineNetTotal,
  validateDeviceLine,
  DeviceLineCard,
  type DeviceLineDraft,
} from '../components/pos/DeviceLineCard'
import {
  applyContractDeviceIdentity,
  CustomerContractDevicePicker,
  identityFromCustomerDevice,
  type RegisterCustomerDevicePayload,
} from '../components/services/CustomerContractDevicePicker'
import { SearchableSelect } from '../components/SearchableSelect'
import {
  createDefaultServicePayment,
  ServicePaymentSection,
  validateServicePayment,
  type ServicePaymentState,
} from '../components/services/ServicePaymentSection'
import { posRequiredWrap, posSourceToggle } from '../components/pos/posFormStyles'
import { useProcedureDraft } from '../hooks/useProcedureDraft'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useAuthStore } from '../stores/authStore'
import { useOrgSettingsStore } from '../stores/orgSettingsStore'
import { isServiceContractDraftMeaningful } from '../lib/procedureDrafts'
import { PROCEDURE_DRAFT_IDS, useProcedureDraftStore } from '../stores/procedureDraftStore'
import {
  readServiceDraft,
  type ServiceContractDraft,
} from '../stores/salesDraftStore'
import { NumericInput } from '../components/ui/NumericInput'
import { UninstallDeviceHandoverModal } from '../components/UninstallDeviceHandoverModal'
import { canEditContract, isClosedContract } from '../lib/contractEdit'
import { hydrateServiceCombinerFromInvoice } from '../lib/hydrateServiceCombinerFromInvoice'


const CHIP_ICONS: Record<CombinerChipId, string> = {
  annual_renewal: 'event_repeat',
  uninstall: 'handyman',
  installation: 'home_repair_service',
  programming: 'memory',
  software: 'tune',
  reset_password: 'password',
  site_transfer: 'swap_horiz',
}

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
  return <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden="true">
    <PickerIcon theme={filled ? 'filled' : 'outline'} size={22} fill="currentColor" />
  </span>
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

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr)
  d.setDate(d.getDate() + days)
  return d.toISOString().split('T')[0]
}

function deviceCheckoutLine(
  line: DeviceLineDraft,
  kind: 'subscription_renewal',
  contractDate: string,
  maxInstallmentCount: number,
  collectionScope: 'contract' | 'service' = 'service',
): CheckoutPayload['lines'][number] {
  const renewalDate = line.renewalType === 'annual' ? addDays(contractDate, 365) : undefined
  const base = {
    line_type: 'device' as const,
    line_contract_kind: kind,
    description: 'تجديد اشتراك سنوي',
    unit_price: line.unitPrice,
    discount: line.discountAmount,
    product_unit_id: line.productUnitId,
    serial_number: line.serialNumber.trim() || undefined,
    sim_number: line.simNumber.trim() || undefined,
    username: line.username.trim() || undefined,
    payment_term: line.paymentTerm,
    technician_id: line.technician?.id,
    vehicle_type: line.vehicleType || undefined,
    vehicle_plate_letters: line.vehiclePlateLetters.trim() || undefined,
    vehicle_plate_numbers: line.vehiclePlateNumbers.trim() || undefined,
    chassis_number: line.chassisNumber.trim() || undefined,
    engine_number: line.engineNumber.trim() || undefined,
    renewal_type: 'annual' as const,
    subscription_renewal_date: renewalDate,
  }

  if (collectionScope === 'contract') {
    return base
  }

  if (line.paymentTerm === 'installment') {
    return {
      ...base,
      installment_plan: {
        installment_count: deviceLineInstallmentCount(line, maxInstallmentCount),
        installment_amount: line.installmentAmount,
        down_payment: line.downPayment,
        interval_type: line.intervalType,
        interval_days: line.intervalType === 'weekly' ? 7 : 30,
        first_due_date: line.firstDueDate,
      },
    }
  }

  return {
    ...base,
    ...cashLineCheckoutFields(line),
  }
}

export function ServiceCombinerPage({ editInvoiceId }: { editInvoiceId?: number } = {}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isEditMode = Boolean(editInvoiceId)
  const hydratedEditRef = useRef<number | null>(null)
  const contextBranchId = useAuthStore((s) => s.branchId)
  const salesSettings = useOrgSettingsStore((s) => s.sales)
  const minDownPercent = salesSettings?.min_down_payment_percent ?? 10
  const maxInstallmentCount = salesSettings?.max_installment_months ?? 24

  const user = useAuthStore((s) => s.user)
  const draftUserId = user?.id ?? null
  const serviceDraft = isEditMode ? null : readServiceDraft(draftUserId)

  const editInvoiceQuery = useQuery({
    queryKey: ['sales-invoice', 'combiner-edit', editInvoiceId],
    queryFn: async () => {
      const { data } = await api.get<SalesInvoice>(`/sales-invoices/${editInvoiceId}`, {
        params: {
          include:
            'customer,distributor,salesUser,branch,actionBranch,lines.productUnit,lines.technician,lines.service,lines.installmentPlan.items,lines.productModel,lines.accessoryPackage,paymentTransactions,sourceInvoice,installmentPlans.items',
        },
      })
      return data
    },
    enabled: isEditMode,
  })

  const [selectedChips, setSelectedChips] = useState<Set<CombinerChipId>>(
    () =>
      new Set(
        isEditMode
          ? []
          : (serviceDraft?.selectedChips ?? []).filter(
              (chip): chip is CombinerChipId => chip === 'annual_renewal',
            ),
      ),
  )
  const [transactionSource, setTransactionSource] = useState<TransactionSource>(
    () => serviceDraft?.transactionSource ?? 'branch',
  )
  const [branchSearch, setBranchSearch] = useState(() => serviceDraft?.branchSearch ?? '')
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(
    () => serviceDraft?.selectedBranch ?? null,
  )
  const [distributorSearch, setDistributorSearch] = useState(() => serviceDraft?.distributorSearch ?? '')
  const [selectedDistributor, setSelectedDistributor] = useState<Distributor | null>(
    () => serviceDraft?.selectedDistributor ?? null,
  )
  const [salesRepSearch, setSalesRepSearch] = useState(() => serviceDraft?.salesRepSearch ?? '')
  const [selectedSalesRep, setSelectedSalesRep] = useState<SalesRep | null>(
    () => serviceDraft?.selectedSalesRep ?? null,
  )
  const [customerSearch, setCustomerSearch] = useState(() => serviceDraft?.customerSearch ?? '')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    () => serviceDraft?.selectedCustomer ?? null,
  )
  const [contractDate, setContractDate] = useState(
    () => serviceDraft?.contractDate ?? new Date().toISOString().split('T')[0],
  )
  const [notes, setNotes] = useState(() => serviceDraft?.notes ?? '')
  const [selectedCustomerDevice, setSelectedCustomerDevice] =
    useState<CustomerContractDevice | null>(() => serviceDraft?.selectedCustomerDevice ?? null)
  const [manualDeviceEntry, setManualDeviceEntry] = useState(
    () => serviceDraft?.manualDeviceEntry ?? false,
  )
  const [registerOrigin, setRegisterOrigin] = useState<'legacy' | 'external'>('legacy')
  const [contractSerial, setContractSerial] = useState(() => serviceDraft?.contractSerial ?? '')
  const [contractSim, setContractSim] = useState(() => serviceDraft?.contractSim ?? '')
  const [contractUsername, setContractUsername] = useState(() => serviceDraft?.contractUsername ?? '')
  const [newServiceUsername, setNewServiceUsername] = useState(() => serviceDraft?.newServiceUsername ?? '')
  const [newSoftwareSerial, setNewSoftwareSerial] = useState(() => serviceDraft?.newSoftwareSerial ?? '')
  const [newProgrammingSim, setNewProgrammingSim] = useState(() => serviceDraft?.newProgrammingSim ?? '')
  const [renewalLine, setRenewalLine] = useState<DeviceLineDraft | null>(
    () => serviceDraft?.renewalLine ?? null,
  )
  const [feeLines, setFeeLines] = useState<FeeLineInstance[]>(() =>
    normalizeFeeLineInstances(serviceDraft?.feeLines),
  )
  const [accessoryLines, setAccessoryLines] = useState<CombinerAccessoryLine[]>(() =>
    normalizeAccessoryLines(serviceDraft?.accessoryLines),
  )
  const warehouseId = useAuthStore((s) => s.warehouseId)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')
  const [lastInvoice, setLastInvoice] = useState<SalesInvoice | null>(null)
  const [uninstallInvoice, setUninstallInvoice] = useState<SalesInvoice | null>(null)
  const [lastInstallmentSale, setLastInstallmentSale] = useState(false)
  const checkoutPayment = useCheckoutPayment(serviceDraft)
  const {
    checkoutPaymentMethod, setCheckoutPaymentMethod,
    checkoutAccountId, setCheckoutAccountId,
    checkoutSenderNumber, setCheckoutSenderNumber,
  } = checkoutPayment

  const [distributorBalanceAmount, setDistributorBalanceAmount] = useState(
    () => serviceDraft?.distributorBalanceAmount ?? 0,
  )
  const [collectionScope, setCollectionScope] = useState<'contract' | 'service'>(
    () => serviceDraft?.collectionScope ?? 'contract',
  )
  const [contractPayment, setContractPayment] = useState<ServicePaymentState>(
    () => serviceDraft?.contractPayment ?? createDefaultServicePayment(0, minDownPercent),
  )
  const [feeTechnician, setFeeTechnician] = useState<Employee | null>(
    () => serviceDraft?.feeTechnician ?? null,
  )
  const [technicianSearch, setTechnicianSearch] = useState(() => serviceDraft?.technicianSearch ?? '')
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)

  useEffect(() => {
    const invoice = editInvoiceQuery.data
    if (!invoice || !editInvoiceId) return
    if (hydratedEditRef.current === editInvoiceId) return
    hydratedEditRef.current = editInvoiceId

    const date = invoice.invoice_date?.slice(0, 10) || new Date().toISOString().split('T')[0]
    setContractDate(date)
    setNotes(invoice.notes ?? '')
    if (invoice.customer) {
      setSelectedCustomer(invoice.customer)
      setCustomerSearch(invoice.customer.name)
    }
    if (invoice.sales_user) {
      setTransactionSource('sales')
      setSelectedSalesRep({
        id: invoice.sales_user.id,
        name: invoice.sales_user.name,
        branch_id: invoice.sales_user.branch_id ?? invoice.branch_id ?? null,
      } as SalesRep)
      setSalesRepSearch(invoice.sales_user.name)
    } else if (invoice.distributor) {
      setTransactionSource('distributor')
      setSelectedDistributor(invoice.distributor)
      setDistributorSearch(invoice.distributor.name_ar || invoice.distributor.name || '')
    } else if (invoice.branch) {
      setTransactionSource('branch')
      setSelectedBranch(invoice.branch)
      setBranchSearch(invoice.branch.name_ar || invoice.branch.name || '')
    }

    const hydrated = hydrateServiceCombinerFromInvoice(invoice, minDownPercent)
    setSelectedChips(new Set(hydrated.selectedChips))
    setRenewalLine(hydrated.renewalLine)
    setFeeLines(hydrated.feeLines)
    setAccessoryLines(hydrated.accessoryLines)
    setContractSerial(hydrated.contractSerial)
    setContractSim(hydrated.contractSim)
    setContractUsername(hydrated.contractUsername)
    setSelectedCustomerDevice(hydrated.selectedCustomerDevice)
    setManualDeviceEntry(!hydrated.selectedCustomerDevice?.product_unit_id && Boolean(hydrated.contractSerial))
    setFeeTechnician(hydrated.feeTechnician)
    if (hydrated.feeTechnician) setTechnicianSearch(hydrated.feeTechnician.name)
    setCollectionScope(hydrated.collectionScope)
    setContractPayment(
      createDefaultServicePayment(Number(invoice.total ?? 0), minDownPercent),
    )
    const checkoutPaymentTx = invoice.payment_transactions?.find(
      (payment) =>
        payment.status === 'active' &&
        !payment.installment_item_id &&
        ['down_payment', 'pos_cash', 'transportation_fee'].includes(payment.payment_source ?? ''),
    )
    if (checkoutPaymentTx) {
      setCheckoutPaymentMethod(checkoutPaymentTx.payment_method ?? 'cash')
      setCheckoutAccountId(checkoutPaymentTx.collection_payment_account_id ?? '')
      setCheckoutSenderNumber(checkoutPaymentTx.sender_transfer_number ?? '')
    }
  }, [editInvoiceQuery.data, editInvoiceId, minDownPercent, setCheckoutPaymentMethod, setCheckoutAccountId, setCheckoutSenderNumber])


  const serviceDraftSnapshot = useMemo<ServiceContractDraft>(
    () => ({
      selectedChips: Array.from(selectedChips),
      transactionSource,
      branchSearch,
      selectedBranch,
      distributorSearch,
      selectedDistributor,
      salesRepSearch,
      selectedSalesRep,
      customerSearch,
      selectedCustomer,
      contractDate,
      notes,
      selectedCustomerDevice,
      manualDeviceEntry,
      contractSerial,
      contractSim,
      contractUsername,
      newServiceUsername,
      newSoftwareSerial,
      newProgrammingSim,
      renewalLine,
      feeLines,
      accessoryLines,
      distributorBalanceAmount,
      checkoutPaymentMethod,
      checkoutAccountId,
      checkoutSenderNumber,
      collectionScope,
      contractPayment,
      feeTechnician,
      technicianSearch,
    }),
    [
      selectedChips,
      transactionSource,
      branchSearch,
      selectedBranch,
      distributorSearch,
      selectedDistributor,
      salesRepSearch,
      selectedSalesRep,
      customerSearch,
      selectedCustomer,
      contractDate,
      notes,
      selectedCustomerDevice,
      manualDeviceEntry,
      contractSerial,
      contractSim,
      contractUsername,
      newServiceUsername,
      newSoftwareSerial,
      newProgrammingSim,
      renewalLine,
      feeLines,
      accessoryLines,
      distributorBalanceAmount,
      checkoutPaymentMethod,
      checkoutAccountId,
      checkoutSenderNumber,
      collectionScope,
      contractPayment,
      feeTechnician,
      technicianSearch,
    ],
  )

  useProcedureDraft({
    id: PROCEDURE_DRAFT_IDS.posService,
    userId: isEditMode ? null : draftUserId,
    titleAr: 'تعاقد خدمات',
    resumePath: '/pos/services',
    snapshot: serviceDraftSnapshot,
    isMeaningful: !isEditMode && isServiceContractDraftMeaningful(serviceDraftSnapshot),
  })

  const resetServiceForm = () => {
    setSelectedChips(new Set())
    setTransactionSource('branch')
    setBranchSearch('')
    setSelectedBranch(null)
    setDistributorSearch('')
    setSelectedDistributor(null)
    setSalesRepSearch('')
    setSelectedSalesRep(null)
    setCustomerSearch('')
    setSelectedCustomer(null)
    setContractDate(new Date().toISOString().split('T')[0])
    setNotes('')
    setSelectedCustomerDevice(null)
    setManualDeviceEntry(false)
    setContractSerial('')
    setContractSim('')
    setContractUsername('')
    setNewServiceUsername('')
    setNewSoftwareSerial('')
    setNewProgrammingSim('')
    setRenewalLine(null)
    setFeeLines([])
    setAccessoryLines([])
    setSubmitAttempted(false)
    setSuccessMsg('')
    setLastInvoice(null)
    setUninstallInvoice(null)
    setLastInstallmentSale(false)
    setDistributorBalanceAmount(0)
    setCheckoutPaymentMethod('cash')
    setCheckoutAccountId('')
    setCheckoutSenderNumber('')
    setCollectionScope('contract')
    setContractPayment(createDefaultServicePayment(0, minDownPercent))
    setFeeTechnician(null)
    setTechnicianSearch('')
    useProcedureDraftStore.getState().clearDraft(PROCEDURE_DRAFT_IDS.posService, draftUserId)
  }

  const debouncedDistributorSearch = useDebouncedValue(distributorSearch, 300)
  const debouncedCustomerSearch = useDebouncedValue(customerSearch, 300)
  const debouncedSalesRepSearch = useDebouncedValue(salesRepSearch, 300)

  const resolvedBranchId =
    transactionSource === 'branch'
      ? (selectedBranch?.id ?? contextBranchId ?? '')
      : transactionSource === 'distributor'
        ? (selectedDistributor?.branch_id ?? '')
        : (selectedSalesRep?.branch_id ?? contextBranchId ?? '')

  const resetContractDevice = () => {
    setSelectedCustomerDevice(null)
    setManualDeviceEntry(false)
    setContractSerial('')
    setContractSim('')
    setContractUsername('')
    setNewServiceUsername('')
    setNewSoftwareSerial('')
    setNewProgrammingSim('')
  }

  const handleCustomerChange = (customer: Customer | null) => {
    setSelectedCustomer(customer)
    setDistributorBalanceAmount(0)
    setCheckoutPaymentMethod('cash')
    setCheckoutAccountId('')
    setCheckoutSenderNumber('')
    resetContractDevice()

    if (!customer) {
      setSelectedBranch(null)
      setSelectedDistributor(null)
      setSelectedSalesRep(null)
      setBranchSearch('')
      setDistributorSearch('')
      setSalesRepSearch('')
      setTransactionSource('distributor')
      return
    }

    const applyResolved = (resolvedCustomer: Customer) => {
      const resolved = resolveCustomerTransactionSource(resolvedCustomer)
      setTransactionSource(resolved.source)
      setSelectedBranch(resolved.branch)
      setSelectedDistributor(resolved.distributor)
      setSelectedSalesRep(resolved.salesRep)
      setBranchSearch(resolved.branchSearch)
      setDistributorSearch(resolved.distributorSearch)
      setSalesRepSearch(resolved.salesRepSearch)
    }

    const needsDetail =
      (customer.sales_user_id && !customer.sales_user) ||
      (customer.distributor_id && !customer.distributor) ||
      (customer.branch_id && !customer.branch)

    if (needsDetail) {
      api
        .get<Customer>(`/customers/${customer.id}`, {
          params: { include: 'salesUser,branch,distributor' },
        })
        .then(({ data }) => {
          setSelectedCustomer(data)
          applyResolved(data)
        })
        .catch(() => applyResolved(customer))
      return
    }

    applyResolved(customer)
  }

  const handleTransactionSourceChange = (source: TransactionSource) => {
    setTransactionSource(source)
    setSelectedBranch(null)
    setSelectedDistributor(null)
    setSelectedSalesRep(null)
    setBranchSearch('')
    setDistributorSearch('')
    setSalesRepSearch('')
  }

  const branchesQuery = useQuery({
    queryKey: ['branches', 'service-combiner'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 100, 'filter[is_active]': 1 },
      })
      return data.data
    },
  })

  const filteredBranches = useMemo(() => {
    const q = branchSearch.trim().toLowerCase()
    const branches = branchesQuery.data ?? []
    if (!q) return branches
    return branches.filter((b) => {
      const name = (b.name_ar || b.name || '').toLowerCase()
      const code = (b.code || '').toLowerCase()
      return name.includes(q) || code.includes(q)
    })
  }, [branchesQuery.data, branchSearch])

  const distributorsQuery = useQuery({
    queryKey: ['distributors', 'service-combiner', debouncedDistributorSearch],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 50,
        'filter[status]': 'active',
      }
      const q = debouncedDistributorSearch.trim()
      if (q) {
        if (/^\d+$/.test(q)) params['filter[code]'] = q
        else params['filter[name]'] = q
      }
      const { data } = await api.get<PaginatedResponse<Distributor>>('/distributors', { params })
      return data.data
    },
    enabled: transactionSource === 'distributor',
  })

  const customersQuery = useQuery({
    queryKey: ['customers', 'service-combiner', debouncedCustomerSearch],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 50,
        'filter[status]': 'active',
        include: 'salesUser,branch,distributor',
      }
      const q = debouncedCustomerSearch.trim()
      if (q) {
        if (/^01\d{8,9}$/.test(q.replace(/\s/g, ''))) {
          params['filter[phone]'] = q.replace(/\s/g, '')
        } else {
          params['filter[name]'] = q
        }
      }
      const { data } = await api.get<PaginatedResponse<Customer>>('/customers', { params })
      return data.data
    },
  })

  const customerDevicesQuery = useQuery({
    queryKey: ['customers', selectedCustomer?.id, 'devices'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CustomerContractDevice[] }>(
        `/customers/${selectedCustomer!.id}/devices`,
      )
      return data.data ?? []
    },
    enabled: Boolean(selectedCustomer?.id),
  })

  const salesRepsQuery = useQuery({
    queryKey: ['sales-reps', 'service-combiner', debouncedSalesRepSearch],
    queryFn: async () => {
      const params: Record<string, string> = {}
      const q = debouncedSalesRepSearch.trim()
      if (q) params.search = q
      const { data } = await api.get<{ data: SalesRep[] }>('/sales-reps', { params })
      return data.data
    },
    enabled: transactionSource === 'sales',
  })

  const servicesQuery = useQuery({
    queryKey: ['services', 'service-combiner'],
    queryFn: async () => {
      const { data } = await api.get<ApiPaginated<Service>>('/services', {
        params: { per_page: 100, 'filter[is_active]': '1' },
      })
      return data
    },
  })

  const productQuery = useQuery({
    queryKey: ['gps-product'],
    queryFn: async () => {
      const { data } = await api.get<GpsProduct>('/gps-product')
      return data
    },
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'service-combiner'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 100, 'filter[status]': 'active' },
      })
      return data.data
    },
  })

  const accessoriesQuery = useQuery({
    queryKey: ['accessories', 'combiner'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ProductModel>>('/accessories', {
        params: { per_page: 100, 'filter[is_active]': 1 },
      })
      return data.data
    },
  })

  const packagesQuery = useQuery({
    queryKey: ['accessory-packages', 'combiner'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<AccessoryPackage>>('/accessory-packages', {
        params: { per_page: 100, 'filter[is_active]': 1, include: 'items.productModel' },
      })
      return data.data
    },
  })

  const accessoryStocksQuery = useQuery({
    queryKey: ['accessories', 'stocks', warehouseId],
    enabled: warehouseId != null,
    queryFn: async () => {
      const { data } = await api.get<{ data: AccessoryWarehouseStock[] }>('/accessories/stocks', {
        params: { warehouse_id: warehouseId },
      })
      return data.data
    },
  })

  const stockByProduct = useMemo(() => {
    const map = new Map<number, number>()
    for (const row of accessoryStocksQuery.data ?? []) {
      map.set(row.product_model_id, row.available ?? Math.max(0, row.quantity - row.reserved))
    }
    return map
  }, [accessoryStocksQuery.data])

  const catalogServices = servicesQuery.data?.data ?? []
  const pickerServices = catalogServices.filter((service) => !isOwnershipTransferCatalogService(service))
  const product = productQuery.data
  const filteredTechnicians = useMemo(() => {
    const employees = employeesQuery.data ?? []
    const q = technicianSearch.trim().toLowerCase()
    if (!q) return employees
    return employees.filter((employee) => employee.name.toLowerCase().includes(q))
  }, [employeesQuery.data, technicianSearch])
  const annualRenewalPrice = Number(product?.annual_renewal_price ?? 0)

  const appendFeeLine = (service: Service) => {
    if (feeLines.some((item) => (item.serviceId ?? item.line.service_id) === service.id)) return false
    const term = collectionScope === 'contract' ? contractPayment.paymentTerm : 'cash'
    const line = createServiceLine(
      {
        service_id: service.id,
        description: service.name_ar || service.name,
        unit_price: catalogTermPrice(
          Number(service.cash_price ?? service.default_price),
          Number(service.installment_price ?? service.default_price),
          term,
        ),
        cashPrice: Number(service.cash_price ?? service.default_price),
        installmentPrice: Number(service.installment_price ?? service.default_price),
      },
      { contractDate, minDownPercent, paymentTerm: term },
    )
    setFeeLines((prev) => [
      ...prev,
      {
        key: newFeeLineKey(),
        serviceId: service.id,
        serviceCategory: service.category,
        line: {
          ...line,
          paymentTerm: term,
          unit_price: catalogTermPrice(line.cashPrice, line.installmentPrice, term),
        },
      },
    ])
    return true
  }

  const toggleCatalogService = (service: Service) => {
    const existing = feeLines.find(
      (item) => (item.serviceId ?? item.line.service_id) === service.id,
    )
    if (existing) {
      removeFeeLine(existing.key)
      return
    }
    appendFeeLine(service)
  }

  const addAccessoryProduct = (productModel: ProductModel) => {
    const sell = Number(productModel.sell_price ?? 0)
    const name = productModel.name_ar || productModel.name
    const term = collectionScope === 'contract' ? contractPayment.paymentTerm : 'cash'
    setAccessoryLines((prev) => {
      const existing = prev.find(
        (item) => item.line_type === 'accessory' && item.product_model_id === productModel.id,
      )
      if (existing) {
        return prev.map((item) => {
          if (item.key !== existing.key) return item
          const quantity = item.quantity + 1
          const lineTotal = item.unitSellPrice * quantity
          return {
            ...item,
            quantity,
            line: { ...item.line, unit_price: lineTotal, cashPrice: lineTotal, installmentPrice: lineTotal },
          }
        })
      }
      const line = createServiceLine(
        {
          description: name,
          unit_price: sell,
          cashPrice: sell,
          installmentPrice: sell,
        },
        { contractDate, minDownPercent, paymentTerm: term },
      )
      return [
        ...prev,
        {
          key: newAccessoryLineKey('acc', productModel.id),
          line_type: 'accessory',
          product_model_id: productModel.id,
          name,
          quantity: 1,
          unitSellPrice: sell,
          line,
        },
      ]
    })
  }

  const addAccessoryPackage = (pkg: AccessoryPackage) => {
    const sell = Number(pkg.sell_price ?? 0)
    const term = collectionScope === 'contract' ? contractPayment.paymentTerm : 'cash'
    setAccessoryLines((prev) => {
      const existing = prev.find(
        (item) => item.line_type === 'package' && item.accessory_package_id === pkg.id,
      )
      if (existing) {
        return prev.map((item) => {
          if (item.key !== existing.key) return item
          const quantity = item.quantity + 1
          const lineTotal = item.unitSellPrice * quantity
          return {
            ...item,
            quantity,
            line: { ...item.line, unit_price: lineTotal, cashPrice: lineTotal, installmentPrice: lineTotal },
          }
        })
      }
      const line = createServiceLine(
        {
          description: pkg.name_ar,
          unit_price: sell,
          cashPrice: sell,
          installmentPrice: sell,
        },
        { contractDate, minDownPercent, paymentTerm: term },
      )
      return [
        ...prev,
        {
          key: newAccessoryLineKey('pkg', pkg.id),
          line_type: 'package',
          accessory_package_id: pkg.id,
          name: pkg.name_ar,
          quantity: 1,
          unitSellPrice: sell,
          line,
        },
      ]
    })
  }

  const updateAccessoryQuantity = (key: string, quantity: number) => {
    const nextQty = Math.max(1, quantity)
    setAccessoryLines((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item
        const lineTotal = item.unitSellPrice * nextQty
        return {
          ...item,
          quantity: nextQty,
          line: { ...item.line, unit_price: lineTotal, cashPrice: lineTotal, installmentPrice: lineTotal },
        }
      }),
    )
  }

  const customerDevices = customerDevicesQuery.data ?? []
  const showDeviceIdentityFields = true
  const listedDeviceSelected =
    Boolean(selectedCustomerDevice?.product_unit_id) && !manualDeviceEntry

  const currentDeviceIdentity = () => {
    if (selectedCustomerDevice && !manualDeviceEntry) {
      return {
        ...identityFromCustomerDevice(selectedCustomerDevice),
        serialNumber: contractSerial,
        username: contractUsername,
      }
    }
    if (manualDeviceEntry) {
      return {
        productUnitId: undefined,
        serialNumber: contractSerial,
        physicalSerial: contractSerial,
        simNumber: contractSim,
        username: contractUsername,
      }
    }
    return {
      productUnitId: undefined,
      serialNumber: '',
      physicalSerial: '',
      simNumber: '',
      username: '',
    }
  }

  const applyIdentityToDeviceLines = (
    identity: Parameters<typeof applyContractDeviceIdentity>[1],
  ) => {
    setRenewalLine((line) => (line ? applyContractDeviceIdentity(line, identity) : line))
  }

  const handleSelectCustomerDevice = (device: CustomerContractDevice) => {
    const identity = identityFromCustomerDevice(device)
    setSelectedCustomerDevice(device)
    setNewServiceUsername('')
    setNewSoftwareSerial('')
    setNewProgrammingSim('')
    setManualDeviceEntry(false)
    setContractSerial(identity.serialNumber)
    setContractSim(identity.simNumber)
    setContractUsername(identity.username)
    applyIdentityToDeviceLines(identity)
  }

  const handleManualDevice = () => {
    setSelectedCustomerDevice(null)
    setManualDeviceEntry(true)
    setNewServiceUsername('')
    setNewSoftwareSerial('')
    setNewProgrammingSim('')
    applyIdentityToDeviceLines({
      productUnitId: undefined,
      serialNumber: contractSerial,
      simNumber: contractSim,
      username: contractUsername,
    })
  }

  const registerDeviceMutation = useMutation({
    mutationFn: async (payload: RegisterCustomerDevicePayload) => {
      if (!selectedCustomer) throw new Error('العميل مطلوب')
      const { data } = await api.post<{ data: CustomerContractDevice }>(
        `/customers/${selectedCustomer.id}/devices`,
        payload,
      )
      return data.data
    },
    onSuccess: (device) => {
      queryClient.invalidateQueries({ queryKey: ['customers', selectedCustomer?.id, 'devices'] })
      handleSelectCustomerDevice(device)
    },
  })

  const currentIdentityPatch = (patch: {
    serialNumber?: string
    simNumber?: string
    username?: string
  }) => ({
    productUnitId:
      selectedCustomerDevice && !manualDeviceEntry
        ? selectedCustomerDevice.product_unit_id ?? undefined
        : undefined,
    serialNumber: patch.serialNumber ?? contractSerial,
    simNumber: patch.simNumber ?? contractSim,
    username: patch.username ?? contractUsername,
  })

  const handleContractSerialChange = (value: string) => {
    setContractSerial(value)
    applyIdentityToDeviceLines(currentIdentityPatch({ serialNumber: value }))
  }

  const handleContractSimChange = (value: string) => {
    setContractSim(value)
    applyIdentityToDeviceLines(currentIdentityPatch({ simNumber: value }))
  }

  const handleContractUsernameChange = (value: string) => {
    setContractUsername(value)
    applyIdentityToDeviceLines(currentIdentityPatch({ username: value }))
  }

  useEffect(() => {
    if (!selectedCustomer?.id || !customerDevicesQuery.isSuccess) return
    if (customerDevicesQuery.data.length === 0) {
      setSelectedCustomerDevice(null)
    }
  }, [selectedCustomer?.id, customerDevicesQuery.isSuccess, customerDevicesQuery.data])

  const toggleChip = (id: CombinerChipId) => {
    setSelectedChips((prev) => {
      const next = new Set(prev)
      const enabling = !next.has(id)
      if (enabling) next.add(id)
      else next.delete(id)

      if (id === 'annual_renewal') {
        if (enabling) {
          const price = product
            ? resolveGpsUnitPrice(product, {
                contractKind: 'subscription_renewal',
                paymentTerm: collectionScope === 'contract' ? contractPayment.paymentTerm : 'cash',
                renewalType: 'annual',
              })
            : annualRenewalPrice
          setRenewalLine(
            applyContractDeviceIdentity(
              createDeviceLine(price, undefined, { contractDate, minDownPercent, defaultPaymentTerm: 'cash' }),
              currentDeviceIdentity(),
            ),
          )
        } else {
          setRenewalLine(null)
        }
      }


      return next
    })
  }

  const removeFeeLine = (key: string) => {
    setFeeLines((prev) => prev.filter((item) => item.key !== key))
  }

  const activeFeeLines = feeLines.map((item) => item.line)

  const devicesSubtotal =
    renewalLine && selectedChips.has('annual_renewal') ? lineNetTotal(renewalLine) : 0
  const feesSubtotal = activeFeeLines.reduce((sum, line) => sum + serviceLineTotal(line), 0)
  const accessoriesSubtotal = accessoryLines.reduce((sum, item) => sum + accessoryLineTotal(item), 0)
  const total = devicesSubtotal + feesSubtotal + accessoriesSubtotal

  const paidNow =
    collectionScope === 'contract'
      ? contractPayment.paymentTerm === 'cash'
        ? total
        : Math.min(total, Math.max(0, contractPayment.downPayment))
      : (renewalLine && selectedChips.has('annual_renewal')
          ? linePaidNow(
              renewalLine.paymentTerm,
              renewalLine.cashSchedule,
              lineNetTotal(renewalLine),
              renewalLine.downPayment,
            )
          : 0) +
        activeFeeLines.reduce((sum, line) => sum + serviceLinePaidNow(line), 0) +
        accessoryLines.reduce((sum, item) => sum + serviceLinePaidNow(item.line), 0)

  const balanceDue = Math.max(0, total - paidNow)

  const customerDistributorQuery = useQuery({
    queryKey: ['customer', selectedCustomer?.id, 'distributor-profile-combiner'],
    queryFn: async () => {
      const { data } = await api.get<Customer>(`/customers/${selectedCustomer!.id}`, {
        params: { include: 'distributorProfile' },
      })
      return data.distributor_profile ?? null
    },
    enabled: Boolean(selectedCustomer?.id),
  })

  const customerDistributorProfile =
    selectedCustomer?.distributor_profile ?? customerDistributorQuery.data ?? null
  const distributorBalanceAvailable = Number(customerDistributorProfile?.commission_balance ?? 0)
  const maxDistributorBalanceUse = Math.min(distributorBalanceAvailable, paidNow)

  const applyContractTerm = (term: ServicePaymentState['paymentTerm']) => {
    if (renewalLine) {
      setRenewalLine({
        ...renewalLine,
        paymentTerm: term,
        unitPrice: annualRenewalPrice,
      })
    }
    setFeeLines((prev) =>
      prev.map((item) => ({
        ...item,
        line: {
          ...item.line,
          paymentTerm: term,
          unit_price: catalogTermPrice(item.line.cashPrice, item.line.installmentPrice, term),
        },
      })),
    )
    setAccessoryLines((prev) =>
      prev.map((item) => {
        const lineTotal = item.unitSellPrice * item.quantity
        return {
          ...item,
          line: {
            ...item.line,
            paymentTerm: term,
            unit_price: lineTotal,
            cashPrice: lineTotal,
            installmentPrice: lineTotal,
          },
        }
      }),
    )
  }

  const handleCollectionScopeChange = (scope: 'contract' | 'service') => {
    setCollectionScope(scope)
    if (scope === 'contract') {
      applyContractTerm(contractPayment.paymentTerm)
    }
  }

  const handleContractPaymentChange = (patch: Partial<ServicePaymentState>) => {
    setContractPayment((prev) => ({ ...prev, ...patch }))
    if (patch.paymentTerm) {
      applyContractTerm(patch.paymentTerm)
    }
  }

  const skipLinePayment = collectionScope === 'contract'

  const sourceReady =
    transactionSource === 'branch'
      ? Boolean(selectedBranch)
      : transactionSource === 'distributor'
        ? Boolean(selectedDistributor)
        : Boolean(selectedSalesRep)

  const hasContractDevice = listedDeviceSelected || manualDeviceEntry
  const contractDeviceReady =
    !hasContractDevice ||
    (Boolean(contractSerial.trim()) &&
      Boolean(contractSim.trim()) &&
      Boolean(contractUsername.trim()))
  const feeLineCategory = (item: FeeLineInstance): ServiceCategory | undefined =>
    item.serviceCategory ??
    catalogServices.find(
      (service) => service.id === (item.serviceId ?? item.line.service_id),
    )?.category ??
    item.chipId
  const userTransferSelected = feeLines.some((item) => feeLineCategory(item) === 'user_transfer')
  const userTransferValid = !userTransferSelected || (
    listedDeviceSelected && isGpsUsernameComplete(newServiceUsername) &&
    newServiceUsername.trim() !== identityFromCustomerDevice(selectedCustomerDevice!).username
  )
  const softwareSelected = feeLines.some((item) => feeLineCategory(item) === 'software')
  const softwareValid = !softwareSelected || (
    listedDeviceSelected && Boolean(newSoftwareSerial.trim()) &&
    newSoftwareSerial.trim() !== identityFromCustomerDevice(selectedCustomerDevice!).serialNumber
  )
  const programmingSelected = feeLines.some((item) => feeLineCategory(item) === 'programming')
  const programmingValid = !programmingSelected || (
    listedDeviceSelected && Boolean(newProgrammingSim.trim()) &&
    newProgrammingSim.trim() !== identityFromCustomerDevice(selectedCustomerDevice!).simNumber
  )
  const needsFeeTechnician = feeLines.some((item) => ['uninstall', 'installation'].includes(feeLineCategory(item) ?? ''))
  const hasSelectedServices = selectedChips.size > 0 || feeLines.length > 0

  const renewalValid =
    !selectedChips.has('annual_renewal') ||
    (Boolean(renewalLine) &&
      validateDeviceLine(renewalLine!, minDownPercent, maxInstallmentCount, {
        requireTechnician: false,
        skipPayment: skipLinePayment,
      }).valid)

  const feesValid = feeLines.every(
    (item) =>
      (skipLinePayment ||
        (validateServiceLineInstallment(item.line, minDownPercent, maxInstallmentCount).valid &&
          validateServiceLineCash(item.line, maxInstallmentCount).valid)) &&
      item.line.description.trim() &&
      item.line.unit_price > 0,
  )

  const accessoriesValid = accessoryLines.every(
    (item) =>
      item.quantity >= 1 &&
      item.unitSellPrice > 0 &&
      (skipLinePayment ||
        (validateServiceLineInstallment(item.line, minDownPercent, maxInstallmentCount).valid &&
          validateServiceLineCash(item.line, maxInstallmentCount).valid)),
  )

  const accessoriesNeedWarehouse = accessoryLines.length > 0 && warehouseId == null

  const contractPaymentValid =
    collectionScope !== 'contract' ||
    !hasSelectedServices ||
    validateServicePayment(contractPayment, total, minDownPercent, maxInstallmentCount).valid

  const missingFeeService =
    servicesQuery.isSuccess &&
    feeLines.some(
      (item) =>
        !catalogServices.some(
          (service) => service.id === (item.serviceId ?? item.line.service_id),
        ),
    )

  const needsCheckoutPayment = !isEditMode && paidNow - distributorBalanceAmount > 0.009
  const checkoutPaymentError = checkoutPayment.paymentError(needsCheckoutPayment)

  const canSubmit =
    Boolean(selectedCustomer) &&
    sourceReady &&
    hasSelectedServices &&
    total > 0 &&
    contractDeviceReady &&
    userTransferValid &&
    softwareValid &&
    programmingValid &&
    renewalValid &&
    feesValid &&
    accessoriesValid &&
    !accessoriesNeedWarehouse &&
    contractPaymentValid &&
    !checkoutPaymentError &&
    !missingFeeService &&
    (!needsFeeTechnician || Boolean(feeTechnician))

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCustomer) throw new Error('العميل مطلوب')
      if (checkoutPaymentError) throw new Error(checkoutPaymentError)

      const lines: CheckoutPayload['lines'] = []
      if (selectedChips.has('annual_renewal') && renewalLine) {
        lines.push(
          deviceCheckoutLine(
            renewalLine,
            'subscription_renewal',
            contractDate,
            maxInstallmentCount,
            collectionScope,
          ),
        )
      }
      for (const item of feeLines) {
        const line = item.line
        const identity = currentDeviceIdentity()
        const category = feeLineCategory(item)
        const serialNumber =
          category === 'software' ? newSoftwareSerial : identity.serialNumber
        const simNumber =
          category === 'programming' ? newProgrammingSim : identity.simNumber
        const base = {
          line_type: 'service' as const,
          service_id: line.service_id,
          description: line.description,
          unit_price: line.unit_price,
          technician_id: ['uninstall', 'installation'].includes(category ?? '') ? feeTechnician?.id : undefined,
          product_unit_id: identity.productUnitId,
          serial_number: serialNumber.trim() || undefined,
          physical_serial: identity.physicalSerial?.trim() || undefined,
          sim_number: simNumber.trim() || undefined,
          previous_sim_number:
            category === 'programming'
              ? identity.simNumber.trim() || undefined
              : undefined,
          username: (category === 'user_transfer' ? newServiceUsername : identity.username).trim() || undefined,
          payment_term: collectionScope === 'contract' ? contractPayment.paymentTerm : line.paymentTerm,
        }
        if (collectionScope === 'contract') {
          lines.push(base)
          continue
        }
        if (line.paymentTerm === 'installment') {
          lines.push({
            ...base,
            installment_plan: {
              down_payment: line.downPayment,
              installment_amount: line.installmentAmount,
              installment_count: serviceLineInstallmentCount(line, maxInstallmentCount),
              interval_type: line.intervalType,
              interval_days: line.intervalType === 'weekly' ? 7 : 30,
              first_due_date: line.firstDueDate,
            },
          })
        } else {
          lines.push({
            ...base,
            ...cashLineCheckoutFields(line),
          })
        }
      }

      for (const item of accessoryLines) {
        const paymentLine = item.line
        const base = {
          line_type: item.line_type,
          product_model_id: item.product_model_id,
          accessory_package_id: item.accessory_package_id,
          description: item.name,
          quantity: item.quantity,
          unit_price: item.unitSellPrice,
          payment_term: collectionScope === 'contract' ? contractPayment.paymentTerm : paymentLine.paymentTerm,
        }
        if (collectionScope === 'contract') {
          lines.push(base)
          continue
        }
        if (paymentLine.paymentTerm === 'installment') {
          lines.push({
            ...base,
            installment_plan: {
              down_payment: paymentLine.downPayment,
              installment_amount: paymentLine.installmentAmount,
              installment_count: serviceLineInstallmentCount(paymentLine, maxInstallmentCount),
              interval_type: paymentLine.intervalType,
              interval_days: paymentLine.intervalType === 'weekly' ? 7 : 30,
              first_due_date: paymentLine.firstDueDate,
            },
          })
        } else {
          lines.push({
            ...base,
            ...cashLineCheckoutFields(paymentLine),
          })
        }
      }

      const payload: CheckoutPayload = {
        customer_id: selectedCustomer.id,
        branch_id: resolvedBranchId ? Number(resolvedBranchId) : undefined,
        warehouse_id: accessoryLines.length > 0 && warehouseId != null ? warehouseId : undefined,
        contract_kind: deriveCombinerContractKind(selectedChips, feeLines.length > 0),
        invoice_date: contractDate,
        notes: notes.trim() || undefined,
        collection_scope: collectionScope,
        ...checkoutPayment.paymentPayload(needsCheckoutPayment),
        lines,
      }

      if (collectionScope === 'contract') {
        payload.payment_term = contractPayment.paymentTerm
        if (contractPayment.paymentTerm === 'installment') {
          payload.installment_plan = {
            down_payment: contractPayment.downPayment,
            installment_amount: contractPayment.installmentAmount,
            installment_count: computeInstallmentCount(
              total,
              contractPayment.installmentAmount,
              contractPayment.downPayment,
            ),
            interval_type: contractPayment.intervalType,
            interval_days: contractPayment.intervalType === 'weekly' ? 7 : 30,
            first_due_date: contractPayment.firstDueDate,
          }
        }
      }

      if (selectedCustomerDevice?.sales_invoice_id) {
        payload.source_sales_invoice_id = selectedCustomerDevice.sales_invoice_id
      }
      if (transactionSource === 'distributor' && selectedDistributor) {
        payload.distributor_id = selectedDistributor.id
      }
      if (transactionSource === 'sales' && selectedSalesRep) {
        payload.sales_user_id = selectedSalesRep.id
      }
      if (!isEditMode && distributorBalanceAmount > 0) {
        payload.distributor_balance_amount = distributorBalanceAmount
      }

      if (isEditMode && editInvoiceId) {
        const { data } = await api.put<SalesInvoice>(`/sales-invoices/${editInvoiceId}`, payload)
        return data
      }
      const { data } = await api.post<SalesInvoice>('/sales-invoices/checkout', payload)
      return data
    },
    onSuccess: (invoice) => {
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['installments'] })
      queryClient.invalidateQueries({ queryKey: ['customers', selectedCustomer?.id, 'devices'] })
      queryClient.invalidateQueries({ queryKey: ['accessories'] })
      const reconciliationReturn = searchParams.get('return_url')
      if (!isEditMode && reconciliationReturn?.startsWith('/review/daily-reconciliation/')) {
        void queryClient.invalidateQueries({ queryKey: ['daily-reconciliation'] })
        navigate(reconciliationReturn)
        return
      }
      if (isEditMode) {
        navigate(`/contracts/${invoice.id}`)
        return
      }
      const hasInstallment =
        collectionScope === 'contract'
          ? contractPayment.paymentTerm === 'installment'
          : (renewalLine?.paymentTerm === 'installment' && selectedChips.has('annual_renewal')) ||
            activeFeeLines.some((line) => line.paymentTerm === 'installment') ||
            accessoryLines.some((item) => item.line.paymentTerm === 'installment')
      const hasUninstall =
        feeLines.some((item) => feeLineCategory(item) === 'uninstall') ||
        invoice.lines?.some((line) => line.service?.category === 'uninstall')
      const successMessage = `تم تسجيل العملية — فاتورة ${invoice.invoice_number ?? `#${invoice.id}`}`
      resetServiceForm()
      setLastInvoice(invoice)
      setSuccessMsg(successMessage)
      setLastInstallmentSale(hasInstallment)
      if (hasUninstall) {
        setUninstallInvoice(invoice)
      }
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitAttempted(true)
    if (!canSubmit) return
    checkoutMutation.mutate()
  }

  const summaryBranchLabel =
    transactionSource === 'distributor' && selectedDistributor
      ? distributorLabel(selectedDistributor)
      : selectedBranch?.name_ar || selectedBranch?.name || undefined

  if (isEditMode && editInvoiceQuery.isError) {
    return (
      <SalesPageShell title="تعديل تعاقد خدمات">
        <p role="alert" className="text-sm text-error">تعذر تحميل التعاقد للتعديل.</p>
      </SalesPageShell>
    )
  }

  if (isEditMode && editInvoiceQuery.data && !canEditContract(user, editInvoiceQuery.data)) {
    return (
      <SalesPageShell title="تعديل تعاقد خدمات">
        <p role="alert" className="text-sm text-error">لا توجد صلاحية لتعديل هذا التعاقد في حالته الحالية.</p>
      </SalesPageShell>
    )
  }

  if (isEditMode && editInvoiceQuery.data && isClosedContract(editInvoiceQuery.data)) {
    return (
      <SalesPageShell title="تعديل تعاقد خدمات">
        <p role="alert" className="text-sm text-error">العقود المغلقة تُصحح من شاشة التصحيح المخصصة.</p>
      </SalesPageShell>
    )
  }

  return (
    <SalesPageShell
      title={isEditMode ? 'تعديل تعاقد خدمات' : 'تعاقد خدمات'}
      subtitle={isEditMode ? (editInvoiceQuery.data?.invoice_number || `#${editInvoiceId}`) : 'خدمة واحدة أو أكتر في نفس العقد'}
      actions={<MyContractsButton />}
    >
      {isEditMode ? null : <PosContractTypeTabs onClear={resetServiceForm} />}
      <form
        noValidate
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          if (e.ctrlKey || e.metaKey) return
          const target = e.target as HTMLElement | null
          if (!target) return
          if (target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON') return
          if (target.tagName === 'INPUT' || target.tagName === 'SELECT') {
            e.preventDefault()
          }
        }}
        className="pos-form grid grid-cols-1 items-start gap-md lg:grid-cols-[minmax(0,1fr)_minmax(280px,320px)]"
      >
        <div className="space-y-md">
          <PosSectionCard number={1} title="بيانات التعاقد" subtitle="العميل والمصدر وتاريخ العقد">
            <ServiceContractHeader
              plain
              transactionSource={transactionSource}
              onTransactionSourceChange={handleTransactionSourceChange}
              selectedBranch={selectedBranch}
              onBranchChange={setSelectedBranch}
              onBranchSearchChange={setBranchSearch}
              filteredBranches={filteredBranches}
              branchesLoading={branchesQuery.isLoading}
              selectedDistributor={selectedDistributor}
              onDistributorChange={setSelectedDistributor}
              onDistributorSearchChange={setDistributorSearch}
              distributors={distributorsQuery.data ?? []}
              distributorsLoading={distributorsQuery.isLoading}
              selectedSalesRep={selectedSalesRep}
              onSalesRepChange={setSelectedSalesRep}
              onSalesRepSearchChange={setSalesRepSearch}
              salesReps={salesRepsQuery.data ?? []}
              salesRepsLoading={salesRepsQuery.isLoading}
              selectedCustomer={selectedCustomer}
              onCustomerChange={handleCustomerChange}
              onAddCustomer={() => setAddCustomerOpen(true)}
              onCustomerSearchChange={setCustomerSearch}
              customers={customersQuery.data ?? []}
              customersLoading={customersQuery.isLoading}
              contractDate={contractDate}
              onContractDateChange={setContractDate}
            />
          </PosSectionCard>

          {selectedCustomer && (
            <PosSectionCard
              number={2}
              title="جهاز العميل"
              subtitle={userTransferSelected ? 'اختر جهاز العميل وأدخل اسم المستخدم الجديد لنقل اليوزر' : 'اختياري — الجهاز المختار يُطبّق على كل خدمات العقد'}
              highlighted={submitAttempted && ((hasContractDevice && !contractDeviceReady) || !userTransferValid || !softwareValid)}
            >
              {userTransferSelected && <p className="mb-2 text-sm text-on-surface-variant">{selectedCustomerDevice ? `اليوزر الحالي: ${selectedCustomerDevice.username || '—'} — أدخل يوزرًا جديدًا مختلفًا.` : 'يجب اختيار جهاز مسجل للعميل لتنفيذ نقل اليوزر.'}</p>}
              {submitAttempted && !userTransferValid && <p role="alert" className="mb-2 text-sm text-error">اختر جهاز العميل وأدخل يوزرًا جديدًا مختلفًا عن الحالي.</p>}
              <CustomerContractDevicePicker
                devices={customerDevices}
                loading={customerDevicesQuery.isLoading}
                selectedDevice={selectedCustomerDevice}
                manual={manualDeviceEntry}
                serialNumber={contractSerial}
                simNumber={contractSim}
                username={contractUsername}
                onSelectDevice={handleSelectCustomerDevice}
                onManual={handleManualDevice}
                onClear={() => {
                  setSelectedCustomerDevice(null)
                  setManualDeviceEntry(false)
                  setNewServiceUsername('')
                  setNewSoftwareSerial('')
                  setNewProgrammingSim('')
                }}
                onSerialChange={handleContractSerialChange}
                onSimChange={handleContractSimChange}
                onUsernameChange={handleContractUsernameChange}
                showIdentityFields={showDeviceIdentityFields}
                identityLocked={listedDeviceSelected}
                showErrors={submitAttempted && hasContractDevice}
                registerOrigin={registerOrigin}
                onRegisterOriginChange={setRegisterOrigin}
                onRegister={(payload) => registerDeviceMutation.mutate(payload)}
                registering={registerDeviceMutation.isPending}
                registerError={
                  registerDeviceMutation.isError
                    ? getErrorMessage(registerDeviceMutation.error)
                    : null
                }
              />
              {userTransferSelected && (
                <label className="mt-md block text-sm font-medium">
                  اسم المستخدم الجديد
                  <input
                    value={newServiceUsername}
                    onChange={(event) => setNewServiceUsername(normalizeScannedInput(event.target.value))}
                    disabled={!listedDeviceSelected}
                    dir="ltr"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={100}
                    placeholder="أدخل اسم المستخدم الجديد بالكامل"
                    className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-2 disabled:opacity-50"
                  />
                </label>
              )}
              {softwareSelected && (
                <div className="mt-md space-y-xs">
                  <p className="text-sm text-on-surface-variant">السيريال الحالي: {selectedCustomerDevice?.serial_number || '—'}</p>
                  <label className="block text-sm font-medium">
                    السيريال الجديد للسوفت وير
                    <input
                      value={newSoftwareSerial}
                      onChange={(event) => setNewSoftwareSerial(normalizeScannedDigits(event.target.value))}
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
                  <p className="text-xs text-on-surface-variant">يُحفظ السيريال الفعلي (Physical Serial) كما هو.</p>
                  {submitAttempted && !softwareValid && <p role="alert" className="text-sm text-error">اختر جهاز العميل وأدخل سيريالًا جديدًا مختلفًا عن الحالي.</p>}
                </div>
              )}
              {programmingSelected && (
                <div className="mt-md space-y-xs">
                  <p className="text-sm text-on-surface-variant">الشريحة الحالية: {selectedCustomerDevice?.sim_number || '—'}</p>
                  <label className="block text-sm font-medium">
                    الشريحة الجديدة
                    <input
                      value={newProgrammingSim}
                      onChange={(event) => setNewProgrammingSim(normalizeScannedDigits(event.target.value))}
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
                  {submitAttempted && !programmingValid && (
                    <p role="alert" className="text-sm text-error">
                      اختر جهاز العميل وأدخل رقم شريحة جديدًا مختلفًا عن الحالي.
                    </p>
                  )}
                </div>
              )}
            </PosSectionCard>
          )}

          <PosSectionCard
            number={2}
            title="الخدمات على هذا العقد"
            subtitle="كل خدمة نشطة تُضاف من صفحة الخدمات تظهر هنا تلقائيًا"
            highlighted={submitAttempted && !hasSelectedServices}
          >
            <div className="grid grid-cols-2 gap-sm sm:grid-cols-3">
              {COMBINER_CHIPS.map((chip) => {
                const active = selectedChips.has(chip.id)
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => toggleChip(chip.id)}
                    className={`relative flex min-h-16 flex-col items-center justify-center gap-xs rounded-xl border px-sm py-sm text-center text-sm font-bold transition-colors ${
                      active
                        ? 'border-primary bg-primary text-on-primary shadow-sm'
                        : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary/40 hover:bg-surface-container'
                    }`}
                  >
                    <ServicePickerIcon name={CHIP_ICONS[chip.id]} filled={active} />
                    {chip.label}
                  </button>
                )
              })}
              {pickerServices.map((service) => {
                const active = feeLines.some(
                  (item) => (item.serviceId ?? item.line.service_id) === service.id,
                )
                const cashPrice = Number(service.cash_price ?? service.default_price)
                const installmentPrice = Number(
                  service.installment_price ?? service.default_price,
                )
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => toggleCatalogService(service)}
                    className={`relative flex min-h-20 flex-col items-center justify-center gap-xs rounded-xl border px-sm py-sm text-center text-sm font-bold transition-colors ${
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
            {submitAttempted && !hasSelectedServices && (
              <p className="mt-sm text-sm text-error">اختر خدمة واحدة على الأقل</p>
            )}
            {missingFeeService && (
              <p className="mt-sm text-sm text-error">
                إحدى خدمات المسودة لم تعد نشطة — احذفها أو أعد تفعيلها من صفحة الخدمات.
              </p>
            )}
          </PosSectionCard>

          {selectedChips.has('annual_renewal') && renewalLine && (
            <DeviceLineCard
              index={0}
              line={renewalLine}
              contractDate={contractDate}
              contractKind="subscription_renewal"
              product={product}
              cashPrice={annualRenewalPrice}
              installmentPrice={annualRenewalPrice}
              onChange={(line) => {
                setRenewalLine(line)
                if (manualDeviceEntry) {
                  setContractSerial(line.serialNumber)
                  setContractSim(line.simNumber)
                }
              }}
              minDownPercent={minDownPercent}
              maxInstallmentCount={maxInstallmentCount}
              employees={employeesQuery.data ?? []}
              employeesLoading={employeesQuery.isLoading}
              showErrors={submitAttempted}
              showPayment={collectionScope === 'service'}
              lockedFromSource={listedDeviceSelected}
              annualRenewalOnly
            />
          )}


          {needsFeeTechnician ? (
            <div
              className={`rounded-xl border bg-surface-container-lowest p-md shadow-sm ${
                submitAttempted && !feeTechnician ? 'border-error/40' : 'border-outline-variant'
              }`}
            >
              <div className={posRequiredWrap(submitAttempted && !feeTechnician)}>
                <SearchableSelect
                  label="الفني"
                  options={filteredTechnicians}
                  value={feeTechnician}
                  onChange={setFeeTechnician}
                  onSearchChange={setTechnicianSearch}
                  getOptionValue={(emp) => emp.id}
                  getOptionLabel={(emp) =>
                    `${emp.name}${emp.job_title ? ` — ${emp.job_title}` : ''}`
                  }
                  placeholder="ابحث باسم الفني..."
                  loading={employeesQuery.isLoading}
                  emptyMessage="لا يوجد فني مطابق"
                  hasError={submitAttempted && !feeTechnician}
                />
                {submitAttempted && !feeTechnician ? (
                  <p className="mt-xs text-xs text-error">
                    الفني مطلوب لخدمات هذا العقد
                  </p>
                ) : (
                  <p className="mt-xs text-xs text-on-surface-variant">
                    يُسند نفس الفني لخدمات الفك والتركيب فقط
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {feeLines.map((item, index) => (
              <ServiceLineCard
                key={item.key}
                line={item.line}
                index={index}
                contractDate={contractDate}
                minDownPercent={minDownPercent}
                maxInstallmentCount={maxInstallmentCount}
                onChange={(updated) =>
                  setFeeLines((prev) =>
                    prev.map((entry) => (entry.key === item.key ? { ...entry, line: updated } : entry)),
                  )
                }
                onRemove={() => removeFeeLine(item.key)}
                showPayment={collectionScope === 'service'}
                showErrors={submitAttempted}
              />
          ))}

          <PosSectionCard
            number={3}
            title="إكسسوارات"
            subtitle="اختياري — تُضاف على نفس العقد وتُخصم من مخزن الفرع الحالي"
            highlighted={submitAttempted && accessoriesNeedWarehouse}
          >
            {accessoriesNeedWarehouse ? (
              <p
                className={`mb-sm rounded-lg border p-sm text-sm ${
                  submitAttempted
                    ? 'border-error/30 bg-error/[0.07] text-error'
                    : 'border-tertiary/30 bg-tertiary/5 text-on-surface-variant'
                }`}
              >
                يرجى اختيار مخزن من الشريط العلوي لإضافة إكسسوارات على هذا العقد.
              </p>
            ) : null}
            <div className="space-y-md">
              <div>
                <h3 className="mb-sm text-sm font-bold text-on-surface">قطع</h3>
                <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                  {(accessoriesQuery.data ?? []).map((productModel) => {
                    const available = stockByProduct.get(productModel.id)
                    return (
                      <button
                        key={productModel.id}
                        type="button"
                        onClick={() => addAccessoryProduct(productModel)}
                        className="rounded-lg border border-outline-variant p-sm text-start text-sm hover:border-primary"
                      >
                        <div className="font-medium">{productModel.name_ar || productModel.name}</div>
                        <div className="text-on-surface-variant">
                          {Number(productModel.sell_price ?? 0).toLocaleString('ar-EG', {
                            numberingSystem: 'latn',
                          })}{' '}
                          ج.م
                          {warehouseId != null ? (
                            <span className="mr-sm">· متاح: {available ?? 0}</span>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <h3 className="mb-sm text-sm font-bold text-on-surface">باكدجات</h3>
                <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                  {(packagesQuery.data ?? []).map((pkg) => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => addAccessoryPackage(pkg)}
                      className="rounded-lg border border-outline-variant p-sm text-start text-sm hover:border-primary"
                    >
                      <div className="font-medium">{pkg.name_ar}</div>
                      <div className="text-on-surface-variant">
                        {Number(pkg.sell_price).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </div>
                      <div className="mt-1 text-xs text-on-surface-variant">
                        {(pkg.items ?? [])
                          .map(
                            (entry) =>
                              `${entry.product_model?.name_ar || entry.product_model_id}×${entry.quantity}`,
                          )
                          .join(' · ')}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </PosSectionCard>

          {accessoryLines.map((item, index) => (
            <div key={item.key} className="space-y-sm">
              <label className="flex items-center gap-sm text-sm">
                <span className="text-on-surface-variant">الكمية</span>
                <NumericInput
                  type="number"
                  min={1}
                  className="w-20 rounded-lg border border-outline-variant px-sm py-1.5 text-sm tabular-nums"
                  value={item.quantity}
                  onChange={(e) => updateAccessoryQuantity(item.key, Number(e.target.value) || 1)}
                />
              </label>
              <ServiceLineCard
                heading={item.line_type === 'package' ? `باكدج ${index + 1}` : `إكسسوار ${index + 1}`}
                line={item.line}
                index={index}
                contractDate={contractDate}
                minDownPercent={minDownPercent}
                maxInstallmentCount={maxInstallmentCount}
                onChange={(updated) =>
                  setAccessoryLines((prev) =>
                    prev.map((entry) => {
                      if (entry.key !== item.key) return entry
                      const nextSell = Math.max(0, updated.unit_price / Math.max(1, entry.quantity))
                      return {
                        ...entry,
                        unitSellPrice: nextSell,
                        name: updated.description || entry.name,
                        line: updated,
                      }
                    }),
                  )
                }
                onRemove={() => setAccessoryLines((prev) => prev.filter((entry) => entry.key !== item.key))}
                showPayment={collectionScope === 'service'}
                showErrors={submitAttempted}
              />
            </div>
          ))}

          <PosSectionCard number={4} title="التحصيل" subtitle="كيف يُحسب الدفع لهذا العقد">
            <div className="flex h-11 gap-xs">
              {([
                { id: 'contract', label: 'تحصيل على الإجمالي' },
                { id: 'service', label: 'تحصيل على مستوى الخدمة' },
              ] as const).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleCollectionScopeChange(option.id)}
                  className={posSourceToggle(collectionScope === option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </PosSectionCard>

          {collectionScope === 'contract' && hasSelectedServices ? (
            <ServicePaymentSection
              total={total}
              payment={contractPayment}
              onChange={handleContractPaymentChange}
              minDownPercent={minDownPercent}
              maxInstallmentCount={maxInstallmentCount}
            />
          ) : null}

          {needsCheckoutPayment && (
            <CheckoutPaymentSection
              number={5}
              subtitle="مقدم التعاقد والمبالغ المستحقة الآن للخدمات وتجديد الاشتراك"
              payment={checkoutPayment}
              showErrors={submitAttempted}
              error={checkoutPaymentError}
            />
          )}

          <PosSectionCard number={needsCheckoutPayment ? 6 : 5} title="ملاحظات">
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="اختياري"
              className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm focus:border-primary focus:outline-none"
            />
          </PosSectionCard>
        </div>

        <aside className="flex flex-col gap-md lg:sticky lg:top-4 lg:self-start">
          <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
            <div className="border-b border-outline-variant/60 px-sm py-sm sm:px-md">
              <h2 className="text-[16px] font-extrabold text-on-surface">ملخص التعاقد</h2>
              <div className="mt-xs flex flex-wrap gap-x-sm gap-y-0.5 text-[12px] text-on-surface-variant">
                {summaryBranchLabel ? <span>{summaryBranchLabel}</span> : null}
                {summaryBranchLabel ? <span aria-hidden>·</span> : null}
                <span className="tabular-nums" dir="ltr">
                  {contractDate}
                </span>
              </div>
            </div>
            <div className="space-y-sm px-sm py-sm text-sm sm:px-md">
              <div className="flex justify-between gap-sm tabular-nums">
                <span className="text-on-surface-variant">الإجمالي</span>
                <span className="font-bold">
                  {total.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                </span>
              </div>
              {paidNow > 0 ? (
                <div className="rounded-lg border border-primary/20 bg-primary/8 px-sm py-sm">
                  <div className="flex items-center justify-between gap-sm tabular-nums">
                    <span className="font-bold text-on-surface">المدفوع الآن</span>
                    <span className="text-lg font-extrabold text-primary">
                      {paidNow.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                    </span>
                  </div>
                  {distributorBalanceAvailable > 0 && (
                    <div className="mt-sm border-t border-primary/15 pt-sm">
                      <p className="mb-xs text-xs text-on-surface-variant">
                        رصيد عمولة:{' '}
                        {distributorBalanceAvailable.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </p>
                      <label className="mb-xs block text-xs text-on-surface-variant">
                        استخدام من الرصيد
                      </label>
                      <NumericInput
                        type="number"
                        min={0}
                        max={maxDistributorBalanceUse}
                        value={distributorBalanceAmount}
                        onChange={(e) =>
                          setDistributorBalanceAmount(
                            Math.min(Number(e.target.value), maxDistributorBalanceUse),
                          )
                        }
                        className="w-full rounded-lg border border-outline-variant px-sm py-1.5 text-sm tabular-nums"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex justify-between gap-sm tabular-nums">
                  <span className="text-on-surface-variant">المدفوع الآن</span>
                  <span className="font-bold text-secondary">0 ج.م</span>
                </div>
              )}
              <div className="flex justify-between gap-sm border-t border-outline-variant/60 pt-sm tabular-nums">
                <span className="font-bold text-on-surface">المتبقي</span>
                <span className="text-lg font-extrabold text-error">
                  {balanceDue.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                </span>
              </div>
            </div>
            <div
              className="h-3 bg-surface-container-lowest"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, var(--color-surface-container-low) 33.33%, transparent 33.33%, transparent 50%, var(--color-surface-container-low) 50%, var(--color-surface-container-low) 83.33%, transparent 83.33%, transparent 100%)',
                backgroundSize: '12px 12px',
              }}
              aria-hidden
            />
          </div>

          {checkoutMutation.isError && (
            <p className="rounded-lg border border-error/30 bg-error/5 p-sm text-sm text-error">
              {getErrorMessage(checkoutMutation.error)}
            </p>
          )}
          {successMsg && lastInvoice && (
            <div className="space-y-sm rounded-lg border border-secondary/25 bg-secondary/10 p-sm text-sm text-secondary">
              <p>{successMsg}</p>
              <Link
                to={serviceContractPrintPath(lastInvoice.id, undefined, { autoPrint: false })}
                className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
              >
                <Icon name="print" size={18} />
                طباعة العقد
              </Link>
              {lastInstallmentSale && (
                <Link
                  to="/installments"
                  className="inline-flex items-center gap-1 font-bold text-primary"
                >
                  <Icon name="payments" size={18} />
                  الذهاب لتحصيل الأقساط
                </Link>
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={checkoutMutation.isPending || (submitAttempted && !canSubmit)}
            className="flex w-full items-center justify-center gap-xs rounded-lg bg-primary py-4 text-base font-bold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="check_circle" />
            {checkoutMutation.isPending ? 'جاري الحفظ...' : isEditMode ? 'حفظ التعديل' : 'تسجيل العملية'}
          </button>
        </aside>
      </form>

      <UninstallDeviceHandoverModal
        open={uninstallInvoice !== null}
        invoice={uninstallInvoice}
        onClose={() => setUninstallInvoice(null)}
      />
      <CustomerCreateModal
        open={addCustomerOpen}
        onClose={() => setAddCustomerOpen(false)}
        onCreated={(customer) => {
          setCustomerSearch(customer.name)
          handleCustomerChange(customer)
        }}
      />
    </SalesPageShell>
  )
}
