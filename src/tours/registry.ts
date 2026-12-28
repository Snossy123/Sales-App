import { accountingTour } from './configs/accounting.tour'
import { crmTour } from './configs/crm.tour'
import { dashboardTour } from './configs/dashboard.tour'
import { hrmTour } from './configs/hrm.tour'
import { invoicesTour } from './configs/invoices.tour'
import { posTour } from './configs/pos.tour'
import {
  tourPosAccessory,
  tourPosContractCreate,
  tourPosCustomerAddComplete,
  tourPosInstallments,
  tourPosRenewal,
  tourPosReviewResult,
  tourPosSuspendResume,
  tourPosWalletPayment,
} from './configs/posScripts.tour'
import { reportsTour } from './configs/reports.tour'
import {
  contractCreateTour,
  customerCreateTour,
  deviceExchangeReturnTour,
  installmentCollectTour,
  inventoryAddTour,
  leaveRequestTour,
  ownershipTransferTour,
  payrollMonthlyTour,
  problemMaintenanceTour,
  subscriptionRenewTour,
} from './configs/tasks.tour'
import type { TourConfig, TourId } from './types'

export const tourRegistry: Record<TourId, TourConfig> = {
  dashboard: dashboardTour,
  pos: posTour,
  invoices: invoicesTour,
  accounting: accountingTour,
  hrm: hrmTour,
  crm: crmTour,
  reports: reportsTour,
  // 10 priority task-guided tours
  'contract-create': contractCreateTour,
  'subscription-renew': subscriptionRenewTour,
  'ownership-transfer': ownershipTransferTour,
  'installment-collect': installmentCollectTour,
  'customer-create': customerCreateTour,
  'device-exchange-return': deviceExchangeReturnTour,
  'problem-maintenance': problemMaintenanceTour,
  'inventory-add': inventoryAddTour,
  'leave-request': leaveRequestTour,
  'payroll-monthly': payrollMonthlyTour,
  // 8 POS script tours
  'tour-pos-contract-create': tourPosContractCreate,
  'tour-pos-customer-add-complete': tourPosCustomerAddComplete,
  'tour-pos-installments': tourPosInstallments,
  'tour-pos-wallet-payment': tourPosWalletPayment,
  'tour-pos-suspend-resume': tourPosSuspendResume,
  'tour-pos-renewal': tourPosRenewal,
  'tour-pos-accessory': tourPosAccessory,
  'tour-pos-review-result': tourPosReviewResult,
}

export function getTourConfig(tourId: string | null | undefined): TourConfig | undefined {
  if (!tourId) return undefined
  return tourRegistry[tourId as TourId]
}

export const allTourConfigs = Object.values(tourRegistry)
