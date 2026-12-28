import { AppDateTimePicker } from '../AppDateTimePicker'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../api/client'
import { useProcedureDraft } from '../../hooks/useProcedureDraft'
import { useAuthStore } from '../../stores/authStore'
import {
  PROCEDURE_DRAFT_IDS,
  readProcedureDraft,
  useProcedureDraftStore,
} from '../../stores/procedureDraftStore'
import type { CollectionPaymentAccount, Employee, PaginatedResponse, ProductUnit, SalesInvoice } from '../../api/types'
import { Icon } from '../Icon'
import { NumericInput } from '../ui/NumericInput'
import { AppDatePicker } from '../AppDatePicker'
import { CashInstallmentScheduleEditor } from '../pos/CashInstallmentScheduleEditor'
import { CashScheduleSelector } from '../pos/CashScheduleSelector'
import { PosMoneyInput } from '../pos/PosMoneyInput'
import {
  posInputClass,
  posLabelClass,
  posModeToggle,
  posModeToggleGroupClass,
  posStaticFieldClass,
} from '../pos/posFormStyles'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { cashRemainder, isCustomCashSchedule, type CashSchedule, type CashScheduleItem } from '../../lib/cashSchedule'
import { nextInstallmentInterval } from '../../lib/installmentSchedule'
import {
  applyReturnCashSchedule,
  buildReturnDebtSettlementPayload,
  defaultReturnDebtSettlement,
  returnDebtPaidNow,
  returnDebtRemainder,
  todayDateOnly,
  validateReturnDebtSettlement,
  type ReturnDebtSettlementDraft,
  type ReturnIntervalType,
  type ReturnSettlementTerm,
} from '../../lib/returnDebtSettlement'
import { validateNewSerial } from '../../lib/serialValidation'


type CaseType = 'support' | 'return' | 'exchange' | 'cancel'

interface ReturnDebtBreakdown {
  uninstall_fee: number
  software_fee: number
  cash_annual_portion: number
  cash_annual_base_amount?: number | null
  cash_annual_basis_label?: string | null
  monthly_interest_amount: number
  months: number
  interest_total: number
  installation_executed_at?: string | null
}

interface ReturnPreview {
  total_paid: number
  device_debt_amount: number
  disbursement_amount: number
  breakdown?: ReturnDebtBreakdown
}

interface CancelPreviewPayment {
  id: number
  amount: number
  payment_method: string
  collection_payment_account?: {
    id: number
    payment_method: string
    beneficiary_name: string
    phone?: string | null
    bank_name?: string | null
    account_number?: string | null
  } | null
}

interface CancelPreview {
  allowed: boolean
  down_payment_amount: number
  payments: CancelPreviewPayment[]
}

interface ContractCaseRecord {
  id: number
  case_type: string
  status: string
  execution_stage?: string | null
}

function findDeviceLine(invoice: SalesInvoice) {
  const lines = invoice.lines ?? []
  return (
    lines.find((line) => line.product_unit_id || line.product_unit?.id) ??
    lines.find((line) => line.line_type === 'device' || Boolean(line.serial_number))
  )
}

function isOpenCase(status: string | undefined) {
  return status === 'open' || status === 'in_progress'
}

interface ContractProblemWizardProps {
  invoice: SalesInvoice
  open: boolean
  onClose: () => void
  onComplete: () => void
  initialCaseType?: CaseType | null
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'نقدي',
  wallet: 'محفظة',
  instapay: 'انستا',
  bank_transfer: 'تحويل بنكي',
  card: 'بطاقة',
}

const TYPE_OPTIONS: { value: CaseType; label: string; description: string }[] = [
  { value: 'support', label: 'دعم فني', description: 'عطل جهاز، شريحة/شبكة، سوفت/تطبيق، تركيب، بيانات، شكوى، ضمان أو متابعة — يُنشئ مهمة دعم فني' },
  { value: 'exchange', label: 'استبدال', description: 'فقط عند تغيير الجهاز فعليًا بجهاز آخر بسيريال جديد مع نقل اليوزر والشريحة' },
  { value: 'return', label: 'استرجاع', description: 'إرجاع الجهاز للمخزون وإنهاء التعاقد بتسوية وأمر دفع/تحصيل إن لزم' },
  { value: 'cancel', label: 'إلغاء التعاقد', description: 'إلغاء التعاقد قبل تنفيذ التركيب واسترداد المبلغ المدفوع (مع إرجاع الجهاز للمخزن في العقود الجديدة فقط)' },
]

const SUB_REASON_OPTIONS: Record<CaseType, string[]> = {
  support: [
    'عطل جهاز',
    'تركيب',
    'شريحة/شبكة',
    'سوفت/تطبيق',
    'بيانات عميل/عربية',
    'تحصيل/قسط',
    'شكوى خدمة',
    'فقدان/سرقة',
    'ضمان',
    'أخرى',
  ],
  exchange: ['تغيير جهاز', 'عطل جهاز', 'ضمان', 'أخرى'],
  return: ['إنهاء تعاقد', 'تحصيل/قسط', 'شكوى خدمة', 'أخرى'],
  cancel: ['إنهاء تعاقد', 'بيانات عميل/عربية', 'أخرى'],
}

function originalPaymentLabel(payment: CancelPreviewPayment): string {
  const account = payment.collection_payment_account
  if (account) {
    const parts = [account.beneficiary_name, account.phone, account.bank_name, account.account_number].filter(
      Boolean,
    )
    return parts.join(' — ') || PAYMENT_METHOD_LABELS[account.payment_method] || account.payment_method
  }
  return PAYMENT_METHOD_LABELS[payment.payment_method] ?? payment.payment_method ?? 'نقدي'
}

type WizardDraft = {
  step: number
  caseType: CaseType | null
  reason: string
  subReason?: string
  executionStage?: 'preliminary' | 'finalized'
  notes: string
  openedCase: ContractCaseRecord | null
  deviceDebt: string
  newSerial: string
  physicalSerial: string
  disposition: 'good' | 'faulty'
  employeeId: number | ''
  scheduledAt: string
  refundVia: 'cash' | 'account'
  refundAccountId: number | ''
  settlementTerm: ReturnSettlementTerm
  debtPaymentMethod: 'cash' | 'wallet' | 'instapay' | 'bank_transfer'
  debtAccountId: number | ''
  senderTransferNumber: string
  cashSchedule: CashSchedule
  cashScheduleItems: CashScheduleItem[]
  downPayment: string
  installmentAmount: string
  intervalType: ReturnIntervalType
  firstDueDate: string
}

function applyWizardDraft(
  draft: WizardDraft,
  setters: {
    setStep: (value: number) => void
    setCaseType: (value: CaseType | null) => void
    setReason: (value: string) => void
    setSubReason: (value: string) => void
    setExecutionStage: (value: 'preliminary' | 'finalized') => void
    setNotes: (value: string) => void
    setOpenedCase: (value: ContractCaseRecord | null) => void
    setDeviceDebt: (value: string) => void
    setNewSerial: (value: string) => void
    setPhysicalSerial: (value: string) => void
    setDisposition: (value: 'good' | 'faulty') => void
    setEmployeeId: (value: number | '') => void
    setScheduledAt: (value: string) => void
    setRefundVia: (value: 'cash' | 'account') => void
    setRefundAccountId: (value: number | '') => void
    setSettlementTerm: (value: ReturnSettlementTerm) => void
    setDebtPaymentMethod: (value: 'cash' | 'wallet' | 'instapay' | 'bank_transfer') => void
    setDebtAccountId: (value: number | '') => void
    setSenderTransferNumber: (value: string) => void
    setCashSchedule: (value: CashSchedule) => void
    setCashScheduleItems: (value: CashScheduleItem[]) => void
    setDownPayment: (value: string) => void
    setInstallmentAmount: (value: string) => void
    setIntervalType: (value: ReturnIntervalType) => void
    setFirstDueDate: (value: string) => void
  },
) {
  setters.setStep(draft.step)
  setters.setCaseType(draft.caseType)
  setters.setReason(draft.reason)
  setters.setSubReason(draft.subReason ?? '')
  setters.setExecutionStage(draft.executionStage ?? 'finalized')
  setters.setNotes(draft.notes)
  setters.setOpenedCase(draft.openedCase)
  setters.setDeviceDebt(draft.deviceDebt)
  setters.setNewSerial(draft.newSerial ?? '')
  setters.setPhysicalSerial(draft.physicalSerial ?? '')
  setters.setDisposition(draft.disposition)
  setters.setEmployeeId(draft.employeeId)
  setters.setScheduledAt(draft.scheduledAt)
  setters.setRefundVia(draft.refundVia)
  setters.setRefundAccountId(draft.refundAccountId)
  setters.setSettlementTerm(draft.settlementTerm ?? 'cash')
  setters.setDebtPaymentMethod(draft.debtPaymentMethod ?? 'cash')
  setters.setDebtAccountId(draft.debtAccountId ?? '')
  setters.setSenderTransferNumber(draft.senderTransferNumber ?? '')
  setters.setCashSchedule(draft.cashSchedule ?? 'immediate')
  setters.setCashScheduleItems(draft.cashScheduleItems ?? [])
  setters.setDownPayment(draft.downPayment ?? '')
  setters.setInstallmentAmount(draft.installmentAmount ?? '')
  setters.setIntervalType(draft.intervalType ?? 'monthly')
  setters.setFirstDueDate(draft.firstDueDate ?? '')
}

export function ContractProblemWizard({
  invoice,
  open,
  onClose,
  onComplete,
  initialCaseType = null,
}: ContractProblemWizardProps) {
  const userId = useAuthStore((s) => s.user?.id ?? null)
  const draftId = PROCEDURE_DRAFT_IDS.contractProblem(invoice.id)
  const [step, setStep] = useState(0)
  const [caseType, setCaseType] = useState<CaseType | null>(null)
  const [reason, setReason] = useState('')
  const [subReason, setSubReason] = useState('')
  const [executionStage, setExecutionStage] = useState<'preliminary' | 'finalized'>('finalized')
  const [notes, setNotes] = useState('')
  const [openedCase, setOpenedCase] = useState<ContractCaseRecord | null>(null)
  const [deviceDebt, setDeviceDebt] = useState('')
  const [newSerial, setNewSerial] = useState('')
  const [physicalSerial, setPhysicalSerial] = useState('')
  const [disposition, setDisposition] = useState<'good' | 'faulty'>('faulty')
  const [employeeId, setEmployeeId] = useState<number | ''>('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [refundReference, setRefundReference] = useState('')
  const [refundVia, setRefundVia] = useState<'cash' | 'account'>('cash')
  const [refundAccountId, setRefundAccountId] = useState<number | ''>('')
  const [settlementTerm, setSettlementTerm] = useState<ReturnSettlementTerm>('cash')
  const [debtPaymentMethod, setDebtPaymentMethod] = useState<'cash' | 'wallet' | 'instapay' | 'bank_transfer'>('cash')
  const [debtAccountId, setDebtAccountId] = useState<number | ''>('')
  const [senderTransferNumber, setSenderTransferNumber] = useState('')
  const [cashSchedule, setCashSchedule] = useState<CashSchedule>('immediate')
  const [cashScheduleItems, setCashScheduleItems] = useState<CashScheduleItem[]>([])
  const [downPayment, setDownPayment] = useState('')
  const [installmentAmount, setInstallmentAmount] = useState('')
  const [intervalType, setIntervalType] = useState<ReturnIntervalType>('monthly')
  const [firstDueDate, setFirstDueDate] = useState('')
  const maxInstallmentCount = useOrgSettingsStore((s) => s.sales?.max_installment_months ?? 24)
  const settlementDate = todayDateOnly()
  const invoiceDetailsQuery = useQuery({
    queryKey: ['sales-invoice', 'problem-wizard', invoice.id],
    queryFn: async () => {
      const { data } = await api.get<SalesInvoice>(`/sales-invoices/${invoice.id}`)
      return data
    },
    enabled: open && !(invoice.lines && invoice.lines.length > 0),
  })
  const resolvedInvoice = invoice.lines && invoice.lines.length > 0 ? invoice : (invoiceDetailsQuery.data ?? invoice)
  const deviceLine = findDeviceLine(resolvedInvoice)
  const warehouseId = resolvedInvoice.warehouse_id ?? invoice.warehouse_id
  const initializedOpen = useRef(false)
  const progressRef = useRef({ step: 0, openedCaseId: null as number | null })

  useEffect(() => {
    progressRef.current = { step, openedCaseId: openedCase?.id ?? null }
  }, [step, openedCase])

  useEffect(() => {
    if (!open) {
      initializedOpen.current = false
      return
    }
    if (initializedOpen.current || userId == null) return
    if (progressRef.current.openedCaseId || progressRef.current.step >= 2) {
      initializedOpen.current = true
      return
    }
    initializedOpen.current = true
    const saved = readProcedureDraft<WizardDraft>(draftId, userId)
    const draftMatchesRequested =
      saved &&
      (!initialCaseType || saved.caseType === initialCaseType) &&
      (!saved.openedCase || (saved.openedCase.status !== 'cancelled' && saved.openedCase.execution_stage !== 'cancelled'))

    if (saved && draftMatchesRequested) {
      applyWizardDraft(saved, {
        setStep,
        setCaseType,
        setReason,
        setSubReason,
        setExecutionStage,
        setNotes,
        setOpenedCase,
        setDeviceDebt,
        setNewSerial,
        setPhysicalSerial,
        setDisposition,
        setEmployeeId,
        setScheduledAt,
        setRefundVia,
        setRefundAccountId,
        setSettlementTerm,
        setDebtPaymentMethod,
        setDebtAccountId,
        setSenderTransferNumber,
        setCashSchedule,
        setCashScheduleItems,
        setDownPayment,
        setInstallmentAmount,
        setIntervalType,
        setFirstDueDate,
      })
      return
    }
    if (saved && !draftMatchesRequested) {
      useProcedureDraftStore.getState().clearDraft(draftId, userId)
    }
    setReason('')
    setSubReason('')
    setExecutionStage('finalized')
    setNotes('')
    setOpenedCase(null)
    setDeviceDebt('')
    setNewSerial('')
    setPhysicalSerial('')
    setDisposition('faulty')
    setEmployeeId('')
    setScheduledAt('')
    setRefundReference('')
    setRefundVia('cash')
    setRefundAccountId('')
    setSettlementTerm('cash')
    setDebtPaymentMethod('cash')
    setDebtAccountId('')
    setSenderTransferNumber('')
    setCashSchedule('immediate')
    setCashScheduleItems([])
    setDownPayment('')
    setInstallmentAmount('')
    setIntervalType('monthly')
    setFirstDueDate('')
    if (initialCaseType) {
      setCaseType(initialCaseType)
      setStep(1)
      return
    }
    setStep(0)
    setCaseType(null)
  }, [draftId, initialCaseType, open, userId])

  const wizardDraftSnapshot = useMemo<WizardDraft>(
    () => ({
      step,
      caseType,
      reason,
      subReason,
      executionStage,
      notes,
      openedCase,
      deviceDebt,
      newSerial,
      physicalSerial,
      disposition,
      employeeId,
      scheduledAt,
      refundVia,
      refundAccountId,
      settlementTerm,
      debtPaymentMethod,
      debtAccountId,
      senderTransferNumber,
      cashSchedule,
      cashScheduleItems,
      downPayment,
      installmentAmount,
      intervalType,
      firstDueDate,
    }),
    [
      step,
      caseType,
      reason,
      subReason,
      executionStage,
      notes,
      openedCase,
      deviceDebt,
      newSerial,
      physicalSerial,
      disposition,
      employeeId,
      scheduledAt,
      refundVia,
      refundAccountId,
      settlementTerm,
      debtPaymentMethod,
      debtAccountId,
      senderTransferNumber,
      cashSchedule,
      cashScheduleItems,
      downPayment,
      installmentAmount,
      intervalType,
      firstDueDate,
    ],
  )

  useProcedureDraft({
    id: draftId,
    userId,
    titleAr: invoice.customer?.name
      ? `مشكلة عقد — ${invoice.customer.name}`
      : `مشكلة عقد #${invoice.invoice_number ?? invoice.id}`,
    resumePath: `/contracts/${invoice.id}?resume=problem`,
    snapshot: wizardDraftSnapshot,
    isMeaningful: Boolean(caseType || reason.trim() || notes.trim() || openedCase),
    enabled: open,
  })

  const finishWizard = () => {
    useProcedureDraftStore.getState().clearDraft(draftId, userId)
    onComplete()
  }

  const isPreliminaryChoice =
    (caseType === 'return' || caseType === 'exchange') && executionStage === 'preliminary'

  const previewQuery = useQuery({
    queryKey: ['contract-return-preview', invoice.id, deviceDebt, step === 1 && isPreliminaryChoice ? 'est' : 'final'],
    queryFn: async () => {
      const params: Record<string, string | number> = {}
      if (deviceLine?.id) params.sales_invoice_line_id = deviceLine.id
      if (step === 2 && deviceDebt !== '') params.device_debt_amount = Number(deviceDebt)
      const { data } = await api.get<ReturnPreview>(
        `/sales-invoices/${invoice.id}/contract-return-preview`,
        { params },
      )
      return data
    },
    enabled:
      open &&
      caseType === 'return' &&
      ((step === 2 && Boolean(openedCase)) || (step === 1 && isPreliminaryChoice)),
  })

  const liveReturnRemaining = Math.max(
    0,
    Number(deviceDebt || previewQuery.data?.device_debt_amount || 0) - Number(previewQuery.data?.total_paid ?? 0),
  )

  const cancelPreviewQuery = useQuery({
    queryKey: ['contract-cancel-preview', invoice.id],
    queryFn: async () => {
      const { data } = await api.get<CancelPreview>(`/sales-invoices/${invoice.id}/contract-cancel-preview`)
      return data
    },
    enabled: open,
  })

  const visibleTypeOptions = useMemo(
    () =>
      TYPE_OPTIONS.filter((opt) => {
        if (opt.value === 'cancel' && cancelPreviewQuery.data?.allowed === false) return false
        if (invoice.review_status !== 'approved' && opt.value !== 'exchange' && opt.value !== 'return') return false
        return true
      }),
    [cancelPreviewQuery.data?.allowed, invoice.review_status],
  )

  const accountsQuery = useQuery({
    queryKey: ['collection-accounts', 'active', 'cancel-refund'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CollectionPaymentAccount[] }>('/collection-accounts/active')
      return data.data ?? []
    },
    enabled: open && ((step === 2 && caseType === 'cancel' && refundVia === 'account') || (step === 2 && caseType === 'return' && debtPaymentMethod !== 'cash')),
  })

  useEffect(() => {
    if (previewQuery.data && deviceDebt === '' && caseType === 'return') {
      setDeviceDebt(String(previewQuery.data.device_debt_amount))
    }
  }, [previewQuery.data, deviceDebt, caseType])

  useEffect(() => {
    if (!open || caseType !== 'return' || liveReturnRemaining <= 0.009) return
    if (settlementTerm === 'cash' && cashSchedule === 'immediate') {
      setDownPayment(String(liveReturnRemaining))
    }
    if (!firstDueDate) {
      setFirstDueDate(nextInstallmentInterval(settlementDate, intervalType))
    }
    if (settlementTerm === 'installment' && installmentAmount === '' && liveReturnRemaining > 0) {
      setInstallmentAmount(String(Math.ceil((liveReturnRemaining * 100) / 6) / 100))
    }
  }, [
    cashSchedule,
    caseType,
    firstDueDate,
    installmentAmount,
    intervalType,
    liveReturnRemaining,
    open,
    settlementDate,
    settlementTerm,
  ])

  const stockCountQuery = useQuery({
    queryKey: ['product-units', 'exchange-stock', warehouseId],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ProductUnit>>('/product-units', {
        params: {
          per_page: 1,
          'filter[warehouse_id]': warehouseId,
          'filter[sellable_for_sale]': 1,
        },
      })
      return data.total ?? 0
    },
    enabled: open && step === 2 && caseType === 'exchange' && Boolean(warehouseId),
  })

  const employeesQuery = useQuery({
    queryKey: ['employees', 'support-case'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Employee>>('/employees', {
        params: { per_page: 100, 'filter[branch_id]': invoice.branch_id },
      })
      return data.data ?? []
    },
    enabled: open && step === 2 && caseType === 'support',
  })

  const openCasesQuery = useQuery({
    queryKey: ['contract-cases', 'open-for-invoice', invoice.id],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<ContractCaseRecord>>('/contract-cases', {
        params: { sales_invoice_id: invoice.id, per_page: 20 },
      })
      return data.data ?? []
    },
    enabled: open,
  })

  useEffect(() => {
    if (!open || openedCase || !caseType || !openCasesQuery.data) return
    const existing = openCasesQuery.data.find(
      (item) =>
        item.case_type === caseType &&
        isOpenCase(item.status) &&
        item.execution_stage !== 'cancelled' &&
        item.execution_stage !== 'preliminary',
    )
    if (!existing) return
    setOpenedCase(existing)
    setStep(2)
  }, [caseType, open, openCasesQuery.data, openedCase])

  const openCaseMutation = useMutation({
    mutationFn: async () => {
      const stage = caseType === 'return' || caseType === 'exchange' ? executionStage : 'finalized'
      if (stage === 'finalized') {
        const existing = (openCasesQuery.data ?? []).find(
          (item) =>
            item.case_type === caseType &&
            isOpenCase(item.status) &&
            item.execution_stage !== 'cancelled' &&
            item.execution_stage !== 'preliminary',
        )
        if (existing) return { record: existing, stage }
      }
      let lineId = deviceLine?.id
      if (!lineId) {
        const { data: fresh } = await api.get<SalesInvoice>(`/sales-invoices/${invoice.id}`)
        lineId = findDeviceLine(fresh)?.id
      }
      const { data } = await api.post<ContractCaseRecord>('/contract-cases', {
        sales_invoice_id: invoice.id,
        sales_invoice_line_id: lineId,
        case_type: caseType,
        execution_stage: stage,
        sub_reason: subReason,
        reason: reason.trim() || null,
        notes: notes.trim() || null,
      })
      return { record: data, stage }
    },
    onSuccess: ({ record, stage }) => {
      if (stage === 'preliminary') {
        finishWizard()
        return
      }
      setOpenedCase(record)
      setStep(2)
      if (userId != null) {
        useProcedureDraftStore.getState().upsertDraft({
          id: draftId,
          userId,
          titleAr: invoice.customer?.name
            ? `مشكلة عقد — ${invoice.customer.name}`
            : `مشكلة عقد #${invoice.invoice_number ?? invoice.id}`,
          resumePath: `/contracts/${invoice.id}?resume=problem`,
          payload: {
            ...wizardDraftSnapshot,
            step: 2,
            caseType,
            openedCase: record,
          },
        })
      }
    },
  })

  const currentReturnSettlementDraft = (): ReturnDebtSettlementDraft => ({
    settlementTerm,
    cashSchedule,
    cashScheduleItems,
    downPayment: Number(downPayment) || 0,
    installmentAmount: Number(installmentAmount) || 0,
    intervalType,
    firstDueDate: firstDueDate || nextInstallmentInterval(settlementDate, intervalType),
  })

  const applyReturnSettlementTerm = (term: ReturnSettlementTerm) => {
    const remaining = liveReturnRemaining
    const defaults = defaultReturnDebtSettlement(settlementDate, remaining)
    setSettlementTerm(term)
    if (term === 'cash') {
      setCashSchedule('immediate')
      setCashScheduleItems([])
      setDownPayment(remaining > 0 ? String(remaining) : '')
      return
    }
    setDownPayment('0')
    setInstallmentAmount(
      remaining > 0 ? String(Math.ceil((remaining * 100) / 6) / 100) : '',
    )
    setIntervalType('monthly')
    setFirstDueDate(defaults.firstDueDate)
  }

  const completeReturnMutation = useMutation({
    mutationFn: async () => {
      if (!openedCase) throw new Error('لم تُفتح الحالة')
      const paid = Number(previewQuery.data?.total_paid ?? 0)
      const debt = deviceDebt !== '' ? Number(deviceDebt) : Number(previewQuery.data?.device_debt_amount ?? 0)
      const collectionAmount = Math.max(0, debt - paid)
      const payload: Record<string, unknown> = {
        device_debt_amount: deviceDebt !== '' ? Number(deviceDebt) : undefined,
        notes: notes.trim() || undefined,
      }
      if (collectionAmount > 0.009) {
        const settlementDraft = currentReturnSettlementDraft()
        Object.assign(payload, buildReturnDebtSettlementPayload(settlementDraft, collectionAmount))
        payload.payment_method = debtPaymentMethod
        if (returnDebtPaidNow(collectionAmount, settlementDraft) > 0.009 && debtPaymentMethod !== 'cash') {
          payload.collection_payment_account_id = debtAccountId || undefined
          payload.sender_transfer_number = senderTransferNumber.trim() || undefined
        }
      }
      const { data } = await api.post(`/contract-cases/${openedCase.id}/complete-return`, payload)
      return data
    },
    onSuccess: finishWizard,
  })

  const newSerialError = newSerial.trim() ? validateNewSerial(newSerial, { required: true }) : null
  const physicalSerialError = physicalSerial.trim() ? validateNewSerial(physicalSerial, { required: false }) : null
  const exchangeSerialsValid = !validateNewSerial(newSerial, { required: true }) && !physicalSerialError

  const completeExchangeMutation = useMutation({
    mutationFn: async () => {
      const serial = newSerial.trim()
      const err = validateNewSerial(serial, { required: true })
      if (err) throw new Error(err)
      const physErr = validateNewSerial(physicalSerial, { required: false })
      if (physErr) throw new Error(physErr)
      if (!openedCase || !serial) throw new Error('أدخل سيريال الجهاز الجديد')
      const { data } = await api.post(`/contract-cases/${openedCase.id}/complete-exchange`, {
        serial_number: serial,
        physical_serial: physicalSerial.trim() || undefined,
        disposition,
        notes: notes.trim() || undefined,
      })
      return data
    },
    onSuccess: finishWizard,
  })

  const completeSupportMutation = useMutation({
    mutationFn: async () => {
      if (!openedCase) throw new Error('لم تُفتح الحالة')
      const { data } = await api.post(`/contract-cases/${openedCase.id}/complete-support`, {
        employee_id: employeeId || undefined,
        scheduled_at: scheduledAt || undefined,
        notes: notes.trim() || undefined,
      })
      return data
    },
    onSuccess: finishWizard,
  })

  const completeCancelMutation = useMutation({
    mutationFn: async () => {
      if (!openedCase) throw new Error('لم تُفتح الحالة')
      const payload: Record<string, unknown> = {
        notes: notes.trim() || undefined,
      }
      const downAmount = Number(cancelPreviewQuery.data?.down_payment_amount ?? 0)
      payload.expected_refund_amount = downAmount
      if (downAmount > 0) {
        payload.refund_reference = refundReference.trim()
        if (refundVia === 'cash') {
          payload.refund_method = 'cash'
        } else {
          const account = (accountsQuery.data ?? []).find((a) => a.id === refundAccountId)
          if (!account) throw new Error('اختر حساب التحصيل للرد')
          payload.refund_method = account.payment_method
          payload.collection_payment_account_id = account.id
        }
      }
      const { data } = await api.post(`/contract-cases/${openedCase.id}/complete-cancel`, payload)
      return data
    },
    onSuccess: finishWizard,
    onError: () => {
      setRefundReference('')
      void cancelPreviewQuery.refetch()
    },
  })

  if (!open) return null

  const downPaymentAmount = Number(cancelPreviewQuery.data?.down_payment_amount ?? 0)
  const returnCollectionAmount = Math.max(
    0,
    Number(deviceDebt || previewQuery.data?.device_debt_amount || 0) - Number(previewQuery.data?.total_paid ?? 0),
  )
  const returnSettlementDraft = currentReturnSettlementDraft()
  const returnPaidNow = returnDebtPaidNow(returnCollectionAmount, returnSettlementDraft)
  const returnSettlementCheck = validateReturnDebtSettlement(
    returnCollectionAmount,
    returnSettlementDraft,
    maxInstallmentCount,
  )
  const returnSettlementReady =
    returnCollectionAmount <= 0.009 ||
    (returnSettlementCheck.valid &&
      (returnPaidNow <= 0.009 ||
        debtPaymentMethod === 'cash' ||
        (Boolean(debtAccountId) && senderTransferNumber.trim() !== '')))
  const cancelBlocked = caseType === 'cancel' && cancelPreviewQuery.data?.allowed === false
  const canCompleteCancel =
    cancelPreviewQuery.isSuccess && cancelPreviewQuery.data?.allowed === true &&
    (downPaymentAmount <= 0 ||
      (Boolean(refundReference.trim()) && (refundVia === 'cash' || Boolean(refundAccountId))))

  const pending =
    openCaseMutation.isPending ||
    completeReturnMutation.isPending ||
    completeExchangeMutation.isPending ||
    completeSupportMutation.isPending ||
    completeCancelMutation.isPending

  const error =
    openCaseMutation.error ??
    completeReturnMutation.error ??
    completeExchangeMutation.error ??
    completeSupportMutation.error ??
    completeCancelMutation.error

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-md">
      <div
        role="dialog"
        aria-modal="true"
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-outline-variant bg-surface-container-lowest p-lg shadow-xl ${
          step === 2 && (caseType === 'exchange' || (caseType === 'return' && returnCollectionAmount > 0.009))
            ? 'max-w-2xl'
            : 'max-w-lg'
        }`}
      >
        <div className="mb-md flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {caseType === 'exchange'
              ? 'استبدال جهاز العقد'
              : caseType === 'return'
                ? 'استرجاع جهاز العقد'
                : caseType === 'support'
                  ? 'دعم فني للعقد'
                  : caseType === 'cancel'
                    ? 'إلغاء التعاقد'
                    : invoice.contract_status === 'in_problem'
                      ? 'حل مشكلة العقد'
                      : 'تحويل العقد للمشاكل'}
          </h2>
          <button type="button" onClick={onClose} className="rounded p-1 hover:bg-surface-container-low">
            <Icon name="close" size={22} />
          </button>
        </div>

        {step === 0 && (
          <div className="space-y-sm">
            <p className="text-sm text-on-surface-variant">اختر نوع المشكلة:</p>
            {visibleTypeOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setCaseType(opt.value)
                  setExecutionStage('finalized')
                  setSubReason('')
                  setReason('')
                  setNotes('')
                  setOpenedCase(null)
                  setDeviceDebt('')
                  setStep(1)
                }}
                className="block w-full rounded-lg border border-outline-variant px-md py-sm text-start hover:border-primary hover:bg-primary/5"
              >
                <span className="font-medium">{opt.label}</span>
                <span className="mt-0.5 block text-xs text-on-surface-variant">{opt.description}</span>
              </button>
            ))}
          </div>
        )}

        {step === 1 && caseType && (
          <div className="space-y-md">
            <p className="text-sm font-medium">
              النوع: {TYPE_OPTIONS.find((o) => o.value === caseType)?.label}
            </p>
            {(caseType === 'return' || caseType === 'exchange') && (
              <div>
                <label className="mb-xs block text-sm text-on-surface-variant">مرحلة التنفيذ *</label>
                <div className="flex flex-wrap gap-sm text-sm">
                  <label className="flex cursor-pointer items-center gap-xs rounded-lg border border-outline-variant px-sm py-2">
                    <input
                      type="radio"
                      name="execution_stage"
                      checked={executionStage === 'preliminary'}
                      onChange={() => setExecutionStage('preliminary')}
                    />
                    {caseType === 'return' ? 'استرجاع مبدئي (تفاوض/فحص)' : 'استبدال مبدئي (فحص)'}
                  </label>
                  <label className="flex cursor-pointer items-center gap-xs rounded-lg border border-outline-variant px-sm py-2">
                    <input
                      type="radio"
                      name="execution_stage"
                      checked={executionStage === 'finalized'}
                      onChange={() => setExecutionStage('finalized')}
                    />
                    {caseType === 'return' ? 'استرجاع نهائي (فوري)' : 'استبدال نهائي (فوري)'}
                  </label>
                </div>
              </div>
            )}
            <div>
              <label className="mb-xs block text-sm text-on-surface-variant">السبب الفرعي *</label>
              <select
                value={subReason}
                onChange={(e) => setSubReason(e.target.value)}
                required
                className="w-full rounded-lg border border-outline-variant bg-surface px-sm py-2 text-sm"
              >
                <option value="">اختر السبب الفرعي…</option>
                {(SUB_REASON_OPTIONS[caseType] ?? []).map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-xs block text-sm text-on-surface-variant">السبب / الوصف *</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="mb-xs block text-sm text-on-surface-variant">ملاحظات</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
              />
            </div>
            {isPreliminaryChoice ? (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-sm text-xs text-amber-900">
                <p className="font-semibold">
                  إجراء مبدئي — لن يتم قفل العقد أو إيقاف الأقساط أو الاشتراك أو تحريك المخزون أو صرف/تحصيل أي مبالغ الآن.
                </p>
                {caseType === 'return' && previewQuery.data ? (
                  <dl className="mt-2 space-y-1 border-t border-amber-200 pt-2">
                    <div className="flex justify-between">
                      <dt>إجمالي المدفوع (تقديري):</dt>
                      <dd className="tabular-nums font-medium">
                        {Number(previewQuery.data.total_paid).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>مديونية الجهاز (تقديرية):</dt>
                      <dd className="tabular-nums font-medium">
                        {Number(previewQuery.data.device_debt_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>الصرف التقديري للعميل:</dt>
                      <dd className="tabular-nums font-semibold">
                        {Number(previewQuery.data.disbursement_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </dd>
                    </div>
                    <p className="pt-1 text-[11px] text-amber-800">
                      حساب تقديري فقط — سيتم إعادة حساب التسوية بتاريخ التنفيذ الفعلي من قسم المشاكل.
                    </p>
                  </dl>
                ) : null}
              </div>
            ) : null}
            {cancelBlocked ? (
              <p className="text-sm text-error">لا يمكن إلغاء التعاقد بعد تنفيذ الفني — استخدم الاسترجاع.</p>
            ) : null}
            {error && <p role="alert" className="text-sm text-error">{getErrorMessage(error)}</p>}
            <div className="flex justify-between gap-sm">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="rounded-lg border border-outline-variant px-md py-sm text-sm"
              >
                رجوع
              </button>
              <button
                type="button"
                disabled={
                  !subReason ||
                  !reason.trim() ||
                  pending ||
                  cancelBlocked ||
                  (!(invoice.lines && invoice.lines.length > 0) && invoiceDetailsQuery.isLoading)
                }
                onClick={() => openCaseMutation.mutate()}
                className="rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary disabled:opacity-50"
              >
                {pending
                  ? isPreliminaryChoice ? 'جاري الحفظ كمبدئي…' : 'جاري الفتح…'
                  : isPreliminaryChoice ? 'حفظ كمبدئي' : 'متابعة'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && caseType === 'return' && (
          <div className="space-y-md">
            {previewQuery.isLoading ? (
              <p className="text-sm text-on-surface-variant">جاري حساب المبالغ…</p>
            ) : previewQuery.isError ? (
              <p role="alert" className="text-sm text-error">{getErrorMessage(previewQuery.error)}</p>
            ) : previewQuery.data ? (
              <dl className="space-y-2 rounded-lg border border-outline-variant bg-surface-container-low p-sm text-sm">
                <div className="flex justify-between">
                  <dt className="text-on-surface-variant">إجمالي المدفوع</dt>
                  <dd className="tabular-nums font-medium">
                    {Number(previewQuery.data.total_paid).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  </dd>
                </div>
                {previewQuery.data.breakdown && (
                  <div className="space-y-1 rounded border border-outline-variant/60 bg-surface-container-lowest px-sm py-sm text-xs text-on-surface-variant">
                    <p className="font-medium text-on-surface">تفصيل المديونية المحسوبة</p>
                    <p>
                      رسوم فك:{' '}
                      {Number(previewQuery.data.breakdown.uninstall_fee).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                    </p>
                    <p>
                      رسوم سوفت:{' '}
                      {Number(previewQuery.data.breakdown.software_fee).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                    </p>
                    <p>
                      25% من كاش اشتراك سنوي:{' '}
                      {Number(previewQuery.data.breakdown.cash_annual_portion).toLocaleString(
                        'ar-EG',
                        { numberingSystem: 'latn' },
                      )}{' '}
                      ج.م
                      {previewQuery.data.breakdown.cash_annual_basis_label ? (
                        <span className="text-on-surface-variant">
                          {' '}(القاعدة: {previewQuery.data.breakdown.cash_annual_basis_label === 'cash_annual_price' ? 'سعر الكاش السنوي' : previewQuery.data.breakdown.cash_annual_basis_label === 'cash_price' ? 'سعر الكاش' : 'سعر البيع'}
                          {previewQuery.data.breakdown.cash_annual_base_amount != null
                            ? ` — ${Number(previewQuery.data.breakdown.cash_annual_base_amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`
                            : ''}
                          )
                        </span>
                      ) : null}
                    </p>
                    <p>
                      فائدة ({Number(previewQuery.data.breakdown.months)} شهر ×{' '}
                      {Number(previewQuery.data.breakdown.monthly_interest_amount).toLocaleString(
                        'ar-EG',
                      )}
                      ):{' '}
                      {Number(previewQuery.data.breakdown.interest_total).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                    </p>
                    {previewQuery.data.breakdown.installation_executed_at ? (
                      <p>
                        تاريخ تنفيذ التركيب:{' '}
                        {previewQuery.data.breakdown.installation_executed_at}
                      </p>
                    ) : (
                      <p>لم يُسجَّل تنفيذ تركيب بعد — الفائدة = 0</p>
                    )}
                  </div>
                )}
                <div>
                  <label className="mb-xs block text-on-surface-variant">
                    مديونية الجهاز (ج.م) — يمكن تعديلها يدوياً
                  </label>
                  <NumericInput
                    type="number"
                    min={0}
                    value={deviceDebt}
                    onChange={(e) => setDeviceDebt(e.target.value)}
                    className="w-full rounded border border-outline-variant px-sm py-2 tabular-nums"
                  />
                </div>
                <div className="flex justify-between">
                  <dt className="text-on-surface-variant">أمر الدفع للعميل</dt>
                  <dd className="tabular-nums font-bold text-secondary">
                    {Number(
                      Math.max(0, Number(previewQuery.data.total_paid) - Number(deviceDebt || 0)),
                    ).toLocaleString('ar-EG', { numberingSystem: 'latn' })}{' '}
                    ج.م
                  </dd>
                </div>
                {returnCollectionAmount > 0.009 ? (
                  <div className="space-y-sm border-t border-outline-variant pt-sm">
                    <div className="flex justify-between">
                      <dt className="font-medium text-on-surface">المطلوب تحصيله من العميل</dt>
                      <dd className="tabular-nums font-bold text-error">
                        {returnCollectionAmount.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </dd>
                    </div>
                    <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-on-surface-variant">طريقة السداد</p>
                      <div className={`${posModeToggleGroupClass} w-full sm:w-[11rem] text-xs`}>
                        {(['cash', 'installment'] as const).map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => applyReturnSettlementTerm(term)}
                            className={posModeToggle(settlementTerm === term)}
                          >
                            {term === 'cash' ? 'كاش' : 'تقسيط'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {settlementTerm === 'installment' ? (
                      <div className="space-y-sm">
                        <div className={`${posModeToggleGroupClass} w-full sm:w-[11rem] text-xs`}>
                          {(['monthly', 'weekly'] as const).map((type) => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => {
                                setIntervalType(type)
                                setFirstDueDate(nextInstallmentInterval(settlementDate, type))
                              }}
                              className={posModeToggle(intervalType === type)}
                            >
                              {type === 'monthly' ? 'شهري' : 'أسبوعي'}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                          <div>
                            <label className={posLabelClass}>المقدم</label>
                            <PosMoneyInput
                              min={0}
                              step="0.01"
                              value={downPayment}
                              onChange={(e) => setDownPayment(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className={posLabelClass}>قيمة القسط</label>
                            <PosMoneyInput
                              min={0}
                              step="0.01"
                              value={installmentAmount}
                              onChange={(e) => setInstallmentAmount(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className={posLabelClass}>عدد الأقساط</label>
                            <div className={`${posStaticFieldClass} bg-surface-container-low font-medium tabular-nums`}>
                              {returnSettlementCheck.installmentCount > 0 ? returnSettlementCheck.installmentCount : '—'}
                            </div>
                            <p className="mt-1 text-[11px] text-on-surface-variant">
                              الحد الأقصى {maxInstallmentCount} قسط
                            </p>
                          </div>
                          <div>
                            <label className={posLabelClass}>أول استحقاق</label>
                            <AppDatePicker
                              value={firstDueDate}
                              onChange={(value) => setFirstDueDate(value)}
                              className={posInputClass}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          المتبقي بعد المقدم:{' '}
                          <span className="font-medium tabular-nums text-on-surface">
                            {returnDebtRemainder(returnCollectionAmount, returnSettlementDraft).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                          </span>
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-sm">
                        <CashScheduleSelector
                          schedule={cashSchedule}
                          contractDate={settlementDate}
                          lineTotal={returnCollectionAmount}
                          downPayment={Number(downPayment) || 0}
                          onChange={(nextSchedule) => {
                            const next = applyReturnCashSchedule(
                              returnSettlementDraft,
                              nextSchedule,
                              returnCollectionAmount,
                              settlementDate,
                            )
                            setCashSchedule(next.cashSchedule)
                            setDownPayment(String(next.downPayment || ''))
                            setCashScheduleItems(next.cashScheduleItems)
                          }}
                        />
                        {isCustomCashSchedule(cashSchedule) ? (
                          <CashInstallmentScheduleEditor
                            items={cashScheduleItems}
                            remainder={cashRemainder(returnCollectionAmount, Number(downPayment) || 0)}
                            maxCount={maxInstallmentCount}
                            contractDate={settlementDate}
                            onChange={setCashScheduleItems}
                          />
                        ) : null}
                        <div>
                          <label className={posLabelClass}>
                            {cashSchedule === 'immediate' ? 'المبلغ المطلوب الآن' : 'مقدم (اختياري)'}
                          </label>
                          <PosMoneyInput
                            min={0}
                            max={returnCollectionAmount}
                            step="0.01"
                            value={cashSchedule === 'immediate' ? returnCollectionAmount : downPayment}
                            disabled={cashSchedule === 'immediate'}
                            onChange={(e) => setDownPayment(e.target.value)}
                          />
                        </div>
                      </div>
                    )}
                    {returnSettlementCheck.errors.map((message) => (
                      <p key={message} className="text-xs text-error">
                        {message}
                      </p>
                    ))}
                    <label className="block">
                      <span className="mb-xs block text-on-surface-variant">طريقة الدفع</span>
                      <select
                        value={debtPaymentMethod}
                        onChange={(e) => setDebtPaymentMethod(e.target.value as 'cash' | 'wallet' | 'instapay' | 'bank_transfer')}
                        className="w-full rounded border border-outline-variant px-sm py-2"
                      >
                        <option value="cash">نقدي</option>
                        <option value="wallet">محفظة</option>
                        <option value="instapay">انستا</option>
                        <option value="bank_transfer">تحويل بنكي</option>
                      </select>
                    </label>
                    {returnPaidNow > 0.009 && debtPaymentMethod !== 'cash' ? (
                      <>
                        <select
                          value={debtAccountId}
                          onChange={(e) => setDebtAccountId(e.target.value ? Number(e.target.value) : '')}
                          className="w-full rounded border border-outline-variant px-sm py-2"
                        >
                          <option value="">اختر حساب التحصيل</option>
                          {(accountsQuery.data ?? []).filter((account) => account.payment_method === debtPaymentMethod).map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.beneficiary_name}
                              {account.phone ? ` — ${account.phone}` : ''}
                              {account.bank_name ? ` — ${account.bank_name}` : ''}
                            </option>
                          ))}
                        </select>
                        <label className="block">
                          <span className="mb-xs block text-on-surface-variant">رقم التحويل من العميل</span>
                          <input
                            value={senderTransferNumber}
                            onChange={(e) => setSenderTransferNumber(e.target.value)}
                            className="w-full rounded border border-outline-variant px-sm py-2"
                          />
                        </label>
                      </>
                    ) : null}
                    {returnPaidNow > 0.009 ? (
                      <p className="text-xs text-on-surface-variant">
                        المطلوب الآن:{' '}
                        <span className="font-medium tabular-nums text-on-surface">
                          {returnPaidNow.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-on-surface-variant">لا يُحصَّل مبلغ الآن — يُجدول الباقي للتحصيل لاحقاً.</p>
                    )}
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-sm text-on-surface-variant">جاري تجهيز حالة الاسترجاع…</p>
            )}
            {error && <p className="text-sm text-error">{getErrorMessage(error)}</p>}
            <div className="flex justify-between gap-sm">
              <button type="button" onClick={onClose} className="rounded-lg border border-outline-variant px-md py-sm text-sm">
                إلغاء
              </button>
              <button
                type="button"
                disabled={pending || !previewQuery.isSuccess || !returnSettlementReady}
                onClick={() => completeReturnMutation.mutate()}
                className="rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error disabled:opacity-50"
              >
                {pending ? 'جاري الاسترجاع…' : 'إكمال الاسترجاع'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && caseType === 'exchange' && (
          <div className="space-y-lg">
            <div className="rounded-xl border border-primary/20 bg-primary/5 px-md py-sm">
              <div className="flex items-start gap-sm">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Icon name="swap_horiz" size={22} />
                </span>
                <div>
                  <h3 className="font-semibold text-on-surface">استبدال جهاز العقد</h3>
                  <p className="mt-0.5 text-xs leading-5 text-on-surface-variant">
                    حدد مصير الجهاز الحالي، ثم اكتب سيريال الجهاز الجديد. اليوزر ورقم الشريحة ينتقلان للجهاز الجديد.
                  </p>
                  <p className="mt-1 text-xs font-medium text-primary" dir="ltr">
                    الجهاز الحالي: {deviceLine?.product_unit?.serial_number || deviceLine?.serial_number || `#${deviceLine?.product_unit_id ?? '—'}`}
                  </p>
                </div>
              </div>
            </div>

            <fieldset>
              <legend className="mb-sm text-sm font-semibold text-on-surface">حالة الجهاز المستبدَل</legend>
              <div className="grid gap-sm sm:grid-cols-2">
                <label
                  className={`flex cursor-pointer items-start gap-sm rounded-xl border p-md transition-colors ${
                    disposition === 'good'
                      ? 'border-primary bg-primary/10 ring-1 ring-primary/20'
                      : 'border-outline-variant bg-surface-container-low hover:border-primary/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="disposition"
                    checked={disposition === 'good'}
                    onChange={() => setDisposition('good')}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-on-surface">الجهاز سليم</span>
                    <span className="mt-1 block text-xs text-on-surface-variant">يعود إلى المخزون كجهاز متاح</span>
                  </span>
                </label>
                <label
                  className={`flex cursor-pointer items-start gap-sm rounded-xl border p-md transition-colors ${
                    disposition === 'faulty'
                      ? 'border-error bg-error/10 ring-1 ring-error/20'
                      : 'border-outline-variant bg-surface-container-low hover:border-error/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="disposition"
                    checked={disposition === 'faulty'}
                    onChange={() => setDisposition('faulty')}
                    className="mt-1 accent-error"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-on-surface">الجهاز به عطل</span>
                    <span className="mt-1 block text-xs text-on-surface-variant">يُنقل إلى عهدة الصيانة</span>
                  </span>
                </label>
              </div>
            </fieldset>

            <div className="rounded-xl border border-outline-variant bg-surface-container-low p-md">
              <div className="mb-sm">
                <h3 className="text-sm font-semibold text-on-surface">الجهاز البديل</h3>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {stockCountQuery.isLoading
                    ? 'جاري التحقق من المخزون…'
                    : `${(stockCountQuery.data ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })} جهاز متاح في المخزن`}
                </p>
              </div>
              <div className="grid gap-sm sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-xs block text-on-surface-variant">السيريال الجديد</span>
                  <input
                    required
                    dir="ltr"
                    inputMode="numeric"
                    value={newSerial}
                    onChange={(e) => setNewSerial(e.target.value)}
                    className={`w-full rounded-lg border bg-surface-container-lowest px-sm py-2 text-sm ${
                      newSerialError ? 'border-error' : 'border-outline-variant'
                    }`}
                  />
                  {newSerialError ? (
                    <p role="alert" className="mt-1 text-xs text-error">{newSerialError}</p>
                  ) : null}
                </label>
                <label className="block text-sm">
                  <span className="mb-xs block text-on-surface-variant">السيريال الفعلي (اختياري)</span>
                  <input
                    dir="ltr"
                    inputMode="numeric"
                    value={physicalSerial}
                    onChange={(e) => setPhysicalSerial(e.target.value)}
                    className={`w-full rounded-lg border bg-surface-container-lowest px-sm py-2 text-sm ${
                      physicalSerialError ? 'border-error' : 'border-outline-variant'
                    }`}
                  />
                  {physicalSerialError ? (
                    <p role="alert" className="mt-1 text-xs text-error">{physicalSerialError}</p>
                  ) : null}
                </label>
              </div>
              <div className="mt-sm grid gap-xs rounded-lg border border-primary/30 bg-primary/5 p-sm text-xs sm:grid-cols-2">
                <p className="font-semibold text-primary sm:col-span-2">هينتقل من الجهاز الحالي</p>
                <p className="text-on-surface-variant">
                  اليوزر:{' '}
                  <span className="font-semibold text-on-surface" dir="ltr">
                    {deviceLine?.product_unit?.username || deviceLine?.username || '—'}
                  </span>
                </p>
                <p className="text-on-surface-variant">
                  الشريحة:{' '}
                  <span className="font-semibold text-on-surface" dir="ltr">
                    {deviceLine?.product_unit?.sim_number || deviceLine?.sim_number || '—'}
                  </span>
                </p>
              </div>
              {stockCountQuery.data === 0 ? (
                <p className="mt-sm text-sm text-error" role="alert">لا يوجد جهاز متاح في مخزون الفرع.</p>
              ) : null}
            </div>
            {error && (
              <p className="rounded-lg border border-error/30 bg-error/10 px-sm py-2 text-sm text-error" role="alert">
                {getErrorMessage(error)}
              </p>
            )}
            <div className="flex flex-col-reverse gap-sm border-t border-outline-variant pt-md sm:flex-row sm:justify-between">
              <button type="button" onClick={onClose} className="h-10 rounded-lg border border-outline-variant px-md text-sm hover:bg-surface-container-low">
                إلغاء
              </button>
              <button
                type="button"
                disabled={!exchangeSerialsValid || stockCountQuery.data === 0 || pending}
                onClick={() => completeExchangeMutation.mutate()}
                className="inline-flex h-10 items-center justify-center gap-xs rounded-lg bg-primary px-lg text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="swap_horiz" size={18} />
                {pending ? 'جاري الاستبدال…' : 'إكمال الاستبدال'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && caseType === 'support' && (
          <div className="space-y-md">
            <div>
              <label className="mb-xs block text-sm text-on-surface-variant">الفني (اختياري)</label>
              <select
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
              >
                <option value="">بدون إسناد</option>
                {(employeesQuery.data ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-xs block text-sm text-on-surface-variant">موعد الزيارة (اختياري)</label>
              <AppDateTimePicker
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e)}
                className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
              />
            </div>
            {error && <p className="text-sm text-error">{getErrorMessage(error)}</p>}
            <div className="flex justify-between gap-sm">
              <button type="button" onClick={onClose} className="rounded-lg border border-outline-variant px-md py-sm text-sm">
                إلغاء
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => completeSupportMutation.mutate()}
                className="rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary disabled:opacity-50"
              >
                {pending ? 'جاري الإنشاء…' : 'إنشاء مهمة الدعم'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && caseType === 'cancel' && (
          <div className="space-y-md">
            {cancelPreviewQuery.isLoading ? (
              <p className="text-sm text-on-surface-variant">جاري حساب المبلغ المدفوع القابل للاسترداد…</p>
            ) : (
              <>
                <p className="text-sm text-on-surface-variant">
                  {invoice.contract_kind === 'subscription_renewal'
                    ? 'سيتم إلغاء عقد التجديد والتراجع عن تمديد الاشتراك واسترداد المبلغ المدفوع. يظل جهاز العميل مسجلًا لديه ولن يعود للمخزن.'
                    : 'سيتم إلغاء مهمة الفني وإرجاع الجهاز للمخزن وتغيير حالة العقد إلى ملغى.'}
                </p>
                {downPaymentAmount > 0 ? (
                  <div className="space-y-sm rounded-lg border border-outline-variant bg-surface-container-low p-sm text-sm">
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">
                        {invoice.contract_kind === 'subscription_renewal'
                          ? 'المبلغ المدفوع المستحق للاسترداد'
                          : 'المبلغ المدفوع / المقدم المستحق للرد'}
                      </span>
                      <span className="tabular-nums font-medium">
                        {downPaymentAmount.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                      </span>
                    </div>
                    <div className="space-y-1 text-xs text-on-surface-variant">
                      <p className="font-medium text-on-surface">طريقة الدفع الأصلية (للعلم)</p>
                      {(cancelPreviewQuery.data?.payments ?? []).map((p) => (
                        <p key={p.id}>
                          {Number(p.amount).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م — {originalPaymentLabel(p)}
                        </p>
                      ))}
                    </div>
                    <div>
                      <p className="mb-xs text-on-surface-variant">وجهة رد المبلغ</p>
                      <div className="flex flex-wrap gap-sm">
                        <label className="flex items-center gap-1 text-sm">
                          <input
                            type="radio"
                            name="refundVia"
                            checked={refundVia === 'cash'}
                            onChange={() => {
                              setRefundVia('cash')
                              setRefundAccountId('')
                            }}
                          />
                          نقدي
                        </label>
                        <label className="flex items-center gap-1 text-sm">
                          <input
                            type="radio"
                            name="refundVia"
                            checked={refundVia === 'account'}
                            onChange={() => setRefundVia('account')}
                          />
                          حساب تحصيل
                        </label>
                      </div>
                    </div>
                    {refundVia === 'account' && (
                      <select
                        value={refundAccountId}
                        onChange={(e) => setRefundAccountId(e.target.value ? Number(e.target.value) : '')}
                        className="w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
                      >
                        <option value="">اختر الحساب</option>
                        {(accountsQuery.data ?? []).map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.beneficiary_name}
                            {account.phone ? ` — ${account.phone}` : ''}
                            {account.bank_name ? ` — ${account.bank_name}` : ''}
                            {` (${PAYMENT_METHOD_LABELS[account.payment_method] ?? account.payment_method})`}
                          </option>
                        ))}
                      </select>
                    )}
                    <label className="block text-sm">
                      <span>{refundVia === 'cash' ? 'رقم إيصال تسليم المبلغ للعميل' : 'مرجع التحويل المنفّذ'}</span>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        className="mt-1 block w-full rounded-lg border border-outline-variant px-sm py-2"
                        value={refundReference}
                        onChange={(e) => setRefundReference(e.target.value)}
                      />
                    </label>
                  </div>
                ) : (
                  <p className="text-sm text-on-surface-variant">
                    لا توجد مدفوعات نشطة قابلة للاسترداد على هذا العقد.
                  </p>
                )}
              </>
            )}
            {error && <p className="text-sm text-error">{getErrorMessage(error)}</p>}
            <div className="flex justify-between gap-sm">
              <button type="button" onClick={onClose} className="rounded-lg border border-outline-variant px-md py-sm text-sm">
                إلغاء
              </button>
              <button
                type="button"
                disabled={pending || !canCompleteCancel}
                onClick={() => completeCancelMutation.mutate()}
                className="rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error disabled:opacity-50"
              >
                {pending ? 'جاري الإلغاء…' : downPaymentAmount > 0 ? 'تسجيل الصرف وإكمال الإلغاء' : 'إكمال إلغاء التعاقد'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
    </>
  )
}
