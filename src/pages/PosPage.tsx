import { repriceDeviceLine } from '../lib/deviceLinePricing'
import { autoPrintInvoicePaymentReceipt } from '../lib/paymentReceipt'
import { CheckoutPaymentSection } from '../components/pos/CheckoutPaymentSection'
import { useCheckoutPayment } from '../hooks/useCheckoutPayment'
import { useCustomerReferralRewards } from '../hooks/useCustomerReferralRewards'
import { posContextFailure } from '../lib/posContextFailure'
import { inspectPosDraftRestoration } from '../lib/posDraftRestoration'
import { Modal } from '../components/Modal'
import { useSuspendedPosStore, type SuspendedPosContract } from '../stores/suspendedPosStore'
import { canAccessBranch, userHasPermission } from '../lib/access'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMemo, useState, useEffect, useRef, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import { assertCheckoutIdentitiesAvailable } from '../lib/deviceIdentityAvailability'
import type {
  Branch,
  CheckoutPayload,
  ContractKind,
  Customer,
  CustomerContractDevice,
  Distributor,
  Employee,
  GpsProduct,
  GpsStock,
  PaginatedResponse,
  ProductUnit,
  SalesInvoice,
  SalesRep,
  Service,
  SubscriptionRenewalCandidate,
  Warehouse,
} from '../api/types'
import {
  contractPrintPath,
  isServiceInvoiceLine,
  ownershipTransferContractPrintPath,
  type ApiPaginated,
} from '../lib/sales'
import { COMBINER_FEE_CHIPS, findCombinerService } from '../lib/serviceCombiner'
import { cashLineCheckoutFields, linePaidNow } from '../lib/cashSchedule'
import { linesMissingStockUnit, MISSING_STOCK_UNIT_MESSAGE } from '../lib/posCheckout'
import { checkoutSourceIds } from '../lib/posCheckoutSource'
import { eligibleTechnicians } from '../lib/posTechnicians'
import { Icon } from '../components/Icon'
import { MyContractsButton } from '../components/contracts/MyContractsButton'
import { SalesPageShell } from '../components/SalesPageShell'
import { StartTourButton } from '../components/tour/StartTourButton'
import { usePageTour } from '../hooks/usePageTour'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useAuthStore } from '../stores/authStore'
import { useOrgSettingsStore } from '../stores/orgSettingsStore'
import { isDeviceContractDraftMeaningful } from '../lib/procedureDrafts'
import type { DeviceContractDraft } from '../stores/salesDraftStore'
import {
  createDeviceLine,
  DeviceLineCard,
  lineInstallmentCount,
  lineNetTotal,
  validateDeviceLine,
  type DeviceLineDraft,
} from '../components/pos/DeviceLineCard'
import {
  PosContractHeader,
  type TransactionSource,
} from '../components/pos/PosContractHeader'
import { PosContractSummary } from '../components/pos/PosContractSummary'
import { PosMobileCheckoutBar } from '../components/pos/PosMobileCheckoutBar'
import { CustomerCreateModal } from '../components/customers/CustomerCreateModal'
import { PosContractTypeTabs } from '../components/pos/PosContractTypeTabs'
import {
  allowsManualDeviceEntry,
  contractKindLabel,
  subscriptionRenewalUnitPrice,
} from '../lib/contractKinds'
import {
  collectionPaymentMethodLabel,
  resolveCollectionPaymentMethod,
} from '../lib/contractFields'
import {
  ownershipTransferLifetimeUpgradeAmount,
  resolveGpsUnitPrice,
} from '../lib/gpsProductPricing'
import { shouldReuseInvoiceServiceLinesOnEdit } from '../lib/ownershipTransferEditCheckout'
import { allocateOwnershipTransferFeePlans } from '../lib/ownershipTransferFeePlans'
import { isAtOrBelowMinStock, minStockWarningMessage } from '../lib/minStock'
import { InsightBanner } from '../components/InsightBanner'
import { PosDevicesToolbar } from '../components/pos/PosDevicesToolbar'
import { PosStockInfoBar } from '../components/pos/PosStockInfoBar'
import { PosSectionCard } from '../components/pos/PosSectionCard'
import { PosOwnershipTransferSection } from '../components/pos/PosOwnershipTransferSection'
import { PosOwnershipTransferFeesSection } from '../components/pos/PosOwnershipTransferFeesSection'
import { transferredSchedulesFromSource } from '../lib/ownershipTransferFeePlans'
import { PosSubscriptionRenewalSection } from '../components/pos/PosSubscriptionRenewalSection'
import {
  applyContractDeviceIdentity,
  identityFromCustomerDevice,
  type RegisterCustomerDevicePayload,
} from '../components/services/CustomerContractDevicePicker'
import {
  candidateFromCustomerDevice,
  isRenewalSourceReady,
  matchCustomerDevice,
  matchInvoiceRenewalDevice,
  sourceCandidateFromRenewalInvoice,
} from '../lib/posRenewalSource'
import { canEditContract, isClosedContract } from '../lib/contractEdit'
import { ClosedContractCorrectionEditor } from '../components/contracts/ClosedContractCorrectionEditor'
import { deviceDraftsFromInvoice } from '../lib/hydratePosFromInvoice'
import { addCalendarDays, cairoTodayYmd } from '../lib/format'

function addDays(dateStr: string, days: number): string {
  return addCalendarDays(dateStr, days)
}

export function PosPage() {
  const userId = useAuthStore((state) => state.user?.id)
  const { id } = useParams<{ id?: string }>()
  const [params] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [resumedState, setResumedState] = useState<{ userId: typeof userId; contract: SuspendedPosContract } | null>(null)
  const [completedContract, setCompletedContract] = useState<{ userId: typeof userId; invoice: SalesInvoice } | null>(null)
  const activeResumed = resumedState && resumedState.userId === userId ? resumedState.contract : null
  return <PosPageForm
    key={`${userId}:${id ?? params.get('edit') ?? 'new'}:${revision}`}
    resumedContract={activeResumed}
    lastInvoice={completedContract && completedContract.userId === userId ? completedContract.invoice : null}
    onSessionChange={() => {
      setResumedState(null)
      setCompletedContract(null)
      setRevision((value) => value + 1)
    }}
    onResumeContract={(contract) => {
      setCompletedContract(null)
      setResumedState({ userId, contract })
      setRevision((value) => value + 1)
    }}
    onCheckoutComplete={(invoice) => {
      setResumedState(null)
      setCompletedContract({ userId, invoice })
      setRevision((value) => value + 1)
    }}
  />
}

function PosPageForm({ resumedContract, onSessionChange, onResumeContract, onCheckoutComplete, lastInvoice }: {
  resumedContract: SuspendedPosContract | null
  onSessionChange: () => void
  onResumeContract: (contract: SuspendedPosContract) => void
  onCheckoutComplete: (invoice: SalesInvoice) => void
  lastInvoice: SalesInvoice | null
}) {
  usePageTour('pos')
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const routeParams = useParams<{ id?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const editInvoiceId = useMemo(() => {
    const fromRoute = Number(routeParams.id)
    if (Number.isFinite(fromRoute) && fromRoute > 0) return fromRoute
    const fromQuery = Number(searchParams.get('edit'))
    return Number.isFinite(fromQuery) && fromQuery > 0 ? fromQuery : null
  }, [routeParams.id, searchParams])
  const isEditMode = Boolean(editInvoiceId)
  const linkedSaleCustomerId = Number(searchParams.get('customer_id'))
  const fromReferralSale =
    !isEditMode && Number.isFinite(linkedSaleCustomerId) && linkedSaleCustomerId > 0
  const hydratedEditRef = useRef<number | null>(null)
  const hydratedRenewalDeviceRef = useRef<number | null>(null)
  const appliedReferralCustomerId = useRef<number | null>(null)
  const sessionWarehouseId = useAuthStore((s) => s.warehouseId)
  const user = useAuthStore((s) => s.user)
  const draftUserId = user?.id ?? null
  const deviceDraft =
    !isEditMode &&
    !fromReferralSale &&
    resumedContract &&
    resumedContract.userId === draftUserId
      ? resumedContract.payload
      : null
  const [draftIdentity] = useState(() => ({
    id: resumedContract?.id ?? crypto.randomUUID(),
  }))
  const [draftError, setDraftError] = useState('')
  const [suspendConfirmOpen, setSuspendConfirmOpen] = useState(false)
  const [suspendedOpen, setSuspendedOpen] = useState(false)
  const [pendingResumeTarget, setPendingResumeTarget] = useState<SuspendedPosContract | null>(null)
  const [deleteSuspendedId, setDeleteSuspendedId] = useState<string | null>(null)
  const suspendedContracts = useSuspendedPosStore((state) => state.contracts)
  const suspended = suspendedContracts
    .filter((entry) => entry.userId === draftUserId && entry.id !== resumedContract?.id)
    .sort((a, b) => b.updatedAt - a.updatedAt)
  const [userEdited, setUserEdited] = useState(deviceDraft?.userEdited ?? false)
  const [contextRestored, setContextRestored] = useState(!deviceDraft)
  const [restoreContextError, setRestoreContextError] = useState('')
  const [restoreContextUnavailable, setRestoreContextUnavailable] = useState(false)
  const [restoreAttempt, setRestoreAttempt] = useState(0)

  const contextBranchId = useAuthStore((s) => s.branchId)
  const contextDepartmentId = useAuthStore((s) => s.departmentId)
  const salesSettings = useOrgSettingsStore((s) => s.sales)
  const allowNegativeInventory = salesSettings?.allow_negative_inventory ?? false
  const enableInstallationFee = salesSettings?.enable_installation_fee ?? true
  const allowDisableFeeInSale = salesSettings?.allow_disable_installation_fee_in_sale ?? true
  const minDownPercent = salesSettings?.min_down_payment_percent ?? 10
  const maxInstallmentCount = salesSettings?.max_installment_months ?? 24

  const servicesQuery = useQuery({
    queryKey: ['services', 'pos-installation'],
    queryFn: async () => {
      const { data } = await api.get<ApiPaginated<Service>>('/services', {
        params: { per_page: 100, 'filter[is_active]': '1' },
      })
      return data
    },
  })
  const installationChip = COMBINER_FEE_CHIPS.find((chip) => chip.id === 'installation')
  const installationService = installationChip
    ? findCombinerService(servicesQuery.data?.data ?? [], installationChip)
    : undefined
  const defaultInstallationFee = Number(
    installationService?.cash_price ?? installationService?.default_price ?? 0,
  )

  const allServices = servicesQuery.data?.data ?? []
  const ownershipTransferService = allServices.find(
    (s) =>
      s.category === 'ownership_transfer' ||
      s.code === 'SRV-OWN' ||
      (s.name_ar || s.name).includes('نقل ملكية'),
  )
  const uninstallService = allServices.find(
    (s) =>
      s.category === 'uninstall' ||
      s.code === 'SRV-FK' ||
      (s.name_ar || s.name).includes('فك'),
  )
  const installationServiceForTransfer = allServices.find(
    (s) =>
      s.category === 'installation' ||
      s.code === 'SRV-TRK' ||
      (s.name_ar || s.name).includes('تركيب'),
  )
  const subscriptionLifetimeService = allServices.find(
    (s) =>
      s.category === 'subscription' ||
      s.code === 'SRV-SUB-L' ||
      (s.name_ar || s.name).includes('مدى الحياة'),
  )

  const [transferIncludeDisassemblyAndAssembly, setTransferIncludeDisassemblyAndAssembly] = useState(() => deviceDraft?.transferIncludeDisassemblyAndAssembly ?? false)
  const [transferPaymentTerm, setTransferPaymentTerm] = useState<'cash' | 'installment'>(() => deviceDraft?.transferPaymentTerm ?? 'cash')
  const [transferDownPayment, setTransferDownPayment] = useState(() => deviceDraft?.transferDownPayment ?? 0)
  const [transferInstallmentCount, setTransferInstallmentCount] = useState(() => deviceDraft?.transferInstallmentCount ?? 1)
  const [transferIntervalType, setTransferIntervalType] = useState<'monthly' | 'weekly'>(() => deviceDraft?.transferIntervalType ?? 'monthly')
  const [transferFirstDueDate, setTransferFirstDueDate] = useState(() => deviceDraft?.transferFirstDueDate ?? '')

  const ownershipFeeAmount = Number(
    deviceDraft?.transferServicePrices?.ownershipFeeAmount ?? ownershipTransferService?.cash_price ?? ownershipTransferService?.default_price ?? 200,
  )
  const uninstallFeeAmount = Number(
    deviceDraft?.transferServicePrices?.uninstallFeeAmount ?? uninstallService?.cash_price ?? uninstallService?.default_price ?? 100,
  )
  const installationFeeAmount = Number(
    deviceDraft?.transferServicePrices?.installationFeeAmount ?? installationServiceForTransfer?.cash_price ?? installationServiceForTransfer?.default_price ?? 500,
  )


  const [contractKind, setContractKind] = useState<ContractKind>(() => {
    if (deviceDraft) return deviceDraft.contractKind ?? 'new_contract'
    const fromUrl = searchParams.get('contract_kind')
    if (fromUrl === 'subscription_renewal' || fromUrl === 'ownership_transfer') {
      return fromUrl
    }
    return 'new_contract'
  })
  const [sourceTransferInvoice, setSourceTransferInvoice] = useState<SalesInvoice | null>(
    () => deviceDraft?.sourceTransferInvoice ?? null,
  )
  const [sourceTransferDevice, setSourceTransferDevice] = useState<CustomerContractDevice | null>(
    () => deviceDraft?.sourceTransferDevice ?? null,
  )
  const [ownershipCorrectionReason, setOwnershipCorrectionReason] = useState('')
  const [sourceRenewalCandidate, setSourceRenewalCandidate] =
    useState<SubscriptionRenewalCandidate | null>(() => deviceDraft?.sourceRenewalCandidate ?? null)
  const [selectedCustomerDevice, setSelectedCustomerDevice] = useState<CustomerContractDevice | null>(
    () => deviceDraft?.selectedCustomerDevice ?? null,
  )
  const [renewalManualDevice, setRenewalManualDevice] = useState(() => deviceDraft?.renewalManualDevice ?? false)
  const [renewalSerial, setRenewalSerial] = useState(
    () => deviceDraft?.renewalSerial ?? deviceDraft?.deviceLines?.[0]?.serialNumber ?? '',
  )
  const [renewalPhysicalSerial, setRenewalPhysicalSerial] = useState(
    () =>
      deviceDraft?.renewalPhysicalSerial ??
      deviceDraft?.deviceLines?.[0]?.physicalSerial ??
      deviceDraft?.selectedCustomerDevice?.physical_serial ??
      '',
  )
  const [renewalSim, setRenewalSim] = useState(() => deviceDraft?.renewalSim ?? deviceDraft?.deviceLines?.[0]?.simNumber ?? '')
  const [renewalUsername, setRenewalUsername] = useState(
    () => deviceDraft?.renewalUsername ?? deviceDraft?.deviceLines?.[0]?.username ?? '',
  )
  const [renewalCustomerLocked, setRenewalCustomerLocked] = useState(() => deviceDraft?.renewalCustomerLocked ?? false)
  const [confirmExtension, setConfirmExtension] = useState(false)
  const [contractNotes, setContractNotes] = useState('')
  const [transactionSource, setTransactionSource] = useState<TransactionSource>(
    () => deviceDraft?.transactionSource ?? 'branch',
  )
  const [actionBranchId, setActionBranchId] = useState<number | ''>('')
  const canChangeActionBranch = userHasPermission(user, 'sales.invoices.change_action_branch')
  const [branchSearch, setBranchSearch] = useState(() => deviceDraft?.branchSearch ?? '')
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(
    () => deviceDraft?.selectedBranch ?? null,
  )
  const [distributorSearch, setDistributorSearch] = useState(() => deviceDraft?.distributorSearch ?? '')
  const [selectedDistributor, setSelectedDistributor] = useState<Distributor | null>(
    () => deviceDraft?.selectedDistributor ?? null,
  )
  const [salesRepSearch, setSalesRepSearch] = useState(() => deviceDraft?.salesRepSearch ?? '')
  const [selectedSalesRep, setSelectedSalesRep] = useState<SalesRep | null>(
    () => deviceDraft?.selectedSalesRep ?? null,
  )
  const [customerSearch, setCustomerSearch] = useState(() => deviceDraft?.customerSearch ?? '')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    () => deviceDraft?.selectedCustomer ?? null,
  )
  const [quantity, setQuantity] = useState(() => deviceDraft?.quantity ?? 1)
  const [deviceLines, setDeviceLines] = useState<DeviceLineDraft[]>(
    () => deviceDraft?.deviceLines ?? [],
  )
  const [applyInstallationFee, setApplyInstallationFee] = useState(
    () => deviceDraft?.applyInstallationFee ?? true,
  )
  const [installationFee, setInstallationFee] = useState(
    () => deviceDraft?.installationFee ?? defaultInstallationFee,
  )
  const [applyTransportationFee, setApplyTransportationFee] = useState(
    () => deviceDraft?.applyTransportationFee ?? false,
  )
  const [transportationFee, setTransportationFee] = useState(() => deviceDraft?.transportationFee ?? 0)
  const [feeDiscountAmount, setFeeDiscountAmount] = useState(() => deviceDraft?.feeDiscountAmount ?? 0)
  const [feeDiscountPercent, setFeeDiscountPercent] = useState(
    () => deviceDraft?.feeDiscountPercent ?? 0,
  )
  const [contractDate, setContractDate] = useState(
    () => deviceDraft?.contractDate ?? cairoTodayYmd(),
  )
  const successMsg = lastInvoice ? 'تم تسجيل التعاقد بنجاح. يمكنك طباعة العقد من الروابط التالية.' : ''
  const [selectedPromotionId, setSelectedPromotionId] = useState<number | ''>(
    () => deviceDraft?.selectedPromotionId ?? '',
  )
  const [selectedCouponId, setSelectedCouponId] = useState<number | ''>('')
  const checkoutPayment = useCheckoutPayment(deviceDraft)
  const {
    checkoutPaymentMethod, setCheckoutPaymentMethod,
    checkoutAccountId, setCheckoutAccountId,
    checkoutSenderNumber, setCheckoutSenderNumber,
  } = checkoutPayment
  const [distributorBalanceAmount, setDistributorBalanceAmount] = useState(
    () => deviceDraft?.distributorBalanceAmount ?? 0,
  )
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)
  const [editCustomerOpen, setEditCustomerOpen] = useState(false)
  const hydratedRenewalLineRef = useRef<number | null>(null)
  const restoredLineKeys = useRef(new Set(deviceDraft?.deviceLines.map((line) => line.key) ?? []))
  const restoredOwnershipSource = useRef(deviceDraft?.sourceTransferInvoice ?? deviceDraft?.sourceTransferDevice)
  const restoredRenewalSource = useRef(deviceDraft?.sourceRenewalCandidate)

  const resetDeviceForm = () => {
    setUserEdited(false)
    setTransferIncludeDisassemblyAndAssembly(false)
    setTransferPaymentTerm('cash')
    setTransferDownPayment(0)
    setTransferInstallmentCount(1)
    setTransferIntervalType('monthly')
    setTransferFirstDueDate('')
    setContractKind('new_contract')
    setSourceTransferDevice(null)
    setSourceTransferInvoice(null)
    setSourceRenewalCandidate(null)
    setSelectedCustomerDevice(null)
    setRenewalManualDevice(false)
    setRenewalSerial('')
    setRenewalSim('')
    setRenewalUsername('')
    setRenewalCustomerLocked(false)
    setTransactionSource('branch')
    setBranchSearch('')
    setSelectedBranch(null)
    setDistributorSearch('')
    setSelectedDistributor(null)
    setSalesRepSearch('')
    setSelectedSalesRep(null)
    setCustomerSearch('')
    setSelectedCustomer(null)
    setQuantity(1)
    setDeviceLines([])
    setApplyInstallationFee(true)
    setInstallationFee(defaultInstallationFee)
    setApplyTransportationFee(false)
    setTransportationFee(0)
    setFeeDiscountAmount(0)
    setFeeDiscountPercent(0)
    setContractDate(cairoTodayYmd())
    setRenewalPhysicalSerial('')
    setRenewalSerial('')
    setRenewalSim('')
    setRenewalUsername('')
    setSelectedPromotionId('')
    setDistributorBalanceAmount(0)
    setCheckoutPaymentMethod('cash')
    setCheckoutAccountId('')
    setCheckoutSenderNumber('')
    setSubmitAttempted(false)
  }

  const editInvoiceQuery = useQuery({
    queryKey: ['sales-invoice', 'edit', editInvoiceId],
    queryFn: async () => {
      const { data } = await api.get<SalesInvoice>(`/sales-invoices/${editInvoiceId}`, {
        params: {
          include:
            'customer.salesUser,customer.branch,customer.distributor,branch,distributor,salesUser,lines,lines.productUnit,lines.technician,lines.installmentPlan,sourceInvoice.customer',
        },
      })
      return data
    },
    enabled: isEditMode,
  })

  const executionBranchChanged = Boolean(isEditMode && actionBranchId && actionBranchId !== editInvoiceQuery.data?.action_branch_id)
  const executionWarehousesQuery = useQuery({
    queryKey: ['warehouses', 'pos-execution', actionBranchId, deviceLines.length],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Warehouse>>('/warehouses', {
        params: { 'filter[branch_id]': actionBranchId, 'filter[is_active]': 1, per_page: 100 },
      })
      const stocks = await Promise.all(data.data.filter((warehouse) => warehouse.is_active !== false).map(async (warehouse) => ({
        warehouse,
        available: (await api.get<GpsStock>('/gps-stock', {
          params: { 'filter[warehouse_id]': warehouse.id },
        })).data.available,
      })))
      return stocks.sort((a, b) => Number((b.available ?? 0) >= deviceLines.length) - Number((a.available ?? 0) >= deviceLines.length) || a.warehouse.id - b.warehouse.id)
        .map(({ warehouse }) => warehouse)
    },
    enabled: executionBranchChanged,
  })
  const [executionWarehouseId, setExecutionWarehouseId] = useState<number | ''>('')
  const executionWarehouses = executionWarehousesQuery.data ?? []
  const warehouseId = isEditMode
    ? executionBranchChanged
      ? executionWarehouses.find((warehouse) => warehouse.id === executionWarehouseId)?.id
        ?? executionWarehouses[0]?.id
      : editInvoiceQuery.data?.warehouse_id ?? undefined
    : sessionWarehouseId

  useEffect(() => {
    const invoice = editInvoiceQuery.data
    if (!invoice || !editInvoiceId) return
    if (hydratedEditRef.current === editInvoiceId) return
    hydratedEditRef.current = editInvoiceId
    setActionBranchId(invoice.action_branch_id ?? '')

    const date = invoice.invoice_date?.slice(0, 10) || cairoTodayYmd()
    setContractDate(date)
    const checkoutPayment = invoice.payment_transactions?.find((payment) =>
      payment.status === 'active' && !payment.installment_item_id &&
      ['down_payment', 'pos_cash', 'transportation_fee'].includes(payment.payment_source ?? ''),
    )
    if (checkoutPayment) {
      setCheckoutPaymentMethod(checkoutPayment.payment_method ?? 'cash')
      setCheckoutAccountId(checkoutPayment.collection_payment_account_id ?? '')
      setCheckoutSenderNumber(checkoutPayment.sender_transfer_number ?? '')
    }
    setContractKind((invoice.contract_kind as ContractKind) || 'new_contract')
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

    const drafts = deviceDraftsFromInvoice(invoice, date)
    setDeviceLines(drafts)
    setQuantity(Math.max(1, drafts.length))
    if (invoice.contract_kind === 'subscription_renewal') {
      const line = drafts[0]
      setRenewalSerial(line?.serialNumber ?? '')
      setRenewalPhysicalSerial(line?.physicalSerial ?? '')
      setRenewalSim(line?.simNumber ?? '')
      setRenewalUsername(line?.username ?? '')
      setSourceRenewalCandidate(sourceCandidateFromRenewalInvoice(invoice))
      setRenewalManualDevice(false)
      setRenewalCustomerLocked(true)
    }
    const installFee = Number(invoice.installation_fee ?? 0)
    setApplyInstallationFee(installFee > 0)
    setInstallationFee(installFee || defaultInstallationFee)
    const transport = Number(invoice.transportation_fee ?? 0)
    setApplyTransportationFee(transport > 0)
    setTransportationFee(transport)
    setFeeDiscountAmount(Number(invoice.discount_amount ?? 0))
    setContractNotes(invoice.notes ?? '')
    if (invoice.source_invoice && invoice.contract_kind === 'ownership_transfer') {
      setSourceTransferInvoice(invoice.source_invoice)
    }
  }, [editInvoiceQuery.data, editInvoiceId, defaultInstallationFee, setCheckoutPaymentMethod, setCheckoutAccountId, setCheckoutSenderNumber])

  const renewalLineIdFromUrl = useMemo(() => {
    const raw = searchParams.get('renewal_line_id')
    const id = Number(raw)
    return Number.isFinite(id) && id > 0 ? id : null
  }, [searchParams])

  const renewalHydrateQuery = useQuery({
    queryKey: ['sales-invoices', 'renewal-candidates', 'line', renewalLineIdFromUrl],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<SubscriptionRenewalCandidate>>(
        '/sales-invoices/renewal-candidates',
        { params: { 'filter[line_id]': renewalLineIdFromUrl!, per_page: 1 } },
      )
      return data.data?.[0] ?? null
    },
    enabled: Boolean(renewalLineIdFromUrl),
  })

  useEffect(() => {
    if (deviceDraft) return
    const fromUrl = searchParams.get('contract_kind')
    if (fromUrl === 'subscription_renewal' || renewalLineIdFromUrl) {
      setContractKind('subscription_renewal')
    } else if (fromUrl === 'ownership_transfer') {
      setContractKind('ownership_transfer')
    } else if (fromUrl === 'new_contract') {
      setContractKind('new_contract')
    }
  }, [searchParams, renewalLineIdFromUrl, deviceDraft])

  useEffect(() => {
    const candidate = renewalHydrateQuery.data
    if (deviceDraft || !candidate || !renewalLineIdFromUrl) return
    if (hydratedRenewalLineRef.current === renewalLineIdFromUrl) return

    hydratedRenewalLineRef.current = renewalLineIdFromUrl
    setSourceRenewalCandidate(candidate)
    setRenewalManualDevice(false)
    setRenewalCustomerLocked(true)
    setRenewalSerial(candidate.serial_number ?? '')
    setRenewalSim(candidate.sim_number ?? '')
    setRenewalUsername(candidate.username ?? '')
    if (candidate.customer_id) {
      setSelectedCustomer({
        id: candidate.customer_id,
        name: candidate.customer_name ?? '',
        phone: candidate.customer_phone ?? '',
        phone_2: candidate.customer_phone_2 ?? null,
      } as Customer)
      setCustomerSearch(candidate.customer_name ?? '')
    }
    setSearchParams({ contract_kind: 'subscription_renewal' }, { replace: true })
  }, [renewalHydrateQuery.data, renewalLineIdFromUrl, setSearchParams, deviceDraft])

  const referralRewardsQuery = useCustomerReferralRewards(selectedCustomer?.id)
  const usableCoupons = (referralRewardsQuery.data?.coupons ?? []).filter((coupon) => coupon.status === 'available')

  const debouncedDistributorSearch = useDebouncedValue(distributorSearch, 300)
  const debouncedCustomerSearch = useDebouncedValue(customerSearch, 300)
  const debouncedSalesRepSearch = useDebouncedValue(salesRepSearch, 300)

  const resolvedBranchId =
    transactionSource === 'branch'
      ? selectedBranch?.id ?? contextBranchId ?? ''
      : transactionSource === 'distributor'
        ? selectedDistributor?.branch_id ?? ''
        : selectedSalesRep?.branch_id ?? contextBranchId ?? ''

  const handleCustomerChange = (customer: Customer | null) => {
    setSelectedCustomerDevice(null)
    setRenewalManualDevice(false)
    setSourceRenewalCandidate(null)
    setSourceTransferInvoice(null)
    setSourceTransferDevice(null)
    setRenewalSerial('')
    setRenewalPhysicalSerial('')
    setRenewalSim('')
    setRenewalUsername('')
    setRenewalCustomerLocked(false)
    setConfirmExtension(false)
    appliedReferralCustomerId.current = null
    setSelectedCustomer(customer)
    setDistributorBalanceAmount(0)
    setCheckoutPaymentMethod('cash')
    setCheckoutAccountId('')
    setCheckoutSenderNumber('')
  }

  const referralSalesUserId = searchParams.get('sales_user_id') ?? ''
  const navSalesRep = (location.state as { referralSalesRep?: SalesRep } | null)?.referralSalesRep ?? null

  useEffect(() => {
    if (!fromReferralSale) return
    const salesUserId = Number(referralSalesUserId)
    let cancelled = false

    void (async () => {
      try {
        const { data: customer } = await api.get<Customer>(`/customers/${linkedSaleCustomerId}`, {
          params: { include: 'salesUser,branch,distributor' },
        })
        if (cancelled) return

        let salesRep: SalesRep | null = null
        if (Number.isFinite(salesUserId) && salesUserId > 0) {
          if (navSalesRep?.id === salesUserId) {
            salesRep = navSalesRep
          } else if (customer.sales_user?.id === salesUserId) {
            salesRep = {
              id: customer.sales_user.id,
              name: customer.sales_user.name,
              branch_id: customer.sales_user.branch_id,
            }
          } else {
            const { data } = await api.get<{ data: SalesRep[] }>('/sales-reps')
            salesRep = data.data.find((rep) => rep.id === salesUserId) ?? null
          }
        }
        if (!salesRep && customer.sales_user) {
          salesRep = {
            id: customer.sales_user.id,
            name: customer.sales_user.name,
            branch_id: customer.sales_user.branch_id,
          }
        }
        if (cancelled) return

        appliedReferralCustomerId.current = customer.id
        setSelectedCustomer(customer)
        setCustomerSearch(customer.name)
        if (salesRep) {
          setTransactionSource('sales')
          setSelectedSalesRep(salesRep)
          setSalesRepSearch(salesRep.name)
          setSelectedBranch(null)
          setSelectedDistributor(null)
          setBranchSearch('')
          setDistributorSearch('')
        }
      } catch {
        // Leave the form editable if the referred customer cannot be loaded.
      }
    })()

    return () => {
      cancelled = true
    }
  }, [
    fromReferralSale,
    linkedSaleCustomerId,
    referralSalesUserId,
    navSalesRep?.id,
    navSalesRep?.name,
    navSalesRep?.branch_id,
  ])

  useEffect(() => {
    if (
      appliedReferralCustomerId.current != null &&
      selectedCustomer?.id === appliedReferralCustomerId.current
    ) {
      return
    }
    if (!selectedCustomer?.sales_user_id) return

    let cancelled = false
    const applySalesRep = (customer: Customer) => {
      if (cancelled || !customer.sales_user) return
      setTransactionSource('sales')
      setSelectedSalesRep(customer.sales_user)
      setSalesRepSearch(customer.sales_user.name)
      setSelectedBranch(null)
      setSelectedDistributor(null)
      setBranchSearch('')
      setDistributorSearch('')
    }

    if (selectedCustomer.sales_user) {
      applySalesRep(selectedCustomer)
    } else {
      void api.get<Customer>(`/customers/${selectedCustomer.id}`, {
        params: { include: 'salesUser,branch,distributor' },
      }).then(({ data }) => {
        if (!cancelled) setSelectedCustomer(data)
      }).catch(() => {
        // Keep the source editable if customer details cannot be loaded.
      })
    }

    return () => { cancelled = true }
  }, [selectedCustomer])

  const handleTransactionSourceChange = (source: TransactionSource) => {
    if (source === transactionSource) return
    setTransactionSource(source)
    setSelectedBranch(null)
    setSelectedDistributor(null)
    setSelectedSalesRep(null)
    setBranchSearch('')
    setDistributorSearch('')
    setSalesRepSearch('')
    setDeviceLines((prev) => prev.map((line) => ({ ...line, technician: null })))
  }

  const branchesQuery = useQuery({
    queryKey: ['branches', 'pos'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 100, 'filter[is_active]': 1 },
      })
      return data.data
    },
  })

  const resolvedAdministrationId = useMemo(() => {
    const administrationFromBranch = (branch: Branch | null | undefined): number | '' => {
      if (!branch) return ''
      return branch.administration_id ?? ''
    }
    const branchFromId = (id: number | '' | undefined): Branch | null => {
      if (!id) return null
      if (selectedBranch?.id === id) return selectedBranch
      if (selectedDistributor?.branch_id === id && selectedDistributor.branch) {
        return selectedDistributor.branch
      }
      return branchesQuery.data?.find((b) => b.id === id) ?? null
    }

    if (transactionSource === 'branch' && selectedBranch) {
      return administrationFromBranch(selectedBranch) || contextDepartmentId || ''
    }
    if (transactionSource === 'distributor' && selectedDistributor) {
      const branch =
        selectedDistributor.branch ?? branchFromId(selectedDistributor.branch_id)
      return administrationFromBranch(branch) || contextDepartmentId || ''
    }
    if (transactionSource === 'sales' && selectedSalesRep?.branch_id) {
      return administrationFromBranch(branchFromId(selectedSalesRep.branch_id)) || contextDepartmentId || ''
    }
    if (resolvedBranchId) {
      return administrationFromBranch(branchFromId(resolvedBranchId)) || contextDepartmentId || ''
    }
    return contextDepartmentId ?? ''
  }, [
    transactionSource,
    selectedBranch,
    selectedDistributor,
    selectedSalesRep,
    resolvedBranchId,
    contextDepartmentId,
    branchesQuery.data,
  ])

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

  useEffect(() => {
    if (
      transactionSource === 'branch' &&
      !selectedBranch &&
      contextBranchId &&
      branchesQuery.data
    ) {
      const branch = branchesQuery.data.find((b) => b.id === contextBranchId)
      if (branch) setSelectedBranch(branch)
    }
  }, [transactionSource, selectedBranch, contextBranchId, branchesQuery.data])

  const distributorsQuery = useQuery({
    queryKey: ['distributors', 'pos', debouncedDistributorSearch],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 50,
        'filter[status]': 'active',
      }
      const q = debouncedDistributorSearch.trim()
      if (q) {
        if (/^\d+$/.test(q)) {
          params['filter[code]'] = q
        } else {
          params['filter[name]'] = q
        }
      }
      const { data } = await api.get<PaginatedResponse<Distributor>>('/distributors', { params })
      return data.data
    },
    enabled: transactionSource === 'distributor',
  })

  const customersQuery = useQuery({
    queryKey: ['customers', 'pos', debouncedCustomerSearch],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 50,
        include: 'salesUser,branch,distributor',
      }
      const q = debouncedCustomerSearch.trim()
      if (q) {
        params['filter[search]'] = q
      }
      const { data } = await api.get<PaginatedResponse<Customer>>('/customers', { params })
      return data.data
    },
    enabled: true,
  })

  const customerDevicesQuery = useQuery({
    queryKey: ['customers', selectedCustomer?.id, 'devices'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CustomerContractDevice[] }>(
        `/customers/${selectedCustomer!.id}/devices`,
      )
      return data.data ?? []
    },
    enabled: contractKind === 'subscription_renewal' && Boolean(selectedCustomer?.id),
  })

  useEffect(() => {
    if (contractKind !== 'subscription_renewal' || !selectedCustomer?.id) {
      return
    }
    if (customerDevicesQuery.isLoading) {
      return
    }

    const devices = customerDevicesQuery.data ?? []
    if (!isEditMode && sourceRenewalCandidate && !renewalManualDevice && !selectedCustomerDevice) {
      const match = matchCustomerDevice(devices, sourceRenewalCandidate)
      if (match) {
        setSelectedCustomerDevice(match)
        return
      }
    }

    if (!isEditMode && devices.length === 0 && !sourceRenewalCandidate && !selectedCustomerDevice) {
      setRenewalManualDevice(true)
      setSelectedCustomerDevice(null)
    }
  }, [
    contractKind,
    selectedCustomer?.id,
    customerDevicesQuery.isLoading,
    customerDevicesQuery.data,
    sourceRenewalCandidate,
    renewalManualDevice,
    selectedCustomerDevice,
    isEditMode,
  ])

  useEffect(() => {
    const invoice = editInvoiceQuery.data
    if (!invoice || invoice.contract_kind !== 'subscription_renewal' || !customerDevicesQuery.isSuccess) return
    if (hydratedRenewalDeviceRef.current === invoice.id) return
    hydratedRenewalDeviceRef.current = invoice.id

    const line = invoice.lines?.find((item) => item.line_type === 'device' || Boolean(item.product_unit_id || item.serial_number))
    if (!line) return
    const device = matchInvoiceRenewalDevice(customerDevicesQuery.data, line)
    if (device) setSelectedCustomerDevice(device)
  }, [editInvoiceQuery.data, customerDevicesQuery.isSuccess, customerDevicesQuery.data])

  const salesRepsQuery = useQuery({
    queryKey: ['sales-reps', 'pos', debouncedSalesRepSearch],
    queryFn: async () => {
      const params: Record<string, string> = {}
      const q = debouncedSalesRepSearch.trim()
      if (q) params.search = q
      const { data } = await api.get<{ data: SalesRep[] }>('/sales-reps', { params })
      return data.data
    },
    enabled: transactionSource === 'sales',
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'pos', resolvedAdministrationId],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        per_page: 100,
        'filter[status]': 'active',
      }
      if (resolvedAdministrationId) params['filter[administration_id]'] = resolvedAdministrationId
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { ...params, include: 'section,job' },
      })
      return eligibleTechnicians(data.data)
    },
    enabled: Boolean(resolvedAdministrationId) || Boolean(warehouseId),
  })

  const productQuery = useQuery({
    queryKey: ['gps-product'],
    queryFn: async () => {
      const { data } = await api.get<GpsProduct>('/gps-product')
      return data
    },
  })

  const stockQuery = useQuery({
    queryKey: ['gps-stock', 'pos', warehouseId],
    queryFn: async () => {
      const { data } = await api.get<GpsStock>('/gps-stock', {
        params: { 'filter[warehouse_id]': warehouseId },
      })
      return data
    },
    enabled: Boolean(warehouseId),
  })

  const unitsQuery = useQuery({
    queryKey: ['product-units', 'pos', warehouseId],
    queryFn: async () => {
      const units: ProductUnit[] = []
      let page = 1
      let lastPage: number
      do {
        const { data } = await api.get<PaginatedResponse<ProductUnit>>('/product-units', {
          params: { per_page: 100, page, 'filter[warehouse_id]': warehouseId, 'filter[sellable_for_sale]': 1 },
        })
        units.push(...data.data)
        lastPage = data.last_page
        page += 1
      } while (page <= lastPage)
      return units
    },
    enabled: Boolean(warehouseId),
  })


  const manualDeviceEntry = allowsManualDeviceEntry(contractKind)
  useEffect(() => {
    if (manualDeviceEntry || !warehouseId || !unitsQuery.isSuccess || unitsQuery.isFetching) return
    const units = [...unitsQuery.data].sort((a, b) => a.id - b.id)
    setDeviceLines((previous) => {
      const used = new Set<number>()
      let changed = false
      const next = previous.map((line) => {
        const currentIsAvailable =
          line.productUnitId != null &&
          units.some((candidate) => candidate.id === line.productUnitId && !used.has(candidate.id))
        if (!executionBranchChanged && currentIsAvailable) {
          used.add(line.productUnitId!)
          return line
        }
        if (!executionBranchChanged && line.productUnitId == null) {
          return line
        }
        const unit = units.find((candidate) => candidate.id === line.productUnitId && !used.has(candidate.id))
          ?? units.find((candidate) => !used.has(candidate.id))
        if (unit) used.add(unit.id)
        if (line.productUnitId === unit?.id && line.imei === unit?.imei) return line
        changed = true
        return { ...line, productUnitId: unit?.id, imei: unit?.imei }
      })
      return changed ? next : previous
    })
  }, [executionBranchChanged, manualDeviceEntry, warehouseId, unitsQuery.data, unitsQuery.isSuccess, unitsQuery.isFetching])

  const cashAnnual = Number(
    productQuery.data?.cash_annual_price ??
      productQuery.data?.cash_price ??
      productQuery.data?.sell_price ??
      0,
  )
  const cashPrice = cashAnnual
  const installmentPrice = Number(
    productQuery.data?.installment_price ?? productQuery.data?.sell_price ?? 0,
  )
  const activeRenewalType = deviceLines[0]?.renewalType ?? 'annual'
  const annualRenewalPrice = Number(productQuery.data?.annual_renewal_price ?? 0)
  const renewalReferencePrice =
    activeRenewalType === 'permanent'
      ? subscriptionRenewalUnitPrice(cashAnnual)
      : annualRenewalPrice
  const available = stockQuery.data?.available ?? unitsQuery.data?.length ?? 0
  const maxQuantity =
    contractKind === 'subscription_renewal' || contractKind === 'ownership_transfer'
      ? 1
      : manualDeviceEntry
        ? 99
        : allowNegativeInventory
          ? 999
          : available

  const sourceTransferRenewalType = useMemo((): 'annual' | 'permanent' => {
    if (sourceTransferInvoice) {
      const sourceLine = sourceTransferInvoice.lines?.find(
        (line) =>
          line.line_type === 'device' ||
          Boolean(line.serial_number || line.sim_number || line.product_unit_id),
      )
      const fromLine = sourceLine?.renewal_type
      if (fromLine === 'annual' || fromLine === 'permanent') {
        return fromLine
      }
      const fromInvoice = sourceTransferInvoice.renewal_type
      if (fromInvoice === 'annual' || fromInvoice === 'permanent') {
        return fromInvoice
      }
    }
    if (
      sourceTransferDevice?.renewal_type === 'annual' ||
      sourceTransferDevice?.renewal_type === 'permanent'
    ) {
      return sourceTransferDevice.renewal_type
    }
    return 'annual'
  }, [sourceTransferInvoice, sourceTransferDevice])

  const subscriptionUpgradeAmount = useMemo(() => {
    if (contractKind !== 'ownership_transfer') {
      return 0
    }
    const targetRenewalType = deviceLines[0]?.renewalType ?? 'annual'
    if (deviceDraft?.transferServicePrices && sourceTransferInvoice?.id === deviceDraft.sourceTransferInvoice?.id && sourceTransferDevice?.id === deviceDraft.sourceTransferDevice?.id && targetRenewalType === deviceDraft.deviceLines[0]?.renewalType) return deviceDraft.transferServicePrices.subscriptionUpgradeAmount
    return ownershipTransferLifetimeUpgradeAmount(
      productQuery.data,
      sourceTransferRenewalType,
      targetRenewalType,
    )
  }, [contractKind, deviceLines, productQuery.data, sourceTransferRenewalType, deviceDraft, sourceTransferInvoice, sourceTransferDevice])

  const transferServicesTotal = useMemo(() => {
    const base = ownershipFeeAmount + subscriptionUpgradeAmount
    if (!transferIncludeDisassemblyAndAssembly) return base
    return base + uninstallFeeAmount + installationFeeAmount
  }, [
    ownershipFeeAmount,
    subscriptionUpgradeAmount,
    transferIncludeDisassemblyAndAssembly,
    uninstallFeeAmount,
    installationFeeAmount,
  ])

  useEffect(() => {
    if (deviceDraft && (!servicesQuery.isSuccess || servicesQuery.isFetching)) return
    if (transferDownPayment > transferServicesTotal) {
      setTransferDownPayment(transferServicesTotal)
    }
  }, [transferServicesTotal, transferDownPayment, deviceDraft, servicesQuery.isSuccess, servicesQuery.isFetching])

  useEffect(() => {
    if (isEditMode) return
    if (quantity <= 0) {
      setDeviceLines([])
      return
    }
    if (!productQuery.isSuccess && contractKind !== 'ownership_transfer') {
      return
    }

    const units = unitsQuery.data ?? []
    setDeviceLines((prev) => {
      const next: DeviceLineDraft[] = []
      for (let i = 0; i < quantity; i++) {
        const existing = prev[i]
        const unit = manualDeviceEntry ? undefined : units[i]
        const defaultTerm = contractKind === 'subscription_renewal' ? 'cash' : 'installment'
        const paymentTerm = existing?.paymentTerm ?? defaultTerm
        const renewalType = existing?.renewalType ?? 'annual'
        const priceForTerm = productQuery.data
          ? resolveGpsUnitPrice(productQuery.data, {
              contractKind,
              paymentTerm,
              renewalType,
            })
          : paymentTerm === 'cash'
            ? contractKind === 'subscription_renewal'
              ? renewalType === 'permanent'
                ? subscriptionRenewalUnitPrice(cashAnnual)
                : annualRenewalPrice
              : contractKind === 'ownership_transfer'
                ? 0
                : cashPrice
            : contractKind === 'subscription_renewal'
              ? renewalType === 'permanent'
                ? subscriptionRenewalUnitPrice(cashAnnual)
                : annualRenewalPrice
              : contractKind === 'ownership_transfer'
                ? 0
                : installmentPrice
        if (existing && restoredLineKeys.current.has(existing.key)) {
          next.push(productQuery.data && contractKind !== 'ownership_transfer'
            ? repriceDeviceLine(existing, priceForTerm, minDownPercent, maxInstallmentCount)
            : existing)
        } else if (existing) {
          next.push({
            ...repriceDeviceLine(existing, priceForTerm, minDownPercent, maxInstallmentCount),
            productUnitId: manualDeviceEntry ? undefined : unit?.id ?? existing.productUnitId,
            imei: manualDeviceEntry ? undefined : unit?.imei ?? existing.imei,
            unitPrice: priceForTerm,
            serialNumber: manualDeviceEntry
              ? existing.serialNumber
              : existing.serialNumber || unit?.serial_number || '',
          })
        } else {
          next.push(
            createDeviceLine(priceForTerm, manualDeviceEntry ? undefined : unit, {
              contractDate,
              minDownPercent,
              defaultPaymentTerm: defaultTerm,
            }),
          )
        }
      }
      return next
    })
  }, [
    quantity,
    cashPrice,
    cashAnnual,
    annualRenewalPrice,
    installmentPrice,
    unitsQuery.data,
    contractDate,
    minDownPercent,
    contractKind,
    manualDeviceEntry,
    productQuery.data,
    productQuery.isSuccess,
    maxInstallmentCount,
    isEditMode,
  ])

  useEffect(() => {
    if (contractKind !== 'ownership_transfer') {
      return
    }

    if (restoredOwnershipSource.current && (restoredOwnershipSource.current === sourceTransferInvoice || restoredOwnershipSource.current === sourceTransferDevice)) return
    restoredOwnershipSource.current = null
    if (sourceTransferInvoice) {
      const sourceLine = sourceTransferInvoice.lines?.find(
        (line) =>
          line.line_type === 'device' ||
          Boolean(line.serial_number || line.sim_number || line.product_unit_id),
      )

      setQuantity(1)
      setDeviceLines([
        {
          ...createDeviceLine(0, undefined, { contractDate, minDownPercent }),
          serialNumber: sourceLine?.serial_number ?? '',
          simNumber: sourceLine?.sim_number ?? '',
          username: sourceLine?.username || sourceLine?.serial_number || '',
          paymentTerm: 'cash',
          unitPrice: 0,
          downPayment: 0,
          vehicleType: sourceLine?.vehicle_type ?? '',
          vehiclePlateLetters: sourceLine?.vehicle_plate_letters ?? '',
          vehiclePlateNumbers: sourceLine?.vehicle_plate_numbers ?? '',
          chassisNumber: sourceLine?.chassis_number ?? '',
          engineNumber: sourceLine?.engine_number ?? '',
          renewalType: sourceLine?.renewal_type ?? 'annual',
          subscriptionRenewalDate:
            sourceLine?.subscription_renewal_date ||
            sourceTransferInvoice?.subscription_renewal_date ||
            sourceTransferInvoice?.invoice_date ||
            '',
        },
      ])
      return
    }

    if (!sourceTransferDevice) {
      return
    }

    const identity = identityFromCustomerDevice(sourceTransferDevice)
    setQuantity(1)
    setDeviceLines((prev) => {
      const existing = prev[0] ?? createDeviceLine(0, undefined, { contractDate, minDownPercent })
      return [
        {
          ...applyContractDeviceIdentity(existing, identity),
          paymentTerm: 'cash',
          unitPrice: 0,
          downPayment: 0,
        },
      ]
    })
  }, [sourceTransferInvoice, sourceTransferDevice, contractKind, contractDate, minDownPercent])

  const applyRenewalIdentityToLines = (identity: {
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
  }) => {
    const renewalType = deviceLines[0]?.renewalType ?? 'annual'
    const price = isEditMode && deviceLines[0]
      ? deviceLines[0].unitPrice
      : productQuery.data
      ? resolveGpsUnitPrice(productQuery.data, {
          contractKind: 'subscription_renewal',
          paymentTerm: deviceLines[0]?.paymentTerm ?? 'cash',
          renewalType,
        })
      : renewalType === 'permanent'
        ? subscriptionRenewalUnitPrice(cashAnnual)
        : annualRenewalPrice

    setQuantity(1)
    setDeviceLines((prev) => {
      const existing = prev[0]
      const base = existing
        ? { ...existing, unitPrice: price }
        : createDeviceLine(price, undefined, { contractDate, minDownPercent, defaultPaymentTerm: 'cash' })
      return [applyContractDeviceIdentity(base, identity)]
    })
  }

  const handleSelectRenewalDevice = (device: CustomerContractDevice) => {
    const identity = identityFromCustomerDevice(device)
    setSelectedCustomerDevice(device)
    setRenewalManualDevice(false)
    setConfirmExtension(false)
    setRenewalSerial(identity.serialNumber)
    setRenewalPhysicalSerial(identity.physicalSerial)
    setRenewalSim(identity.simNumber)
    setRenewalUsername(identity.username)
    const candidate = selectedCustomer ? candidateFromCustomerDevice(device, selectedCustomer) : null
    setSourceRenewalCandidate(candidate?.sales_invoice_id === editInvoiceId
      ? editInvoiceQuery.data ? sourceCandidateFromRenewalInvoice(editInvoiceQuery.data) : null
      : candidate)
    if (candidate?.sales_invoice_id || device.sales_invoice_id) {
      setRenewalCustomerLocked(true)
    }
    applyRenewalIdentityToLines(identity)
  }

  const handleManualRenewalDevice = () => {
    setSelectedCustomerDevice(null)
    setRenewalManualDevice(true)
    setSourceRenewalCandidate(null)
    setDeviceLines([])
    setQuantity(0)
  }

  const handleClearRenewalDevice = () => {
    setSelectedCustomerDevice(null)
    setRenewalManualDevice(false)
    setSourceRenewalCandidate(null)
    setRenewalSerial('')
    setRenewalPhysicalSerial('')
    setRenewalSim('')
    setRenewalUsername('')
    setDeviceLines([])
    setQuantity(0)
  }

  const patchRenewalIdentity = (patch: {
    serialNumber?: string
    physicalSerial?: string
    simNumber?: string
    username?: string
  }) => {
    const nextSerial = patch.serialNumber ?? renewalSerial
    const nextPhysical = patch.physicalSerial ?? renewalPhysicalSerial
    const nextSim = patch.simNumber ?? renewalSim
    const nextUsername = patch.username ?? renewalUsername
    setRenewalSerial(nextSerial)
    setRenewalPhysicalSerial(nextPhysical)
    setRenewalSim(nextSim)
    setRenewalUsername(nextUsername)
    if (selectedCustomerDevice && !renewalManualDevice) {
      applyRenewalIdentityToLines({
        productUnitId: selectedCustomerDevice.product_unit_id ?? undefined,
        serialNumber: nextSerial,
        physicalSerial: nextPhysical,
        simNumber: nextSim,
        username: nextUsername,
      })
    }
  }

  const registerRenewalDeviceMutation = useMutation({
    mutationFn: async (payload: RegisterCustomerDevicePayload) => {
      const { data } = await api.post<{ data: CustomerContractDevice }>(
        `/customers/${selectedCustomer!.id}/devices`,
        payload,
      )
      return data.data
    },
    onSuccess: (device) => {
      queryClient.invalidateQueries({ queryKey: ['customers', selectedCustomer?.id, 'devices'] })
      handleSelectRenewalDevice(device)
    },
  })

  useEffect(() => {
    if (isEditMode) return
    if (contractKind !== 'subscription_renewal' || !sourceRenewalCandidate) {
      return
    }

    if (restoredRenewalSource.current && restoredRenewalSource.current === sourceRenewalCandidate) return
    restoredRenewalSource.current = null
    const renewalType = deviceLines[0]?.renewalType ?? 'annual'
    const price = productQuery.data
      ? resolveGpsUnitPrice(productQuery.data, {
          contractKind: 'subscription_renewal',
          paymentTerm: deviceLines[0]?.paymentTerm ?? 'cash',
          renewalType,
        })
      : renewalType === 'permanent'
        ? subscriptionRenewalUnitPrice(cashAnnual)
        : annualRenewalPrice

    setQuantity(1)
    setRenewalSerial(sourceRenewalCandidate.serial_number ?? '')
    setRenewalSim(sourceRenewalCandidate.sim_number ?? '')
    setRenewalUsername(sourceRenewalCandidate.username ?? '')
    if (sourceRenewalCandidate.customer_id && !selectedCustomer) {
      setSelectedCustomer({
        id: sourceRenewalCandidate.customer_id,
        name: sourceRenewalCandidate.customer_name ?? '',
        phone: sourceRenewalCandidate.customer_phone ?? '',
        phone_2: sourceRenewalCandidate.customer_phone_2 ?? null,
      } as Customer)
    }

    setDeviceLines((prev) => {
      const existing = prev[0]
      const base = existing
        ? { ...existing, unitPrice: price }
        : createDeviceLine(price, undefined, { contractDate, minDownPercent, defaultPaymentTerm: 'cash' })

      return [
        {
          ...base,
          serialNumber: sourceRenewalCandidate.serial_number ?? '',
          simNumber: sourceRenewalCandidate.sim_number ?? '',
          username: sourceRenewalCandidate.username ?? '',
          vehicleType: (sourceRenewalCandidate.vehicle_type as DeviceLineDraft['vehicleType']) ?? '',
          vehiclePlateLetters: sourceRenewalCandidate.vehicle_plate_letters ?? '',
          vehiclePlateNumbers: sourceRenewalCandidate.vehicle_plate_numbers ?? '',
          chassisNumber: sourceRenewalCandidate.chassis_number ?? '',
          engineNumber: sourceRenewalCandidate.engine_number ?? '',
          // Keep user's annual/permanent choice once they change it.
          renewalType: existing?.renewalType ?? 'annual',
        },
      ]
    })
    // Only re-run when the candidate or pricing inputs change — not on every line edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: preserve renewalType edits
  }, [
    isEditMode,
    sourceRenewalCandidate,
    contractKind,
    contractDate,
    minDownPercent,
    productQuery.data,
    cashAnnual,
    annualRenewalPrice,
  ])

  const grossInstallationFeePerUnit =
    contractKind === 'new_contract' && enableInstallationFee && applyInstallationFee
      ? Number(installationFee)
      : 0
  const netInstallationFeePerUnit = Math.max(0, grossInstallationFeePerUnit - feeDiscountAmount)
  const netInstallationFeeTotal = netInstallationFeePerUnit * deviceLines.length
  const transportationFeeAmount =
    contractKind === 'new_contract' && deviceLines.length > 0 && applyTransportationFee
      ? Math.max(0, Number(transportationFee) || 0)
      : 0

  const devicesSubtotal = deviceLines.reduce((sum, line) => sum + lineNetTotal(line), 0)
  const isOwnershipTransfer = contractKind === 'ownership_transfer'
  const totalEstimate = isOwnershipTransfer
    ? transferServicesTotal
    : devicesSubtotal + netInstallationFeeTotal

  const paidAtCheckout = useMemo(() => {
    if (isOwnershipTransfer) {
      return transferPaymentTerm === 'cash' ? transferServicesTotal : transferDownPayment
    }
    let paid = netInstallationFeeTotal + transportationFeeAmount
    for (const line of deviceLines) {
      const net = lineNetTotal(line)
      paid += linePaidNow(line.paymentTerm, line.cashSchedule, net, line.downPayment)
    }
    return paid
  }, [
    isOwnershipTransfer,
    transferServicesTotal,
    transferPaymentTerm,
    transferDownPayment,
    deviceLines,
    netInstallationFeeTotal,
    transportationFeeAmount,
  ])

  const customerDistributorQuery = useQuery({
    queryKey: ['customer', selectedCustomer?.id, 'distributor-profile-pos'],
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

  const needsCheckoutPayment = !isEditMode && paidAtCheckout - distributorBalanceAmount > 0.009
  const checkoutPaymentError = checkoutPayment.paymentError(needsCheckoutPayment)

  const hasTransferSource = Boolean(sourceTransferInvoice || sourceTransferDevice)
  const deviceLineValidationOptions = useMemo(
    () => ({
      requireTechnician: contractKind !== 'subscription_renewal' && !isOwnershipTransfer,
      skipPayment: isOwnershipTransfer,
      requireVehicle: contractKind === 'new_contract',
    }),
    [contractKind, isOwnershipTransfer],
  )
  const replacementIncomplete = executionBranchChanged && !manualDeviceEntry && (
    !warehouseId || unitsQuery.isFetching || unitsQuery.isError ||
    deviceLines.some((line) => !unitsQuery.data?.some((unit) => unit.id === line.productUnitId)) ||
    new Set(deviceLines.map((line) => line.productUnitId)).size !== deviceLines.length
  )
  const allLinesValid = deviceLines.every(
    (line) =>
      validateDeviceLine(line, minDownPercent, maxInstallmentCount, deviceLineValidationOptions)
        .valid,
  )

  useEffect(() => {
    if (isEditMode || deviceDraft || !servicesQuery.isSuccess) return
    setInstallationFee(defaultInstallationFee)
  }, [defaultInstallationFee, isEditMode, servicesQuery.isSuccess, deviceDraft])

  const transferServicePrices = useMemo(() => ({ ownershipFeeAmount, uninstallFeeAmount, installationFeeAmount, subscriptionUpgradeAmount }), [ownershipFeeAmount, uninstallFeeAmount, installationFeeAmount, subscriptionUpgradeAmount])
  const pricedDeviceLines = useMemo(() => {
    if (!productQuery.data || isEditMode || contractKind === 'ownership_transfer') return deviceLines
    return deviceLines.map((line) => repriceDeviceLine(line, resolveGpsUnitPrice(productQuery.data, {
      contractKind, paymentTerm: line.paymentTerm, renewalType: line.renewalType,
    }), minDownPercent, maxInstallmentCount))
  }, [deviceLines, productQuery.data, isEditMode, contractKind, minDownPercent, maxInstallmentCount])

  const deviceDraftSnapshot = useMemo<DeviceContractDraft>(
    () => ({
      transferServicePrices,
      warehouseId: contextRestored ? warehouseId : deviceDraft?.warehouseId ?? warehouseId,
      contextBranchId: contextRestored ? contextBranchId : deviceDraft?.contextBranchId ?? contextBranchId,
      contextDepartmentId: contextRestored ? contextDepartmentId : deviceDraft?.contextDepartmentId ?? contextDepartmentId,
      sourceTransferDevice,
      selectedCustomerDevice,
      renewalManualDevice,
      renewalSerial,
      renewalPhysicalSerial,
      renewalSim,
      renewalUsername,
      renewalCustomerLocked,
      transferIncludeDisassemblyAndAssembly,
      transferPaymentTerm,
      transferDownPayment,
      transferInstallmentCount,
      transferIntervalType,
      transferFirstDueDate,
      userEdited,

      contractKind,
      sourceTransferInvoice,
      sourceRenewalCandidate,
      transactionSource,
      branchSearch,
      selectedBranch,
      distributorSearch,
      selectedDistributor,
      salesRepSearch,
      selectedSalesRep,
      customerSearch,
      selectedCustomer,
      quantity,
      deviceLines: pricedDeviceLines,
      applyInstallationFee,
      installationFee,
      applyTransportationFee,
      transportationFee,
      feeDiscountAmount,
      feeDiscountPercent,
      contractDate,
      selectedPromotionId,
      distributorBalanceAmount,
      checkoutPaymentMethod,
      checkoutAccountId,
      checkoutSenderNumber,
    }),
    [
      transferServicePrices,
      contextRestored,
      deviceDraft,
      warehouseId,
      contextBranchId,
      contextDepartmentId,
      sourceTransferDevice,
      selectedCustomerDevice,
      renewalManualDevice,
      renewalSerial,
      renewalPhysicalSerial,
      renewalSim,
      renewalUsername,
      renewalCustomerLocked,
      transferIncludeDisassemblyAndAssembly,
      transferPaymentTerm,
      transferDownPayment,
      transferInstallmentCount,
      transferIntervalType,
      transferFirstDueDate,
      userEdited,
      contractKind,
      sourceTransferInvoice,
      sourceRenewalCandidate,
      transactionSource,
      branchSearch,
      selectedBranch,
      distributorSearch,
      selectedDistributor,
      salesRepSearch,
      selectedSalesRep,
      customerSearch,
      selectedCustomer,
      quantity,
      pricedDeviceLines,
      applyInstallationFee,
      installationFee,
      applyTransportationFee,
      transportationFee,
      feeDiscountAmount,
      feeDiscountPercent,
      contractDate,
      selectedPromotionId,
      distributorBalanceAmount,
      checkoutPaymentMethod,
      checkoutAccountId,
      checkoutSenderNumber,
    ],
  )

  const restoredPriceUpdates = deviceDraft && !isEditMode && deviceDraft.contractKind === contractKind && productQuery.isSuccess
    ? pricedDeviceLines.flatMap((line, index) => {
        const saved = deviceDraft.deviceLines.find((item) => item.key === line.key)
        return saved && Math.abs(saved.unitPrice - line.unitPrice) > 0.009
          ? [`تم تحديث سعر الجهاز رقم ${index + 1} من ${saved.unitPrice} إلى ${line.unitPrice} ج.م وفق السعر الحالي، وإعادة حساب المقدم وجدول السداد.`]
          : []
      })
    : []

  const draftMeaningful = isDeviceContractDraftMeaningful(deviceDraftSnapshot) && Boolean(
    userEdited || selectedCustomer || customerSearch.trim() || selectedDistributor || selectedSalesRep ||
    sourceTransferInvoice || sourceTransferDevice || sourceRenewalCandidate ||
    deviceLines.some((line) => line.username.trim() || line.simNumber.trim() || line.technician || line.vehicleType),
  )

  useEffect(() => {
    if (!deviceDraft || isEditMode || draftUserId == null || contextRestored) return
    let cancelled = false
    const restore = async () => {
      try {
        const savedWarehouseId = deviceDraft.warehouseId
        const context = useAuthStore.getState()
        if (!context.warehouseId && savedWarehouseId) {
          const { data: warehouse } = await api.get<Warehouse>(`/warehouses/${savedWarehouseId}`)
          if (cancelled) return
          const currentContext = useAuthStore.getState()
          if (!currentContext.warehouseId && warehouse.is_active !== false && warehouse.branch_id === currentContext.branchId) {
            useAuthStore.getState().setWarehouseId(savedWarehouseId)
          }
        }
        if (cancelled) return
        setContextRestored(true)
      } catch (error) {
        if (!cancelled) {
          const failure = posContextFailure(error)
          setRestoreContextError(failure.message)
          setRestoreContextUnavailable(failure.unavailable)
        }
      }
    }
    void restore()
    return () => { cancelled = true }
  }, [deviceDraft, draftUserId, isEditMode, user, restoreAttempt, contextRestored])

  const checkoutMutation = useMutation({
    mutationFn: async (payload: CheckoutPayload) => {
      await assertCheckoutIdentitiesAvailable(
        payload.contract_kind,
        payload.lines,
        isEditMode ? editInvoiceId ?? undefined : undefined,
      )
      if (isEditMode && editInvoiceId) {
        const { data } = await api.put<SalesInvoice>(`/sales-invoices/${editInvoiceId}`, payload)
        return data
      }
      const { data } = await api.post<SalesInvoice>('/sales-invoices/checkout', payload)
      return data
    },
    onSuccess: (invoice) => {
      if (!isEditMode && draftUserId != null && resumedContract) {
        try { useSuspendedPosStore.getState().remove(draftUserId, resumedContract.id) }
        catch { window.alert('تم تسجيل التعاقد بنجاح، لكن تعذر إزالته من قائمة المعلّقات. لا تسجّله مرة أخرى.') }
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['gps-stock'] })
      queryClient.invalidateQueries({ queryKey: ['product-units'] })
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['installments'] })
      queryClient.invalidateQueries({ queryKey: ['sales-invoices', 'renewal-candidates'] })
      queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
      const reconciliationReturn = searchParams.get('return_url')
      if (!isEditMode && reconciliationReturn?.startsWith('/review/daily-reconciliation/')) {
        void queryClient.invalidateQueries({ queryKey: ['daily-reconciliation'] })
        navigate(reconciliationReturn)
        return
      }
      if (isEditMode) {
        navigate(`/contracts/${invoice.id}`)
      } else {
        void autoPrintInvoicePaymentReceipt(invoice)
        setSearchParams({}, { replace: true })
        onCheckoutComplete(invoice)
      }
    },
  })

  const confirmSuspendCurrent = () => {
    if (isEditMode || draftUserId == null || !draftMeaningful || checkoutMutation.isPending) return
    try {
      useSuspendedPosStore.getState().park(draftUserId, draftIdentity.id, deviceDraftSnapshot)
      setSuspendConfirmOpen(false)
      setDraftError('')
      setSearchParams({}, { replace: true })
      onSessionChange()
    } catch {
      setSuspendConfirmOpen(false)
      setDraftError('تعذر حفظ التعاقد المعلّق. لم يتم تفريغ الفورم؛ تحقق من مساحة التخزين وحاول مجددًا.')
    }
  }
  const requestResumeSuspended = (entry: SuspendedPosContract) => {
    if (draftUserId == null || checkoutMutation.isPending) return
    if (draftMeaningful) {
      setPendingResumeTarget(entry)
      return
    }
    setSuspendedOpen(false)
    setPendingResumeTarget(null)
    setSearchParams({}, { replace: true })
    onResumeContract(entry)
  }
  const completeResumeSuspended = (entry: SuspendedPosContract, parkCurrentFirst: boolean) => {
    if (draftUserId == null || checkoutMutation.isPending) return
    if (parkCurrentFirst && draftMeaningful) {
      try {
        useSuspendedPosStore.getState().park(draftUserId, draftIdentity.id, deviceDraftSnapshot)
      } catch {
        setDraftError('تعذر تعليق التعاقد الحالي. لم يتم استبدال الفورم؛ تحقق من مساحة التخزين.')
        return
      }
    }
    setSuspendedOpen(false)
    setPendingResumeTarget(null)
    setDraftError('')
    setSearchParams({}, { replace: true })
    onResumeContract(entry)
  }
  const clearActiveForm = () => {
    if (isEditMode) { resetDeviceForm(); return }
    if (checkoutMutation.isPending) return
    resetDeviceForm()
    setSearchParams({}, { replace: true })
    onSessionChange()
  }

  const [pricesAcknowledged, setPricesAcknowledged] = useState(false)
  const restoreCustomerQuery = useQuery({
    queryKey: ['pos-restored-customer', selectedCustomer?.id, draftIdentity.id],
    queryFn: async () => (await api.get<Customer>(`/customers/${selectedCustomer!.id}`)).data,
    enabled: Boolean(deviceDraft && !isEditMode && selectedCustomer?.id),
    staleTime: 0,
  })
  const restoreWarehouseQuery = useQuery({
    queryKey: ['pos-restored-warehouse', warehouseId],
    queryFn: async () => (await api.get<Warehouse>(`/warehouses/${warehouseId}`)).data,
    enabled: Boolean(deviceDraft && !isEditMode && warehouseId && contextRestored),
  })
  const restoredSourceInvoiceId = sourceTransferInvoice?.id ?? sourceTransferDevice?.sales_invoice_id ?? sourceRenewalCandidate?.sales_invoice_id
  const restoreSourceQuery = useQuery({
    queryKey: ['pos-restored-source-invoice', restoredSourceInvoiceId],
    queryFn: async () => (await api.get<SalesInvoice>(`/sales-invoices/${restoredSourceInvoiceId}`)).data,
    enabled: Boolean(deviceDraft && !isEditMode && restoredSourceInvoiceId),
  })
  const restoration = deviceDraft && !isEditMode ? inspectPosDraftRestoration(deviceDraftSnapshot, {
    branches: branchesQuery.isSuccess ? branchesQuery.data.filter((branch) => canAccessBranch(user, branch)) : undefined,
    warehouses: restoreWarehouseQuery.isSuccess ? [restoreWarehouseQuery.data] : undefined,
    units: unitsQuery.isSuccess ? unitsQuery.data : undefined, product: productQuery.data,
  }) : { issues: [], priceWarnings: [] }
  if (deviceDraft && !isEditMode && servicesQuery.isSuccess) {
    if (contractKind === 'new_contract' && applyInstallationFee && Math.abs(installationFee - defaultInstallationFee) > 0.009) restoration.priceWarnings.push(`رسوم التركيب المحفوظة ${installationFee} ج.م؛ الرسوم الحالية ${defaultInstallationFee} ج.م.`)
    if (contractKind === 'ownership_transfer') {
      const currentOwnershipFee = Number(ownershipTransferService?.cash_price ?? ownershipTransferService?.default_price ?? 200)
      if (Math.abs(ownershipFeeAmount - currentOwnershipFee) > 0.009) restoration.priceWarnings.push(`رسوم نقل الملكية المحفوظة ${ownershipFeeAmount} ج.م؛ الرسوم الحالية ${currentOwnershipFee} ج.م.`)
      if (transferIncludeDisassemblyAndAssembly) {
        const currentUninstall = Number(uninstallService?.cash_price ?? uninstallService?.default_price ?? 100)
        const currentInstall = Number(installationServiceForTransfer?.cash_price ?? installationServiceForTransfer?.default_price ?? 500)
        if (Math.abs(uninstallFeeAmount - currentUninstall) > 0.009 || Math.abs(installationFeeAmount - currentInstall) > 0.009) restoration.priceWarnings.push('رسوم الفك أو التركيب تغيّرت منذ تعليق هذا التعاقد.')
      }
    }
    if (contractKind === 'subscription_renewal' && selectedCustomerDevice && customerDevicesQuery.isSuccess && !customerDevicesQuery.data.some((device) => device.product_unit_id === selectedCustomerDevice.product_unit_id && device.id === selectedCustomerDevice.id)) restoration.issues.push('الجهاز المحفوظ لم يعد ضمن أجهزة العميل المتاحة. أعد اختيار جهاز العميل.')
    if (restoreSourceQuery.data && ['cancelled', 'returned', 'transferred'].includes(restoreSourceQuery.data.contract_status || '')) restoration.issues.push('التعاقد الأصلي لم يعد متاحًا لإتمام هذه العملية. أعد اختيار المصدر.')
    if (employeesQuery.isSuccess && deviceLines.some((line) => line.technician && !employeesQuery.data.some((employee) => employee.id === line.technician!.id))) restoration.issues.push('أحد الفنيين المختارين لم يعد ضمن الفنيين المتاحين لهذا المصدر. أعد اختياره.')
  }
  const restoreChecking = Boolean(deviceDraft && !isEditMode && (
    (!contextRestored && !restoreContextError) ||
    (restoredSourceInvoiceId && restoreSourceQuery.isPending) ||
    branchesQuery.isPending || servicesQuery.isPending || productQuery.isPending ||
    (warehouseId && contextRestored && restoreWarehouseQuery.isPending) ||
    (warehouseId && (unitsQuery.isPending || stockQuery.isPending)) ||
    (selectedCustomer && restoreCustomerQuery.isPending)
  ))
  const restoreUnavailable = Boolean(deviceDraft && !isEditMode && (restoreContextError || restoreSourceQuery.isError || restoreWarehouseQuery.isError || servicesQuery.isError || branchesQuery.isError || productQuery.isError || unitsQuery.isError || restoreCustomerQuery.isError || restoreCustomerQuery.data?.status === 'blocked'))
  const devicePricesPending = pricedDeviceLines.some((line, index) => line !== deviceLines[index])
  const restoreBlocked = devicePricesPending || restoreChecking || restoreUnavailable || restoration.issues.length > 0 || (restoration.priceWarnings.length > 0 && !pricesAcknowledged)

  const updateDeviceLine = (index: number, line: DeviceLineDraft) => {
    setDeviceLines((prev) => prev.map((item, i) => (i === index ? line : item)))
  }

  const handleCheckout = (e: FormEvent) => {
    e.preventDefault()
    if (checkoutMutation.isPending || restoreBlocked) return
    setSubmitAttempted(true)
    const customerId = selectedCustomer?.id
    const isRenewal = contractKind === 'subscription_renewal'
    const sourceReady =
      isRenewal ||
      (transactionSource === 'branch'
        ? Boolean(selectedBranch)
        : transactionSource === 'distributor'
          ? Boolean(selectedDistributor)
          : Boolean(selectedSalesRep))
    if (!customerId || !sourceReady || deviceLines.length === 0) return
    if (!manualDeviceEntry && !warehouseId && !isEditMode) return
    if (!manualDeviceEntry && !allowNegativeInventory && !isEditMode && quantity > available) return
    if (!allLinesValid || checkoutPaymentError || replacementIncomplete) return
    if (isOwnershipTransfer && !hasTransferSource) return
    if (
      isRenewal &&
      (!selectedCustomerDevice ||
        renewalManualDevice ||
        !isRenewalSourceReady({
          candidate: sourceRenewalCandidate,
          serialNumber: deviceLines[0]?.serialNumber ?? renewalSerial,
          simNumber: deviceLines[0]?.simNumber ?? renewalSim,
          username: deviceLines[0]?.username ?? renewalUsername,
        }))
    ) {
      return
    }

    const units = unitsQuery.data ?? []
    const lines: CheckoutPayload['lines'] = deviceLines.map((line, index) => {
      const unit = manualDeviceEntry ? undefined : units[index]
      const renewalDate =
        line.renewalType === 'annual' ? addDays(contractDate, 365) : undefined
      const base = {
        line_type: 'device' as const,
        product_unit_id: manualDeviceEntry ? undefined : line.productUnitId ?? unit?.id,
        unit_price: line.unitPrice,
        discount: line.discountAmount,
        serial_number: line.serialNumber.trim() || undefined,
        physical_serial: line.physicalSerial?.trim() || undefined,
        sim_number: line.simNumber.trim() || undefined,
        username: line.username.trim() || undefined,
        payment_term: line.paymentTerm,
        technician_id: line.technician?.id,
        vehicle_type: line.vehicleType || undefined,
        vehicle_plate_letters: line.vehiclePlateLetters.trim() || undefined,
        vehicle_plate_numbers: line.vehiclePlateNumbers.trim() || undefined,
        chassis_number: line.chassisNumber.trim() || undefined,
        engine_number: line.engineNumber.trim() || undefined,
        renewal_type: line.renewalType,
        subscription_renewal_date: renewalDate,
      }

      if (line.paymentTerm === 'installment') {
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

      return {
        ...base,
        ...cashLineCheckoutFields(line),
      }
    })

    if (
      isEditMode &&
      editInvoiceQuery.data &&
      shouldReuseInvoiceServiceLinesOnEdit(contractKind)
    ) {
      for (const line of editInvoiceQuery.data.lines ?? []) {
        if (!isServiceInvoiceLine(line)) continue
        lines.push({
          line_type: 'service',
          service_id: line.service_id ?? undefined,
          description: line.description ?? undefined,
          quantity: line.quantity,
          unit_price: Number(line.unit_price ?? 0),
          payment_term: line.payment_term === 'installment' ? 'installment' : 'cash',
          cash_schedule: line.cash_schedule ?? undefined,
          technician_id: line.technician_id ?? undefined,
        })
      }
    }

    let ownershipTransferFeePlan:
      | ReturnType<typeof allocateOwnershipTransferFeePlans>['sharedInstallmentPlan']
      | undefined

    if (contractKind === 'ownership_transfer') {
      const feeAllocation = allocateOwnershipTransferFeePlans({
        fees: {
          ownership: ownershipFeeAmount,
          subscription: subscriptionUpgradeAmount,
          uninstall: uninstallFeeAmount,
          installation: installationFeeAmount,
        },
        includeDisassemblyAndAssembly: transferIncludeDisassemblyAndAssembly,
        paymentTerm: transferPaymentTerm,
        downPayment: transferDownPayment,
        installmentCount: transferInstallmentCount,
        intervalType: transferIntervalType,
        firstDueDate: transferFirstDueDate,
      })
      ownershipTransferFeePlan = feeAllocation.sharedInstallmentPlan

      const feeLineMeta: Record<
        (typeof feeAllocation.lines)[number]['key'],
        {
          serviceId?: number
          description: string
          serviceCategory: string
        }
      > = {
        ownership: {
          serviceId: ownershipTransferService?.id,
          description:
            ownershipTransferService?.name_ar ||
            ownershipTransferService?.name ||
            'رسوم نقل ملكية',
          serviceCategory: 'ownership_transfer',
        },
        subscription: {
          serviceId: subscriptionLifetimeService?.id,
          description:
            subscriptionLifetimeService?.name_ar ||
            subscriptionLifetimeService?.name ||
            'ترقية اشتراك مدى الحياة',
          serviceCategory: 'subscription',
        },
        uninstall: {
          serviceId: uninstallService?.id,
          description:
            uninstallService?.name_ar || uninstallService?.name || 'رسوم فك',
          serviceCategory: 'uninstall',
        },
        installation: {
          serviceId: installationServiceForTransfer?.id,
          description:
            installationServiceForTransfer?.name_ar ||
            installationServiceForTransfer?.name ||
            'رسوم تركيب',
          serviceCategory: 'installation',
        },
      }

      for (const feeLine of feeAllocation.lines) {
        const meta = feeLineMeta[feeLine.key]
        lines.push({
          line_type: 'service',
          service_id: meta.serviceId,
          description: meta.description,
          service_category: meta.serviceCategory,
          quantity: 1,
          unit_price: feeLine.amount,
          payment_term: feeLine.paymentTerm,
          cash_schedule:
            feeLine.paymentTerm === 'cash' ? 'immediate' : undefined,
        })
      }
    }

    if (
      !manualDeviceEntry &&
      !allowNegativeInventory &&
      lines.some((l) => l.line_type === 'device' && !l.product_unit_id)
    ) {
      return
    }

    const sourceIds = checkoutSourceIds({
      transactionSource,
      branchId: resolvedBranchId,
      distributorId: selectedDistributor?.id,
      salesRepId: selectedSalesRep?.id,
    })

    const payload: CheckoutPayload = {
      customer_id: customerId,
      branch_id: sourceIds.branch_id,
      contract_kind: contractKind,
      installation_fee: contractKind === 'ownership_transfer' ? 0 : grossInstallationFeePerUnit,
      transportation_fee: contractKind === 'ownership_transfer' ? 0 : transportationFeeAmount,
      discount_amount: contractKind === 'ownership_transfer' ? 0 : feeDiscountAmount,
      invoice_date: contractDate,
      payment_term: contractKind === 'ownership_transfer' ? transferPaymentTerm : undefined,
      collection_scope: contractKind === 'ownership_transfer' ? 'contract' : undefined,
      installment_plan:
        contractKind === 'ownership_transfer' && ownershipTransferFeePlan
          ? ownershipTransferFeePlan
          : undefined,
      lines,
      ...(contractNotes.trim() ? { notes: contractNotes.trim() } : {}),
      ...checkoutPayment.paymentPayload(needsCheckoutPayment),
    }

    if (isEditMode && canChangeActionBranch && actionBranchId) {
      payload.action_branch_id = actionBranchId
    }

    if (warehouseId) {
      payload.warehouse_id = warehouseId
    } else if (isEditMode && editInvoiceQuery.data?.warehouse_id) {
      payload.warehouse_id = editInvoiceQuery.data.warehouse_id
    }

    if (sourceIds.distributor_id) payload.distributor_id = sourceIds.distributor_id
    if (sourceIds.sales_user_id) payload.sales_user_id = sourceIds.sales_user_id

    if (selectedCouponId) {
      payload.customer_reward_coupon_id = Number(selectedCouponId)
    }

    if (!isEditMode && distributorBalanceAmount > 0) {
      payload.distributor_balance_amount = distributorBalanceAmount
    }

    if (contractKind === 'ownership_transfer') {
      const sourceSalesInvoiceId =
        sourceTransferInvoice?.id ?? sourceTransferDevice?.sales_invoice_id ?? undefined
      if (sourceSalesInvoiceId) {
        payload.source_sales_invoice_id = sourceSalesInvoiceId
      }
      if (isEditMode && ownershipCorrectionReason.trim()) {
        payload.ownership_correction_reason = ownershipCorrectionReason.trim()
      }
    }

    if (contractKind === 'subscription_renewal' && sourceRenewalCandidate) {
      payload.source_sales_invoice_id = sourceRenewalCandidate.sales_invoice_id
    }
    if (contractKind === 'subscription_renewal' && activeDeviceNeedsExtensionConfirm && confirmExtension) {
      payload.confirm_extension = true
    }

    checkoutMutation.mutate(payload)
  }

  const hasDeviceSale = deviceLines.length > 0

  const sourceReady =
    contractKind === 'subscription_renewal' ||
    (transactionSource === 'branch'
      ? Boolean(selectedBranch)
      : transactionSource === 'distributor'
        ? Boolean(selectedDistributor)
        : Boolean(selectedSalesRep))

  const validationSummary = useMemo(() => {
    if (!submitAttempted) return []

    const messages: string[] = []
    if (checkoutPaymentError) messages.push(checkoutPaymentError)
    if (!selectedCustomer) messages.push('يجب اختيار العميل')
    if (isOwnershipTransfer && !hasTransferSource) {
      messages.push('يجب اختيار التعاقد الأصلي أو الجهاز لنقل الملكية')
    }
    if (
      contractKind === 'subscription_renewal' &&
      (!selectedCustomerDevice ||
        renewalManualDevice ||
        !isRenewalSourceReady({
          candidate: sourceRenewalCandidate,
          serialNumber: deviceLines[0]?.serialNumber ?? renewalSerial,
          simNumber: deviceLines[0]?.simNumber ?? renewalSim,
          username: deviceLines[0]?.username ?? renewalUsername,
        }))
    ) {
      messages.push('يجب اختيار الجهاز أو تسجيله وربطه بالعميل')
    }
    if (contractKind !== 'subscription_renewal' && !sourceReady) {
      if (transactionSource === 'branch') messages.push('يجب اختيار الفرع')
      else if (transactionSource === 'distributor') messages.push('يجب اختيار الموزع')
      else messages.push('يجب اختيار موظف المبيعات')
    }
    if (deviceLines.length > 0 && !warehouseId && !manualDeviceEntry) {
      messages.push('يجب اختيار مخزن لبيع الأجهزة')
    }
    if (
      !manualDeviceEntry &&
      !allowNegativeInventory &&
      !isEditMode &&
      deviceLines.length > 0 &&
      quantity > available
    ) {
      messages.push('الكمية أكبر من المتاح في المخزن')
    }
    if (
      linesMissingStockUnit(deviceLines, unitsQuery.data ?? [], {
        manualDeviceEntry,
        allowNegativeInventory,
      })
    ) {
      messages.push(MISSING_STOCK_UNIT_MESSAGE)
    }
    if (deviceLines.length === 0) {
      messages.push('يجب إضافة جهاز واحد على الأقل')
    }
    deviceLines.forEach((line, index) => {
      const result = validateDeviceLine(
        line,
        minDownPercent,
        maxInstallmentCount,
        deviceLineValidationOptions,
      )
      if (!result.valid) {
        messages.push(`جهاز ${index + 1}: ${result.errors[0]}`)
      }
    })
    return messages
  }, [
    submitAttempted,
    checkoutPaymentError,
    selectedCustomer,
    sourceReady,
    transactionSource,
    deviceLines,
    warehouseId,
    minDownPercent,
    maxInstallmentCount,
    deviceLineValidationOptions,
    contractKind,
    isOwnershipTransfer,
    hasTransferSource,
    sourceTransferInvoice,
    sourceTransferDevice,
    sourceRenewalCandidate,
    selectedCustomerDevice,
    renewalManualDevice,
    renewalSerial,
    renewalSim,
    renewalUsername,
    manualDeviceEntry,
    allowNegativeInventory,
    isEditMode,
    quantity,
    available,
    unitsQuery.data,
  ])

  const hasDeviceFieldErrors =
    submitAttempted &&
    deviceLines.some(
      (line) =>
        !validateDeviceLine(line, minDownPercent, maxInstallmentCount, deviceLineValidationOptions)
          .valid,
    )
  const hasWarehouseError =
    submitAttempted && !manualDeviceEntry && hasDeviceSale && !warehouseId
  const hasSourceTransferError =
    submitAttempted && isOwnershipTransfer && !hasTransferSource
  const renewalReady =
    Boolean(selectedCustomerDevice) &&
    !renewalManualDevice &&
    isRenewalSourceReady({
      candidate: sourceRenewalCandidate,
      serialNumber: deviceLines[0]?.serialNumber ?? renewalSerial,
      simNumber: deviceLines[0]?.simNumber ?? renewalSim,
      username: deviceLines[0]?.username ?? renewalUsername,
    })
  const hasSourceRenewalError =
    submitAttempted && contractKind === 'subscription_renewal' && !renewalReady

  const branchLabel =
    selectedBranch?.name_ar ||
    selectedBranch?.name ||
    selectedDistributor?.branch?.name_ar ||
    selectedDistributor?.branch?.name ||
    (contextBranchId
      ? (branchesQuery.data ?? []).find((b) => b.id === contextBranchId)?.name_ar ??
        (branchesQuery.data ?? []).find((b) => b.id === contextBranchId)?.name
      : undefined) ||
    undefined

  const activeDeviceExpiry =
    contractKind === 'subscription_renewal'
      ? selectedCustomerDevice?.subscription_renewal_date?.slice(0, 10) ?? null
      : null
  const activeDeviceIsPermanent =
    contractKind === 'subscription_renewal' && selectedCustomerDevice?.renewal_type === 'permanent'
  const activeDeviceNeedsExtensionConfirm =
    contractKind === 'subscription_renewal' &&
    !isEditMode &&
    !activeDeviceIsPermanent &&
    (deviceLines[0]?.renewalType ?? 'annual') === 'annual' &&
    Boolean(activeDeviceExpiry && activeDeviceExpiry >= contractDate)
  const projectedNextExpiry = useMemo(() => {
    if (contractKind !== 'subscription_renewal') return null
    if ((deviceLines[0]?.renewalType ?? 'annual') === 'permanent') return null
    const base = activeDeviceExpiry && activeDeviceExpiry >= contractDate
      ? activeDeviceExpiry
      : contractDate
    return addDays(base, 365)
  }, [contractKind, deviceLines, activeDeviceExpiry, contractDate])
  const submitDisabled = replacementIncomplete ||
    checkoutMutation.isPending || restoreBlocked ||
    !selectedCustomer ||
    !sourceReady ||
    deviceLines.length === 0 ||
    (isOwnershipTransfer && !hasTransferSource) ||
    (contractKind === 'subscription_renewal' && !renewalReady) ||
    (contractKind === 'subscription_renewal' && activeDeviceIsPermanent && !isEditMode) ||
    (activeDeviceNeedsExtensionConfirm && !confirmExtension) ||
    (!manualDeviceEntry && !warehouseId && !isEditMode) ||
    (!manualDeviceEntry && !allowNegativeInventory && !isEditMode && quantity > available) ||
    !allLinesValid || Boolean(checkoutPaymentError)

  const submitInvalid = submitDisabled && !checkoutMutation.isPending

  if (isEditMode && editInvoiceQuery.data && isClosedContract(editInvoiceQuery.data)) {
    return <ClosedContractCorrectionEditor key={editInvoiceQuery.data.id} invoice={editInvoiceQuery.data}
      branches={branchesQuery.data ?? []} employees={employeesQuery.data ?? []} loading={branchesQuery.isLoading} />
  }

  return (
    <SalesPageShell
      title={
        isEditMode
          ? 'تعديل التعاقد'
          : contractKind === 'ownership_transfer'
            ? contractKindLabel('ownership_transfer')
            : contractKind === 'subscription_renewal'
              ? contractKindLabel('subscription_renewal')
              : 'تعاقد جديد'
      }
      headerExtra={
        contractKind === 'subscription_renewal' ? (
          <div className="rounded-lg border border-primary/25 bg-primary/5 px-sm py-xs text-sm">
            <span className="text-on-surface-variant">
              {activeRenewalType === 'permanent'
                ? 'سعر التجديد (25% من كاش الاشتراك السنوي): '
                : 'سعر التجديد السنوي: '}
            </span>
            <span className="font-bold tabular-nums text-primary">
              {renewalReferencePrice.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
            </span>
          </div>
        ) : warehouseId ? (
          <PosStockInfoBar
            available={available}
            cashPrice={cashPrice}
            installmentPrice={installmentPrice}
            loading={productQuery.isLoading || stockQuery.isLoading}
            allowNegativeInventory={allowNegativeInventory}
          />
        ) : productQuery.data ? (
          <div className="rounded-lg border border-outline-variant/70 bg-surface-container-low px-sm py-xs text-sm">
            <span className="text-on-surface-variant">كاش: </span>
            <span className="font-bold tabular-nums">{cashPrice.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م</span>
          </div>
        ) : null
      }
      actions={
        <>
          {!isEditMode ? <>
            <button type="button" data-tour="pos-suspend" disabled={!draftMeaningful || checkoutMutation.isPending || !contextRestored} onClick={() => setSuspendConfirmOpen(true)} className="inline-flex items-center gap-1 rounded-lg border border-primary/30 px-3 py-2 text-sm text-primary disabled:opacity-50"><Icon name="pause_circle" size={20} />تعليق التعاقد</button>
            <button type="button" data-tour="pos-suspended-list" disabled={checkoutMutation.isPending} onClick={() => setSuspendedOpen(true)} title="التعاقدات المعلّقة" aria-label={`التعاقدات المعلقة: ${suspended.length}`} className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary disabled:opacity-50"><Icon name="pending_actions" size={20} /><span>التعاقدات المعلّقة</span><span className="rounded-full bg-primary px-2 text-on-primary">{suspended.length}</span></button>
            <MyContractsButton />
          </> : null}
          <StartTourButton tourId="pos" />
        </>
      }
    >
      {restoredPriceUpdates.length > 0 && (
        <div role="status" className="mb-3 space-y-1 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
          {restoredPriceUpdates.map((message) => <p key={message}>{message}</p>)}
        </div>
      )}
      {draftError && <p role="alert" className="mb-3 rounded-lg border border-error/30 bg-error/5 p-3 text-sm text-error">{draftError}</p>}
      {deviceDraft && !isEditMode && (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center justify-between gap-sm rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm text-on-surface"
        >
          <div className="space-y-0.5">
            <p className="font-bold">تم فتح تعاقد معلّق — راجع العميل والتاريخ قبل الحفظ</p>
            <p className="text-xs opacity-90">
              {[
                `النوع: ${contractKindLabel(deviceDraft.contractKind)}`,
                deviceDraft.selectedCustomer?.name
                  ? `العميل: ${deviceDraft.selectedCustomer.name}`
                  : 'بدون عميل محدد',
                deviceDraft.contractDate ? `تاريخ التعاقد: ${deviceDraft.contractDate}` : null,
                `عدد الأجهزة: ${deviceDraft.deviceLines?.length ?? 0}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={clearActiveForm}
            className="shrink-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs font-bold text-error hover:bg-error/5"
          >
            إغلاق والبدء بتعاقد جديد
          </button>
        </div>
      )}
      {deviceDraft && !isEditMode && (restoreChecking || restoreUnavailable || restoration.issues.length > 0 || restoration.priceWarnings.length > 0) && (
        <div className="mb-3 space-y-2 rounded-lg border border-tertiary/30 bg-tertiary/10 p-3 text-sm">
          {restoreChecking && <p>جارٍ التحقق من صلاحية بيانات التعاقد والمخزون والأسعار الحالية...</p>}
          {restoreUnavailable && <p role="alert">{restoreContextError || 'تعذر التحقق من بعض البيانات المحفوظة أو أنها لم تعد متاحة. اختر البيانات مجددًا أو أعد المحاولة.'}</p>}
          {!restoreChecking && restoration.issues.map((issue) => <p role="alert" key={issue}>{issue}</p>)}
          {restoration.priceWarnings.map((warning) => <p key={warning}>{warning}</p>)}
          {restoration.priceWarnings.length > 0 && <label className="flex items-center gap-2"><input type="checkbox" checked={pricesAcknowledged} onChange={(event) => setPricesAcknowledged(event.target.checked)} />راجعت الأسعار الحالية وأرغب بالاحتفاظ بالأسعار المحفوظة.</label>}
          {restoration.issues.some((issue) => issue.includes('وحدات المخزون')) && <button type="button" className="text-primary underline" disabled={unitsQuery.isFetching} onClick={() => {
            const units = unitsQuery.data ?? []
            setDeviceLines((lines) => lines.map((line, index) => ({ ...line, productUnitId: units[index]?.id, imei: units[index]?.imei, serialNumber: units[index]?.serial_number || '' })))
            setUserEdited(true)
          }}>إعادة اختيار وحدات المخزون الحالية (سيتم تحديث السريالات)</button>}
          {restoreContextUnavailable && <button type="button" className="text-primary underline" onClick={() => { setRestoreContextError(''); setContextRestored(true); setUserEdited(true) }}>استخدام فرع الجلسة والمخزن الحاليين</button>}
          <button type="button" className="ms-3 text-primary underline" onClick={() => { setRestoreContextError(''); setRestoreContextUnavailable(false); setRestoreAttempt((attempt) => attempt + 1); void branchesQuery.refetch(); void stockQuery.refetch(); void unitsQuery.refetch(); void productQuery.refetch(); void servicesQuery.refetch(); if (restoredSourceInvoiceId) void restoreSourceQuery.refetch(); if (warehouseId) void restoreWarehouseQuery.refetch(); if (selectedCustomer) void restoreCustomerQuery.refetch() }}>إعادة التحقق</button>
        </div>
      )}
      {isEditMode && editInvoiceQuery.isError ? (
        <p className="mb-md rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm text-error">
          تعذر تحميل التعاقد للتعديل.
        </p>
      ) : null}

      {warehouseId &&
      !stockQuery.isLoading &&
      isAtOrBelowMinStock(available, productQuery.data?.min_stock_level) ? (
        <div className="mb-md">
          <InsightBanner
            message={minStockWarningMessage(available)}
            variant="warning"
          />
        </div>
      ) : null}
      {isEditMode && editInvoiceQuery.data && !canEditContract(user, editInvoiceQuery.data) ? (
        <p className="mb-md rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm text-error">
          لا توجد صلاحية لتعديل هذا التعاقد في حالته الحالية.
        </p>
      ) : null}
      {isEditMode ? null : (
        <PosContractTypeTabs
          onClear={clearActiveForm}
          activeContractKind={contractKind}
          onContractKindSelect={(kind) => {
            if (kind === contractKind) return
            setContractKind(kind)
            setConfirmExtension(false)
            if (kind !== 'ownership_transfer') {
              setSourceTransferInvoice(null)
              setSourceTransferDevice(null)
              setTransferIncludeDisassemblyAndAssembly(false)
              setTransferPaymentTerm('cash')
              setTransferDownPayment(0)
              setTransferInstallmentCount(1)
              setTransferIntervalType('monthly')
              setTransferFirstDueDate('')
            }
            if (kind !== 'subscription_renewal') {
              setSourceRenewalCandidate(null)
              setSelectedCustomerDevice(null)
              setRenewalManualDevice(false)
              setRenewalSerial('')
              setRenewalPhysicalSerial('')
              setRenewalSim('')
              setRenewalUsername('')
              setRenewalCustomerLocked(false)
            }
            setDeviceLines([])
            setQuantity(1)
            const next = new URLSearchParams(searchParams)
            if (kind === 'new_contract') {
              next.delete('contract_kind')
            } else {
              next.set('contract_kind', kind)
            }
            next.delete('renewal_line_id')
            setSearchParams(next, { replace: true })
          }}
        />
      )}
      {contractKind === 'ownership_transfer' && (
        <p className="mb-md rounded-lg border border-primary/25 bg-primary/5 px-md py-sm text-sm text-on-surface-variant">
          العميل المختار أدناه هو <strong className="text-on-surface">المالك الجديد</strong>. عند
          تفعيل مراجعة الفواتير، يُنقل التعاقد والأقساط المتبقية إليه <strong>بعد اعتماد المراجعة</strong> فقط.
        </p>
      )}
      {contractKind === 'subscription_renewal' && (
        <p className="mb-md rounded-lg border border-primary/25 bg-primary/5 px-md py-sm text-sm text-on-surface-variant">
          اختر العميل أو أضفه، ثم اختار جهازًا/تعاقدًا موجودًا أو أدخل السيريال والشريحة واسم
          المستخدم. بعد ذلك حدّد الاشتراك سنوي (سعر ثابت من إعدادات الجهاز) أو مدى الحياة (25% من
          كاش الاشتراك السنوي).
        </p>
      )}
      {!manualDeviceEntry && !warehouseId && !isEditMode && (
        <p
          className={`mb-md rounded-lg border p-sm text-sm ${
            submitAttempted
              ? 'border-error/30 bg-error/[0.07] text-error'
              : 'border-tertiary/30 bg-tertiary/5 text-on-surface-variant'
          }`}
        >
          يرجى اختيار مخزن من الشريط العلوي لبدء تعاقد الأجهزة.
        </p>
      )}
      <form
        id="pos-checkout-form"
        noValidate
        onSubmit={handleCheckout}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          if (e.ctrlKey || e.metaKey) return
          const target = e.target as HTMLElement | null
          if (!target) return
          const tag = target.tagName
          if (tag === 'TEXTAREA' || tag === 'BUTTON') return
          if (tag === 'INPUT' || tag === 'SELECT') {
            e.preventDefault()
          }
        }}
        onChangeCapture={() => setUserEdited(true)}
        className="pos-form w-full pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] lg:pb-0"
      >
        <div className="grid min-w-0 grid-cols-1 items-start gap-md lg:grid-cols-[minmax(0,1fr)_minmax(240px,320px)]">
          <div className="flex min-h-0 min-w-0 flex-col gap-md lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto lg:overscroll-contain lg:pe-1">
            {contractKind === 'ownership_transfer' && (
              <div data-tour="pos-transfer-source">
              <PosOwnershipTransferSection
                selectedSourceInvoice={sourceTransferInvoice}
                onSourceInvoiceChange={setSourceTransferInvoice}
                selectedSourceDevice={sourceTransferDevice}
                onSourceDeviceChange={setSourceTransferDevice}
                submitAttempted={submitAttempted}
              />
              </div>
            )}
            {isEditMode && contractKind === 'ownership_transfer' && (
              <label className="flex flex-col gap-2 text-sm">
                <span>سبب تصحيح نقل الملكية عند تغيير المالك أو الجهاز أو العقد الأصلي</span>
                <input
                  type="text"
                  maxLength={500}
                  value={ownershipCorrectionReason}
                  onChange={(event) => setOwnershipCorrectionReason(event.target.value)}
                  className="rounded-lg border border-outline-variant px-sm py-2"
                />
              </label>
            )}
            {isEditMode && canChangeActionBranch && (
              <label className="flex flex-col gap-2">
                <span>فرع تنفيذ البيع</span>
                <select
                  className="input"
                  value={actionBranchId}
                  onChange={(event) => {
                    const nextBranch = event.target.value ? Number(event.target.value) : ''
                    setActionBranchId(nextBranch)
                    setExecutionWarehouseId('')
                    if (!nextBranch || nextBranch === editInvoiceQuery.data?.action_branch_id) {
                      const originalLines = (editInvoiceQuery.data?.lines ?? []).filter((line) => line.product_unit_id && !isServiceInvoiceLine(line))
                      setDeviceLines((previous) => previous.map((line, index) => ({
                        ...line,
                        productUnitId: originalLines[index]?.product_unit_id ?? undefined,
                        imei: originalLines[index]?.product_unit?.imei,
                      })))
                    }
                  }}
                  disabled={branchesQuery.isLoading}
                >
                  <option value="">الإبقاء على الفرع الحالي</option>
                  {actionBranchId && !(branchesQuery.data ?? []).some((branch) => branch.id === actionBranchId && canAccessBranch(user, branch)) && (
                    <option value={actionBranchId}>{editInvoiceQuery.data?.action_branch?.name_ar || editInvoiceQuery.data?.action_branch?.name || `الفرع الحالي (${actionBranchId})`}</option>
                  )}
                  {(branchesQuery.data ?? []).filter((branch) => canAccessBranch(user, branch)).map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.name_ar || branch.name}</option>
                  ))}
                </select>
              </label>
            )}
            {executionBranchChanged && !manualDeviceEntry && (
              <div className="flex flex-col gap-3 rounded-lg border p-3">
                <p>يتم اختيار المخزن والأجهزة البديلة تلقائيًا من المتاح، ويمكنك مراجعة الاختيار أو تغييره. عند الحفظ يرجع الجهاز القديم لمخزنه، وتظل بيانات الدفع والعربية والشريحة واسم المستخدم كما هي.</p>
                <select className="input" value={warehouseId ?? ''} onChange={(event) => setExecutionWarehouseId(Number(event.target.value) || '')}>
                  <option value="">اختر المخزن</option>
                  {executionWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name_ar || warehouse.name}</option>)}
                </select>
                {executionWarehousesQuery.isError && <p role="alert">تعذر تحميل مخازن الفرع.</p>}
                {unitsQuery.isError && <p role="alert">تعذر تحميل أجهزة المخزن.</p>}
                {deviceLines.map((line, index) => (
                  <label key={line.key}>الجهاز البديل {index + 1}
                    <select className="input" value={unitsQuery.data?.some((unit) => unit.id === line.productUnitId) ? line.productUnitId : ''}
                      disabled={!warehouseId || unitsQuery.isFetching}
                      onChange={(event) => {
                        const unit = unitsQuery.data?.find((candidate) => candidate.id === Number(event.target.value))
                        updateDeviceLine(index, { ...line, productUnitId: unit?.id, imei: unit?.imei })
                      }}>
                      <option value="">اختر جهازًا من المخزن الجديد</option>
                      {(unitsQuery.data ?? []).filter((unit) => !deviceLines.some((other, otherIndex) => otherIndex !== index && other.productUnitId === unit.id)).map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          جهاز مخزون #{unit.id} — {unit.serial_number?.trim() ? `السيريال: ${unit.serial_number}` : 'بدون سيريال'}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {replacementIncomplete && <p role="alert">لا يمكن الحفظ قبل توفر جهاز بديل لكل جهاز. تحقق من مخزون الفرع الجديد.</p>}
              </div>
            )}
            <PosContractHeader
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
                onAddCustomer={isEditMode ? undefined : () => setAddCustomerOpen(true)}
                onEditCustomer={selectedCustomer ? () => setEditCustomerOpen(true) : undefined}
                onCustomerSearchChange={setCustomerSearch}
                customers={customersQuery.data ?? []}
                customersLoading={customersQuery.isLoading}
                contractDate={contractDate}
                onContractDateChange={setContractDate}
                customerLabel={contractKind === 'ownership_transfer' ? 'المالك الجديد' : 'العميل'}
                sectionNumber={contractKind === 'ownership_transfer' ? 2 : 1}
                submitAttempted={submitAttempted}
                customerLocked={renewalCustomerLocked}
              />

            {contractKind === 'ownership_transfer' && (
              <PosOwnershipTransferFeesSection
                includeDisassemblyAndAssembly={transferIncludeDisassemblyAndAssembly}
                onIncludeDisassemblyAndAssemblyChange={setTransferIncludeDisassemblyAndAssembly}
                paymentTerm={transferPaymentTerm}
                onPaymentTermChange={setTransferPaymentTerm}
                downPayment={transferDownPayment}
                onDownPaymentChange={setTransferDownPayment}
                installmentCount={transferInstallmentCount}
                onInstallmentCountChange={setTransferInstallmentCount}
                intervalType={transferIntervalType}
                onIntervalTypeChange={setTransferIntervalType}
                firstDueDate={transferFirstDueDate}
                onFirstDueDateChange={setTransferFirstDueDate}
                ownershipFee={ownershipFeeAmount}
                uninstallFee={uninstallFeeAmount}
                installationFee={installationFeeAmount}
                ownershipServiceName={ownershipTransferService?.name_ar || ownershipTransferService?.name}
                uninstallServiceName={uninstallService?.name_ar || uninstallService?.name}
                installationServiceName={installationServiceForTransfer?.name_ar || installationServiceForTransfer?.name}
                subscriptionUpgradeAmount={subscriptionUpgradeAmount}
                subscriptionUpgradeServiceName={
                  subscriptionLifetimeService?.name_ar || subscriptionLifetimeService?.name
                }
                transferredSchedules={transferredSchedulesFromSource(sourceTransferInvoice)}
              />
            )}

            {contractKind === 'subscription_renewal' && (
              <>
                {isEditMode && customerDevicesQuery.isError && (
                  <p role="alert" className="text-sm text-error">تعذر تحميل أجهزة العميل. أعد تحميل الصفحة قبل حفظ التعديل.</p>
                )}
                {isEditMode && customerDevicesQuery.isSuccess && !selectedCustomerDevice && !renewalManualDevice && (
                  <p role="alert" className="text-sm text-error">لم نجد جهاز العقد ضمن أجهزة العميل. أعد اختيار الجهاز المرتبط بالعقد قبل الحفظ.</p>
                )}
                <PosSubscriptionRenewalSection
                customer={selectedCustomer}
                devices={customerDevicesQuery.data ?? []}
                devicesLoading={customerDevicesQuery.isLoading}
                selectedDevice={selectedCustomerDevice}
                manual={renewalManualDevice}
                serialNumber={renewalSerial}
                physicalSerial={renewalPhysicalSerial}
                simNumber={renewalSim}
                username={renewalUsername}
                onSelectDevice={handleSelectRenewalDevice}
                onManual={handleManualRenewalDevice}
                onClear={handleClearRenewalDevice}
                onSerialChange={(value) => patchRenewalIdentity({ serialNumber: value })}
                onPhysicalSerialChange={(value) => patchRenewalIdentity({ physicalSerial: value })}
                onSimChange={(value) => patchRenewalIdentity({ simNumber: value })}
                onUsernameChange={(value) => patchRenewalIdentity({ username: value })}
                onRegister={(payload) => registerRenewalDeviceMutation.mutate(payload)}
                registering={registerRenewalDeviceMutation.isPending}
                registerError={
                  registerRenewalDeviceMutation.isError
                    ? getErrorMessage(registerRenewalDeviceMutation.error)
                    : null
                }
                submitAttempted={submitAttempted}
                />
                {activeDeviceIsPermanent && !isEditMode && (
                  <p role="alert" className="rounded-lg border border-error/40 bg-error/5 px-md py-sm text-sm font-medium text-error">
                    هذا الجهاز لديه اشتراك مدى الحياة بالفعل ولا يحتاج إلى تجديد.
                  </p>
                )}
                {activeDeviceNeedsExtensionConfirm && (
                  <div
                    role="alert"
                    data-tour="pos-renewal-extension-confirm"
                    className="space-y-xs rounded-lg border border-amber-500/50 bg-amber-50 px-md py-sm text-sm text-amber-950"
                  >
                    <p className="font-bold">
                      تنبيه: اشتراك هذا الجهاز سارٍ حاليًا حتى <span dir="ltr">{activeDeviceExpiry}</span>
                    </p>
                    <p className="text-xs">
                      الموعد الجديد بعد التمديد (سنة إضافية): <strong dir="ltr">{projectedNextExpiry}</strong>.
                      لن يتم حفظ التجديد إلا بعد تأكيد التمديد صراحةً.
                    </p>
                    <label className="mt-1 flex cursor-pointer items-center gap-xs text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={confirmExtension}
                        onChange={(e) => setConfirmExtension(e.target.checked)}
                        className="size-4 accent-amber-700"
                      />
                      <span>أؤكد تمديد الاشتراك النشط سنة إضافية حتى {projectedNextExpiry}</span>
                    </label>
                  </div>
                )}
              </>
            )}

            <PosSectionCard
              number={
                contractKind === 'ownership_transfer'
                  ? 4
                  : contractKind === 'subscription_renewal'
                    ? 3
                    : 2
              }
              title="الأجهزة"
              subtitle={
                contractKind === 'ownership_transfer'
                  ? 'بيانات الجهاز من التعاقد الأصلي — الأقساط المتبقية تنتقل للمالك الجديد'
                  : contractKind === 'subscription_renewal'
                    ? 'حدّد نوع الاشتراك وطريقة الدفع'
                    : 'حدد عدد الأجهزة وبيانات كل جهاز وطريقة الدفع'
              }
              highlighted={
                hasDeviceFieldErrors ||
                hasWarehouseError ||
                hasSourceTransferError ||
                hasSourceRenewalError
              }
              contentClassName="space-y-md overflow-visible p-sm sm:p-md"
            >
              {contractKind !== 'subscription_renewal' &&
                contractKind !== 'ownership_transfer' && (
                <PosDevicesToolbar
                  quantity={quantity}
                  maxQuantity={maxQuantity}
                  onQuantityChange={setQuantity}
                  enableInstallationFee={contractKind === 'new_contract' && enableInstallationFee}
                  applyInstallationFee={applyInstallationFee}
                  onApplyInstallationFeeChange={setApplyInstallationFee}
                  allowDisableFeeInSale={allowDisableFeeInSale}
                  installationFeePerUnit={installationFee}
                  onInstallationFeeChange={setInstallationFee}
                  feeDiscountAmount={feeDiscountAmount}
                  feeDiscountPercent={feeDiscountPercent}
                  onFeeDiscountChange={({ amount, percent }) => {
                    setFeeDiscountAmount(amount)
                    setFeeDiscountPercent(percent)
                  }}
                  showTransportationFee={contractKind === 'new_contract'}
                  applyTransportationFee={applyTransportationFee}
                  onApplyTransportationFeeChange={setApplyTransportationFee}
                  transportationFee={transportationFee}
                  onTransportationFeeChange={setTransportationFee}
                />
              )}

              {hasDeviceSale &&
              !(
                contractKind === 'subscription_renewal' &&
                (renewalManualDevice || !selectedCustomerDevice)
              ) ? (
                <div className="flex flex-col gap-md overflow-visible">
                  {deviceLines.map((line, index) => (
                    <DeviceLineCard
                      key={line.key}
                      index={index}
                      line={line}
                      contractDate={contractDate}
                      contractKind={contractKind}
                      product={productQuery.data}
                      cashPrice={cashPrice}
                      installmentPrice={installmentPrice}
                      onChange={(next) => {
                        updateDeviceLine(index, next)
                        if (contractKind === 'subscription_renewal') {
                          setRenewalSerial(next.serialNumber)
                          setRenewalPhysicalSerial(next.physicalSerial ?? renewalPhysicalSerial)
                          setRenewalSim(next.simNumber)
                          setRenewalUsername(next.username)
                        }
                      }}
                      minDownPercent={minDownPercent}
                      maxInstallmentCount={maxInstallmentCount}
                      employees={employeesQuery.data ?? []}
                      employeesLoading={employeesQuery.isLoading}
                      showErrors={submitAttempted}
                      hidePaymentSection={contractKind === 'ownership_transfer'}
                      ownershipLifetimeUpgradeInFees={subscriptionUpgradeAmount}
                      lockedFromSource={contractKind === 'subscription_renewal'}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-on-surface-variant">
                  {contractKind === 'subscription_renewal'
                    ? 'اختر جهاز العميل أو سجّل جهازًا غير موجود في السيستم لإكمال التجديد.'
                    : 'اختر عدد الأجهزة من الأعلى لبدء إدخال بيانات الأجهزة.'}
                </p>
              )}
            </PosSectionCard>
            <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-sm sm:p-md">
              <label htmlFor="pos-contract-notes" data-tour="pos-contract-notes" className="mb-xs block text-xs font-bold text-on-surface">
                ملاحظات التعاقد
              </label>
              <textarea
                id="pos-contract-notes"
                rows={2}
                value={contractNotes}
                onChange={(e) => setContractNotes(e.target.value)}
                placeholder="ملاحظات اختيارية تُحفظ وتظهر في سجل التعاقد..."
                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-2 text-sm text-on-surface outline-none focus:border-primary"
              />
            </div>
            {needsCheckoutPayment && (
              <CheckoutPaymentSection
                number={isOwnershipTransfer || contractKind === 'subscription_renewal' ? 4 : 3}
                subtitle="رسوم التركيب ومقدم الجهاز والمبالغ المستحقة الآن"
                payment={checkoutPayment}
                showErrors={submitAttempted}
                error={checkoutPaymentError}
              />
            )}
          </div>

          <PosContractSummary
            branchLabel={branchLabel}
            contractDate={contractDate}
            devicesSubtotal={devicesSubtotal}
            servicesSubtotal={isOwnershipTransfer ? transferServicesTotal : 0}
            netInstallationFeeTotal={isOwnershipTransfer ? 0 : netInstallationFeeTotal}
            transportationFee={isOwnershipTransfer ? 0 : transportationFeeAmount}
            deviceCount={deviceLines.length}
            paidAtCheckout={paidAtCheckout}
            totalEstimate={totalEstimate}
            referralSummary={referralRewardsQuery.data?.referral_promotion?.summary}
            coupons={contractKind === 'subscription_renewal' ? usableCoupons : []}
            selectedCouponId={selectedCouponId}
            onCouponChange={setSelectedCouponId}
            devicesOnly={!isOwnershipTransfer}
            validationSummary={validationSummary}
            checkoutError={
              checkoutMutation.isError ? getErrorMessage(checkoutMutation.error) : undefined
            }
            successBlock={
              successMsg && lastInvoice ? (
                <div data-tour="pos-result-status" className="rounded-lg bg-secondary/10 p-sm text-sm text-secondary">
                  <p>{successMsg}</p>
                  {lastInvoice.contract_kind === 'ownership_transfer' ? (
                    <p className="mt-sm rounded-lg border border-primary/30 bg-primary/5 p-sm text-on-surface-variant">
                      {lastInvoice.review_status !== 'approved'
                        ? 'تم تسجيل طلب نقل الملكية وهو بانتظار المراجعة — سيتم نقل التعاقد والأقساط المتبقية إلى المالك الجديد بعد اعتماد المراجعة.'
                        : 'تم نقل التعاقد الأصلي والأقساط المتبقية إلى المالك الجديد.'}
                    </p>
                  ) : null}
                  <div className="mt-sm flex flex-col gap-1">
                    {lastInvoice.contract_kind === 'ownership_transfer' ? (
                      <>
                        <Link
                          to={ownershipTransferContractPrintPath(lastInvoice.id)}
                          data-tour="pos-print"
                          className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                        >
                          <Icon name="print" size={18} />
                          طباعة عقد {contractKindLabel('ownership_transfer')}
                        </Link>
                        {lastInvoice.review_status !== 'approved' ? (
                          <Link
                            to={`/invoices/review/${lastInvoice.id}`}
                            className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                          >
                            <Icon name="fact_check" size={18} />
                            مراجعة واعتماد نقل الملكية
                          </Link>
                        ) : null}
                      </>
                    ) : (
                      (lastInvoice.lines ?? [])
                        .filter((line) => !isServiceInvoiceLine(line))
                        .map((line, index) => {
                          const term = line.payment_term ?? lastInvoice.payment_term
                          const typeLabel =
                            term === 'cash'
                              ? collectionPaymentMethodLabel(
                                  resolveCollectionPaymentMethod(lastInvoice),
                                  'كاش',
                                )
                              : 'تقسيط'
                          return (
                            <Link
                              key={line.id}
                              data-tour={index === 0 ? 'pos-print' : undefined}
                              to={contractPrintPath(lastInvoice.id, {
                                lineId: line.id,
                                autoPrint: false,
                              })}
                              className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                            >
                              <Icon name="print" size={18} />
                              طباعة عقد {typeLabel} — جهاز {index + 1}
                            </Link>
                          )
                        })
                    )}
                  </div>
                </div>
              ) : undefined
            }
            submitDisabled={submitDisabled}
            submitPending={checkoutMutation.isPending}
            submitInvalid={submitInvalid}
            actionLabel={isEditMode ? 'حفظ التعديل' : isOwnershipTransfer ? 'إتمام نقل الملكية' : 'إتمام التعاقد'}
            distributorBalanceAvailable={distributorBalanceAvailable}
            distributorBalanceAmount={distributorBalanceAmount}
            onDistributorBalanceAmountChange={setDistributorBalanceAmount}
          />
        </div>
        <PosMobileCheckoutBar
          totalEstimate={totalEstimate}
          paidAtCheckout={paidAtCheckout}
          submitDisabled={submitDisabled}
          submitPending={checkoutMutation.isPending}
          submitInvalid={submitInvalid}
          actionLabel={isEditMode ? 'حفظ التعديل' : isOwnershipTransfer ? 'إتمام نقل الملكية' : 'إتمام التعاقد'}
        />
      </form>
      <Modal
        open={suspendConfirmOpen}
        onClose={() => setSuspendConfirmOpen(false)}
        title="تأكيد تعليق التعاقد"
        size="sm"
        footer={
          <div className="flex justify-end gap-sm">
            <button
              type="button"
              onClick={() => setSuspendConfirmOpen(false)}
              className="rounded-lg border border-outline-variant px-md py-2 text-sm font-bold text-on-surface-variant"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={confirmSuspendCurrent}
              className="rounded-lg bg-primary px-md py-2 text-sm font-bold text-on-primary"
            >
              تأكيد التعليق
            </button>
          </div>
        }
      >
        <div className="space-y-2 text-sm text-on-surface" dir="rtl">
          <p>سيتم حفظ هذا التعاقد في قائمة «التعاقدات المعلّقة» وتفريغ الشاشة لبدء عملية جديدة.</p>
          <div className="space-y-1 rounded-lg border border-outline-variant bg-surface-container-low p-3 text-xs">
            <p><span className="font-bold">العميل:</span> {selectedCustomer?.name || customerSearch || 'بدون عميل محدد'}</p>
            <p><span className="font-bold">النوع:</span> {contractKindLabel(contractKind)}</p>
            <p><span className="font-bold">تاريخ التعاقد:</span> {contractDate || '—'}</p>
            <p><span className="font-bold">عدد الأجهزة:</span> {deviceLines.length}</p>
          </div>
        </div>
      </Modal>
      <Modal
        open={suspendedOpen}
        onClose={() => { setSuspendedOpen(false); setDeleteSuspendedId(null); setPendingResumeTarget(null) }}
        title="التعاقدات المعلّقة"
        size="lg"
      >
        <div className="max-h-[70vh] space-y-3 overflow-y-auto" dir="rtl">
          <p className="text-xs text-on-surface-variant">تُحفظ هنا فقط التعاقدات التي علّقتها بنفسك. لا يتم فتح أو استرجاع أي تعاقد تلقائيًا.</p>
          {draftError && <p role="alert" className="text-sm text-error">{draftError}</p>}
          {pendingResumeTarget && (
            <div role="alert" className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-950">
              <p className="font-bold">يوجد تعاقد حالي غير محفوظ على الشاشة. ماذا تريد أن تفعل قبل استكمال «{pendingResumeTarget.payload.selectedCustomer?.name || pendingResumeTarget.payload.customerSearch || 'بدون عميل محدد'}»؟</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => completeResumeSuspended(pendingResumeTarget, true)}
                  className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-on-primary"
                >
                  تعليق الحالي ثم الاستكمال
                </button>
                <button
                  type="button"
                  onClick={() => completeResumeSuspended(pendingResumeTarget, false)}
                  className="rounded-lg border border-error/40 bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-error"
                >
                  تجاهل الحالي والاستكمال
                </button>
                <button
                  type="button"
                  onClick={() => setPendingResumeTarget(null)}
                  className="rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface-variant"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}
          {!suspended.length && <p className="py-6 text-center text-sm text-on-surface-variant">لا توجد تعاقدات معلّقة.</p>}
          {suspended.map((entry) => <div key={entry.id} className="rounded-lg border border-outline-variant p-3">
            <p className="font-bold">{entry.payload.selectedCustomer?.name || entry.payload.customerSearch || 'بدون عميل محدد'}</p>
            <p className="mt-1 text-sm text-on-surface-variant">
              {[
                `النوع: ${contractKindLabel(entry.payload.contractKind)}`,
                `تاريخ التعاقد: ${entry.payload.contractDate || '—'}`,
                `الأجهزة: ${entry.payload.deviceLines.length}`,
                `وُضع في: ${new Date(entry.updatedAt).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' })}`,
              ].join(' · ')}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button type="button" disabled={checkoutMutation.isPending} onClick={() => requestResumeSuspended(entry)} className="rounded-lg bg-primary px-3 py-2 text-sm text-on-primary">استكمال</button>
              {deleteSuspendedId !== entry.id ? <button type="button" onClick={() => setDeleteSuspendedId(entry.id)} className="text-sm text-error">حذف</button> : <>
                <span className="text-sm">حذف هذا التعاقد المعلّق نهائيًا؟</span>
                <button type="button" className="text-sm font-bold text-error" onClick={() => { try { useSuspendedPosStore.getState().remove(entry.userId, entry.id); setDeleteSuspendedId(null); if (pendingResumeTarget?.id === entry.id) setPendingResumeTarget(null) } catch { setDraftError('تعذر حذف التعاقد من التخزين.') } }}>تأكيد الحذف</button>
                <button type="button" className="text-sm text-primary" onClick={() => setDeleteSuspendedId(null)}>إلغاء</button>
              </>}
            </div>
          </div>)}
        </div>
      </Modal>
      <CustomerCreateModal
        open={addCustomerOpen}
        onClose={() => setAddCustomerOpen(false)}
        onCreated={(customer) => {
          setCustomerSearch(customer.name)
          handleCustomerChange(customer)
        }}
      />
      <CustomerCreateModal
        mode="edit"
        open={editCustomerOpen}
        initialCustomer={selectedCustomer}
        onClose={() => setEditCustomerOpen(false)}
        onUpdated={(updated) => {
          // Preserve full POS draft, device lines, source, and referral link!
          appliedReferralCustomerId.current = updated.id
          setSelectedCustomer(updated)
          setCustomerSearch(updated.name)
          queryClient.invalidateQueries({ queryKey: ['customers'] })
          queryClient.invalidateQueries({ queryKey: ['customer', updated.id] })
          setEditCustomerOpen(false)
        }}
      />
    </SalesPageShell>
  )
}
