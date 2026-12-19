import {
  cashRemainder,
  isCustomCashSchedule,
  isDeferredCashSchedule,
  linePaidNow,
  seedCashScheduleItems,
  toCheckoutCashScheduleItems,
  validateCashScheduleItems,
  type CashSchedule,
  type CashScheduleItem,
} from './cashSchedule'
import { nextInstallmentInterval } from './installmentSchedule'
import {
  computeInstallmentCount,
  installmentCountExceedsMaxMessage,
} from './sales'

export type ReturnSettlementTerm = 'cash' | 'installment'
export type ReturnIntervalType = 'monthly' | 'weekly'

export interface ReturnDebtSettlementDraft {
  settlementTerm: ReturnSettlementTerm
  cashSchedule: CashSchedule
  cashScheduleItems: CashScheduleItem[]
  downPayment: number
  installmentAmount: number
  intervalType: ReturnIntervalType
  firstDueDate: string
}

export function todayDateOnly(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function defaultReturnDebtSettlement(
  contractDate: string,
  remaining: number,
): ReturnDebtSettlementDraft {
  return {
    settlementTerm: 'cash',
    cashSchedule: 'immediate',
    cashScheduleItems: [],
    downPayment: remaining,
    installmentAmount: 0,
    intervalType: 'monthly',
    firstDueDate: nextInstallmentInterval(contractDate, 'monthly'),
  }
}

export function returnDebtPaidNow(remaining: number, draft: ReturnDebtSettlementDraft): number {
  return linePaidNow(draft.settlementTerm, draft.cashSchedule, remaining, draft.downPayment)
}

export function returnDebtRemainder(remaining: number, draft: ReturnDebtSettlementDraft): number {
  if (draft.settlementTerm === 'cash' && !isDeferredCashSchedule(draft.cashSchedule)) {
    return 0
  }
  return cashRemainder(remaining, draft.downPayment)
}

export function returnDebtInstallmentCount(
  remaining: number,
  draft: ReturnDebtSettlementDraft,
): number {
  return computeInstallmentCount(remaining, draft.installmentAmount, draft.downPayment)
}

export function validateReturnDebtSettlement(
  remaining: number,
  draft: ReturnDebtSettlementDraft,
  maxInstallmentCount: number,
): { valid: boolean; errors: string[]; installmentCount: number } {
  const errors: string[] = []
  const downPayment = Math.max(0, Number(draft.downPayment) || 0)
  let installmentCount = 0

  if (downPayment < 0) {
    errors.push('المقدم لا يمكن أن يكون سالبًا')
  }
  if (downPayment > remaining + 0.009) {
    errors.push('المقدم يجب أن يكون أقل من أو يساوي المبلغ المطلوب تحصيله')
  }

  if (draft.settlementTerm === 'installment') {
    if (downPayment >= remaining - 0.009) {
      errors.push('المقدم يجب أن يكون أقل من المبلغ المطلوب تحصيله')
    }
    if (!(draft.installmentAmount > 0)) {
      errors.push('قيمة القسط يجب أن تكون أكبر من صفر')
    }
    if (!draft.firstDueDate) {
      errors.push('تاريخ أول قسط مطلوب')
    }
    installmentCount = returnDebtInstallmentCount(remaining, { ...draft, downPayment })
    if (installmentCount < 1 && draft.installmentAmount > 0 && downPayment < remaining) {
      errors.push('لا يمكن حساب عدد أقساط صالح')
    }
    const exceedsMax = installmentCountExceedsMaxMessage(installmentCount, maxInstallmentCount)
    if (exceedsMax) {
      errors.push(exceedsMax)
    }
  } else if (isCustomCashSchedule(draft.cashSchedule)) {
    errors.push(
      ...validateCashScheduleItems(
        draft.cashScheduleItems,
        cashRemainder(remaining, downPayment),
        maxInstallmentCount,
      ),
    )
  }

  return { valid: errors.length === 0, errors, installmentCount }
}

export function buildReturnDebtSettlementPayload(
  draft: ReturnDebtSettlementDraft,
  remaining: number,
): Record<string, unknown> {
  const downPayment = Math.max(0, Number(draft.downPayment) || 0)
  const payload: Record<string, unknown> = {
    settlement_term: draft.settlementTerm,
  }

  if (draft.settlementTerm === 'cash') {
    payload.cash_schedule = draft.cashSchedule
    if (isDeferredCashSchedule(draft.cashSchedule)) {
      payload.down_payment = downPayment
    }
    if (isCustomCashSchedule(draft.cashSchedule)) {
      payload.cash_schedule_items = toCheckoutCashScheduleItems(draft.cashScheduleItems)
    }
    return payload
  }

  payload.down_payment = downPayment
  payload.installment_amount = draft.installmentAmount
  payload.installment_count = returnDebtInstallmentCount(remaining, { ...draft, downPayment })
  payload.interval_type = draft.intervalType
  payload.first_due_date = draft.firstDueDate
  return payload
}

export function applyReturnCashSchedule(
  draft: ReturnDebtSettlementDraft,
  cashSchedule: CashSchedule,
  remaining: number,
  contractDate: string,
): ReturnDebtSettlementDraft {
  const downPayment = cashSchedule === 'immediate' ? remaining : 0
  return {
    ...draft,
    cashSchedule,
    downPayment,
    cashScheduleItems: isCustomCashSchedule(cashSchedule)
      ? seedCashScheduleItems(cashRemainder(remaining, downPayment), contractDate)
      : [],
  }
}
