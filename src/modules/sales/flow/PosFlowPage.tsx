import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type {
  AccessoryCheckoutPayload,
  CheckoutPayload,
  Customer,
  GpsStock,
  Promotion,
  SalesInvoice,
  Service,
} from '../../../api/types'
import { MyContractsButton } from '../../../components/contracts/MyContractsButton'
import { SalesPageShell } from '../../../components/SalesPageShell'
import { UninstallDeviceHandoverModal } from '../../../components/UninstallDeviceHandoverModal'
import { useCheckoutPayment } from '../../../hooks/useCheckoutPayment'
import { useAuthStore } from '../../../stores/authStore'
import { useOrgSettingsStore } from '../../../stores/orgSettingsStore'
import { PosFlowStepper } from './PosFlowStepper'
import {
  buildAccessoryCheckout,
  buildDeviceCheckout,
  buildMixedCatalogCheckout,
  buildOwnershipTransferCheckout,
  buildRenewalCheckout,
  buildServiceCheckout,
  canLeaveStep,
  detailsReady,
  flowTotals,
} from './posFlowCheckout'
import { fetchAllAvailableProductUnits, resolveFeeLineCategory } from './posFlowHelpers'
import type { PosFlowSuccess } from './posFlowTypes'
import { ActionStep } from './steps/ActionStep'
import { CatalogDetailsStep } from './steps/CatalogDetailsStep'
import { DeviceDetailsStep } from './steps/DeviceDetailsStep'
import { IntakeStep } from './steps/IntakeStep'
import { OwnershipTransferDetailsStep } from './steps/OwnershipTransferDetailsStep'
import { RenewalDetailsStep } from './steps/RenewalDetailsStep'
import { ReviewStep } from './steps/ReviewStep'
import { usePosFlowState } from './usePosFlowState'

export function PosFlowPage() {
  const queryClient = useQueryClient()
  const warehouseId = useAuthStore((s) => s.warehouseId)
  const contextBranchId = useAuthStore((s) => s.branchId)
  const salesSettings = useOrgSettingsStore((s) => s.sales)
  const allowNegativeInventory = salesSettings?.allow_negative_inventory ?? false
  const enableInstallationFee = salesSettings?.enable_installation_fee ?? true
  const minDownPercent = salesSettings?.min_down_payment_percent ?? 10
  const maxInstallmentCount = salesSettings?.max_installment_months ?? 24
  const { draft, patch, confirmCustomer, clearCustomer, changeSource, goTo, goNext, goBack, reset, canGoBack } =
    usePosFlowState()
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [success, setSuccess] = useState<PosFlowSuccess | null>(null)
  const [uninstallInvoice, setUninstallInvoice] = useState<SalesInvoice | null>(null)

  const checkoutPayment = useCheckoutPayment(draft)
  const {
    checkoutPaymentMethod,
    setCheckoutPaymentMethod,
    checkoutAccountId,
    setCheckoutAccountId,
    checkoutSenderNumber,
    setCheckoutSenderNumber,
  } = checkoutPayment

  // Sync checkout payment state into draft so Autosave/ProcedureDraft persists it
  useEffect(() => {
    if (
      draft.checkoutPaymentMethod !== checkoutPaymentMethod ||
      draft.checkoutAccountId !== checkoutAccountId ||
      draft.checkoutSenderNumber !== checkoutSenderNumber
    ) {
      patch({
        checkoutPaymentMethod,
        checkoutAccountId,
        checkoutSenderNumber,
      })
    }
  }, [
    checkoutPaymentMethod,
    checkoutAccountId,
    checkoutSenderNumber,
    draft.checkoutPaymentMethod,
    draft.checkoutAccountId,
    draft.checkoutSenderNumber,
    patch,
  ])

  const resetCheckoutPaymentState = () => {
    setCheckoutPaymentMethod('cash')
    setCheckoutAccountId('')
    setCheckoutSenderNumber('')
  }

  const unitsQuery = useQuery({
    queryKey: ['product-units', 'pos', warehouseId],
    queryFn: () => fetchAllAvailableProductUnits(warehouseId!),
    enabled: Boolean(warehouseId) && draft.action === 'new_device',
  })

  const stockQuery = useQuery({
    queryKey: ['gps-stock', 'pos-flow', warehouseId],
    queryFn: async () => {
      const { data } = await api.get<GpsStock>('/gps-stock', {
        params: { 'filter[warehouse_id]': warehouseId },
      })
      return data
    },
    enabled: Boolean(warehouseId) && draft.action === 'new_device',
  })

  const promotionsQuery = useQuery({
    queryKey: ['pricing', 'promotions', 'active'],
    queryFn: async () => {
      const { data } = await api.get<{ data: Promotion[] }>('/pricing/promotions/active')
      return data.data ?? []
    },
    enabled: draft.action === 'new_device' || draft.action === 'renewal',
  })

  const hasAutoSelectedPromotion = useRef(Boolean(draft.selectedPromotionId))
  useEffect(() => {
    if (draft.action !== 'new_device' && draft.action !== 'renewal') {
      hasAutoSelectedPromotion.current = false
      return
    }
    const promos = promotionsQuery.data ?? []
    if (!hasAutoSelectedPromotion.current && promos.length > 0 && !draft.selectedPromotionId) {
      hasAutoSelectedPromotion.current = true
      patch({ selectedPromotionId: promos[0].id })
    }
  }, [draft.action, draft.selectedPromotionId, promotionsQuery.data, patch])

  const distributorQuery = useQuery({
    queryKey: ['customer', draft.selectedCustomer?.id, 'distributor-profile-pos'],
    queryFn: async () => {
      const { data } = await api.get<Customer>(`/customers/${draft.selectedCustomer!.id}`, {
        params: { include: 'distributorProfile' },
      })
      return data.distributor_profile ?? null
    },
    enabled: Boolean(draft.selectedCustomer?.id) && draft.step === 'review',
  })

  const servicesQuery = useQuery({
    queryKey: ['services', 'pos-flow'],
    queryFn: async () => {
      const { data } = await api.get<{ data: Service[] }>('/services', {
        params: { per_page: 100, 'filter[is_active]': '1' },
      })
      return data.data ?? []
    },
    enabled: draft.action === 'ownership_transfer' || draft.action === 'catalog',
  })

  const availableUnits =
    draft.action === 'new_device' && warehouseId != null && !stockQuery.isLoading
      ? (stockQuery.data?.available ?? unitsQuery.data?.length)
      : undefined

  const totals = flowTotals(draft, enableInstallationFee)
  const isAccessoryOnly = draft.action === 'catalog' && draft.feeLines.length === 0
  const needsCheckoutPayment =
    !isAccessoryOnly && totals.paidNow - draft.distributorBalanceAmount > 0.009
  const checkoutPaymentError = checkoutPayment.paymentError(needsCheckoutPayment)

  const detailErrors = detailsReady(draft, {
    warehouseId: warehouseId ?? null,
    minDownPercent,
    maxInstallmentCount,
    availableUnits,
    allowNegativeInventory,
    units: draft.action === 'new_device' ? unitsQuery.data : undefined,
    catalogServices: servicesQuery.data,
  })
  const reviewErrors = checkoutPaymentError
    ? [...detailErrors, checkoutPaymentError]
    : detailErrors

  const stepReady = canLeaveStep(draft, draft.step, {
    warehouseId: warehouseId ?? null,
    minDownPercent,
    maxInstallmentCount,
    availableUnits,
    allowNegativeInventory,
    units: draft.action === 'new_device' ? unitsQuery.data : undefined,
    catalogServices: servicesQuery.data,
  })

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      if (isAccessoryOnly) {
        if (warehouseId == null) throw new Error('اختار مخزن من الشريط العلوي')
        const payload: AccessoryCheckoutPayload = buildAccessoryCheckout(draft, {
          contextBranchId,
          warehouseId,
        })
        const { data } = await api.post<SalesInvoice>('/sales-invoices/accessory-checkout', payload)
        return data
      }

      const payment = checkoutPayment.paymentPayload(needsCheckoutPayment)
      const payload: CheckoutPayload =
        draft.action === 'renewal'
          ? buildRenewalCheckout(draft, { contextBranchId, maxInstallmentCount, payment })
          : draft.action === 'ownership_transfer'
            ? buildOwnershipTransferCheckout(draft, {
                contextBranchId,
                maxInstallmentCount,
                services: servicesQuery.data,
                payment,
              })
            : draft.action === 'catalog' && draft.accessoryCart.length === 0
              ? buildServiceCheckout(draft, {
                  contextBranchId,
                  maxInstallmentCount,
                  total: totals.subtotal,
                  catalogServices: servicesQuery.data,
                  payment,
                })
              : draft.action === 'catalog'
                ? buildMixedCatalogCheckout(draft, {
                    contextBranchId,
                    warehouseId: warehouseId ?? null,
                    maxInstallmentCount,
                    total: totals.subtotal,
                    catalogServices: servicesQuery.data,
                    payment,
                  })
                : buildDeviceCheckout(draft, {
                    contextBranchId,
                    warehouseId: warehouseId ?? null,
                    units: unitsQuery.data ?? [],
                    maxInstallmentCount,
                    enableInstallationFee,
                    payment,
                  })
      const { data } = await api.post<SalesInvoice>('/sales-invoices/checkout', payload)
      return data
    },
    onSuccess: (invoice) => {
      const customerId = draft.selectedCustomer?.id
      const message = `تم تسجيل العملية — فاتورة ${invoice.invoice_number ?? `#${invoice.id}`}`
      const hasUninstall =
        draft.action === 'catalog' &&
        (draft.feeLines.some(
          (item) => resolveFeeLineCategory(item, servicesQuery.data) === 'uninstall',
        ) ||
          invoice.lines?.some((line) => line.service?.category === 'uninstall'))
      reset()
      resetCheckoutPaymentState()
      hasAutoSelectedPromotion.current = false
      setSuccess({ invoice, message })
      setSubmitAttempted(false)
      if (hasUninstall) setUninstallInvoice(invoice)
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
      queryClient.invalidateQueries({ queryKey: ['sales-invoices', 'renewal-candidates'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['gps-stock'] })
      queryClient.invalidateQueries({ queryKey: ['product-units'] })
      queryClient.invalidateQueries({ queryKey: ['installments'] })
      queryClient.invalidateQueries({ queryKey: ['accessories'] })
      if (customerId) {
        queryClient.invalidateQueries({ queryKey: ['customers', customerId, 'devices'] })
      }
    },
  })

  const handleNext = () => {
    if (!stepReady) {
      setSubmitAttempted(true)
      return
    }
    setSubmitAttempted(false)
    goNext()
  }

  const handleReset = () => {
    reset()
    resetCheckoutPaymentState()
    hasAutoSelectedPromotion.current = false
    setSuccess(null)
    setSubmitAttempted(false)
  }

  const handleConfirmCustomer = (customer: Customer) => {
    confirmCustomer(customer)
    resetCheckoutPaymentState()
  }

  const handleClearCustomer = () => {
    clearCustomer()
    resetCheckoutPaymentState()
  }

  const title = useMemo(() => {
    if (success) return 'تمت العملية'
    if (draft.step === 'review') return 'مراجعة العملية'
    return 'تعاقد تجريبي'
  }, [draft.step, success])

  return (
    <SalesPageShell
      title={title}
      subtitle="مسار واحد بخطوات واضحة — للتجربة بجانب الشاشات الحالية"
      actions={<MyContractsButton />}
    >
      {!success ? <PosFlowStepper draft={draft} onGoTo={goTo} /> : null}

      <div className="mt-md rounded-2xl border border-outline-variant bg-surface-container-lowest p-md sm:p-lg">
        {!success && draft.step === 'intake' ? (
          <IntakeStep
            draft={draft}
            onSearchChange={(customerSearch) => patch({ customerSearch, customerConfirmed: false })}
            onConfirm={handleConfirmCustomer}
            onClear={handleClearCustomer}
            onSourceChange={changeSource}
            onPatch={patch}
          />
        ) : null}
        {!success && draft.step === 'action' ? (
          <ActionStep
            value={draft.action}
            onChange={(action) => {
              hasAutoSelectedPromotion.current = false
              patch({
                action,
                deviceLines: action === draft.action ? draft.deviceLines : [],
                feeLines: action === 'catalog' ? draft.feeLines : [],
                accessoryCart: action === 'catalog' ? draft.accessoryCart : [],
                sourceTransferInvoice: action === 'ownership_transfer' ? draft.sourceTransferInvoice : null,
                sourceTransferDevice: action === 'ownership_transfer' ? draft.sourceTransferDevice : null,
                selectedPromotionId: '',
                quantity: action === draft.action ? draft.quantity : 1,
                activeDeviceIndex: 0,
              })
            }}
          />
        ) : null}
        {!success && draft.step === 'details' && draft.action === 'new_device' ? (
          <DeviceDetailsStep draft={draft} onPatch={patch} showErrors={submitAttempted} />
        ) : null}
        {!success && draft.step === 'details' && draft.action === 'renewal' ? (
          <RenewalDetailsStep draft={draft} onPatch={patch} showErrors={submitAttempted} />
        ) : null}
        {!success && draft.step === 'details' && draft.action === 'ownership_transfer' ? (
          <OwnershipTransferDetailsStep draft={draft} onPatch={patch} showErrors={submitAttempted} />
        ) : null}
        {!success && draft.step === 'details' && draft.action === 'catalog' ? (
          <CatalogDetailsStep draft={draft} onPatch={patch} showErrors={submitAttempted} />
        ) : null}
        {success || draft.step === 'review' ? (
          <ReviewStep
            draft={draft}
            totals={totals}
            promotions={promotionsQuery.data ?? []}
            distributorBalanceAvailable={Number(
              draft.selectedCustomer?.distributor_profile?.commission_balance ??
                distributorQuery.data?.commission_balance ??
                0,
            )}
            checkoutPayment={checkoutPayment}
            needsCheckoutPayment={needsCheckoutPayment}
            checkoutPaymentError={checkoutPaymentError}
            showErrors={submitAttempted}
            onPatch={patch}
            errors={success ? [] : reviewErrors}
            checkoutError={
              checkoutMutation.isError ? getErrorMessage(checkoutMutation.error) : undefined
            }
            success={success}
            pending={checkoutMutation.isPending}
            onSubmit={() => {
              setSubmitAttempted(true)
              if (reviewErrors.length > 0) return
              checkoutMutation.mutate()
            }}
            onReset={handleReset}
          />
        ) : null}

        {!success ? (
          <div className="mt-lg flex flex-wrap justify-between gap-sm">
            <button
              type="button"
              onClick={goBack}
              disabled={!canGoBack}
              className="rounded-lg border border-outline-variant px-lg py-2 text-sm font-bold text-on-surface disabled:opacity-40"
            >
              رجوع
            </button>
            {draft.step !== 'review' ? (
              <button
                type="button"
                onClick={handleNext}
                className="rounded-lg bg-primary px-lg py-2 text-sm font-bold text-on-primary disabled:opacity-50"
              >
                التالي
              </button>
            ) : null}
          </div>
        ) : null}

        {submitAttempted && !stepReady && draft.step !== 'review' && !success ? (
          <p className="mt-sm text-sm text-error">أكمل هذه الخطوة قبل الانتقال للتالي</p>
        ) : null}
      </div>

      <UninstallDeviceHandoverModal
        open={uninstallInvoice !== null}
        invoice={uninstallInvoice}
        onClose={() => setUninstallInvoice(null)}
      />
    </SalesPageShell>
  )
}
