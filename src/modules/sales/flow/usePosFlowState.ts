import { useCallback, useState } from 'react'
import type { Customer } from '../../../api/types'
import { resolveCustomerTransactionSource } from '../../../lib/posCustomerSource'
import type { TransactionSource } from '../../../components/pos/PosContractHeader'
import {
  emptyPosFlowDraft,
  type PosFlowDraft,
  type PosFlowStepId,
} from './posFlowTypes'

const STEP_ORDER: PosFlowStepId[] = ['intake', 'action', 'details', 'review']

export function usePosFlowState() {
  const [draft, setDraft] = useState<PosFlowDraft>(() => emptyPosFlowDraft())

  const patch = useCallback((partial: Partial<PosFlowDraft>) => {
    setDraft((prev) => ({ ...prev, ...partial }))
  }, [])

  const confirmCustomer = useCallback((customer: Customer) => {
    const resolved = resolveCustomerTransactionSource(customer)
    setDraft((prev) => ({
      ...prev,
      selectedCustomer: customer,
      customerSearch: customer.name,
      customerConfirmed: true,
      transactionSource: resolved.source,
      selectedBranch: resolved.branch,
      selectedDistributor: resolved.distributor,
      selectedSalesRep: resolved.salesRep,
      branchSearch: resolved.branchSearch,
      distributorSearch: resolved.distributorSearch,
      salesRepSearch: resolved.salesRepSearch,
      selectedCustomerDevice: null,
      serviceManualDevice: false,
      serviceSerial: '',
      serviceSim: '',
      serviceUsername: '',
      newServiceUsername: '',
      newSoftwareSerial: '',
      newProgrammingSim: '',
      renewalManualDevice: false,
      renewalSerial: '',
      renewalPhysicalSerial: '',
      renewalSim: '',
      renewalUsername: '',
      sourceRenewalCandidate: null,
      sourceTransferInvoice: null,
      sourceTransferDevice: null,
      transferSubscriptionUpgradeAmount: 0,
      feeLines: [],
      distributorBalanceAmount: 0,
      checkoutPaymentMethod: 'cash',
      checkoutAccountId: '',
      checkoutSenderNumber: '',
    }))
  }, [])

  const clearCustomer = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      selectedCustomer: null,
      customerConfirmed: false,
      customerSearch: '',
      selectedCustomerDevice: null,
      serviceManualDevice: false,
      serviceSerial: '',
      serviceSim: '',
      serviceUsername: '',
      newServiceUsername: '',
      newSoftwareSerial: '',
      newProgrammingSim: '',
      renewalManualDevice: false,
      renewalSerial: '',
      renewalPhysicalSerial: '',
      renewalSim: '',
      renewalUsername: '',
      sourceRenewalCandidate: null,
      sourceTransferInvoice: null,
      sourceTransferDevice: null,
      transferSubscriptionUpgradeAmount: 0,
      feeLines: [],
      distributorBalanceAmount: 0,
      checkoutPaymentMethod: 'cash',
      checkoutAccountId: '',
      checkoutSenderNumber: '',
    }))
  }, [])

  const changeSource = useCallback((source: TransactionSource) => {
    setDraft((prev) => ({
      ...prev,
      transactionSource: source,
      selectedBranch: source === 'branch' ? prev.selectedBranch : null,
      selectedDistributor: source === 'distributor' ? prev.selectedDistributor : null,
      selectedSalesRep: source === 'sales' ? prev.selectedSalesRep : null,
      branchSearch: source === 'branch' ? prev.branchSearch : '',
      distributorSearch: source === 'distributor' ? prev.distributorSearch : '',
      salesRepSearch: source === 'sales' ? prev.salesRepSearch : '',
      deviceLines: prev.deviceLines.map((line) => ({ ...line, technician: null })),
    }))
  }, [])

  const goTo = useCallback((step: PosFlowStepId) => {
    setDraft((prev) => ({ ...prev, step }))
  }, [])

  const stepIndex = STEP_ORDER.indexOf(draft.step)

  const goNext = useCallback(() => {
    const next = STEP_ORDER[stepIndex + 1]
    if (next) setDraft((prev) => ({ ...prev, step: next }))
  }, [stepIndex])

  const goBack = useCallback(() => {
    const prevStep = STEP_ORDER[stepIndex - 1]
    if (prevStep) setDraft((prev) => ({ ...prev, step: prevStep }))
  }, [stepIndex])

  const reset = useCallback(() => {
    setDraft(emptyPosFlowDraft())
  }, [])

  return {
    draft,
    patch,
    confirmCustomer,
    clearCustomer,
    changeSource,
    goTo,
    goNext,
    goBack,
    reset,
    stepIndex,
    canGoBack: stepIndex > 0,
  }
}
