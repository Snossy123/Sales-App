import { contractReviewPermissions } from '../lib/contractReviewPermissions'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useInteractions,
} from '@floating-ui/react'
import { api, getErrorMessage } from '../api/client'
import type { InvoiceDeviceProblemsResponse, SalesInvoice } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { Modal } from '../components/Modal'
import { ToastBanner } from '../components/ToastBanner'
import { RevertContractCaseModal, type RevertCaseTarget } from '../components/contracts/RevertContractCaseModal'
import { ContractDeletionError } from '../components/contracts/ContractDeletionError'
import { ContractDeviceProblemsTab } from '../components/contracts/ContractDeviceProblemsTab'
import { ContractFollowUpTab } from '../components/contracts/ContractFollowUpTab'
import { ContractInstallmentsTab } from '../components/contracts/ContractInstallmentsTab'
import { ContractPaymentsTab } from '../components/contracts/ContractPaymentsTab'
import { ContractPrintActions } from '../components/contracts/ContractPrintActions'
import { ContractReviewDetails } from '../components/contracts/ContractReviewDetails'
import { ContractReturnSettlementSection } from '../components/contracts/ContractReturnSettlementSection'
import { ContractProblemWizard } from '../components/contracts/ContractProblemWizard'
import { CorrectContractCustomerModal } from '../components/contracts/CorrectContractCustomerModal'
import { ConvertCashToInstallmentModal } from '../components/contracts/ConvertCashToInstallmentModal'
import { Icon } from '../components/Icon'
import { SalesPageShell } from '../components/SalesPageShell'
import { InstallationReservationNotice } from '../components/contracts/InstallationReservationNotice'
import { StatusBadge } from '../components/StatusBadge'
import { useAuthStore } from '../stores/authStore'
import { userCanPerform } from '../lib/access'
import {
  collectionPaymentMethodLabel,
  contractSourceLabel,
  convertToInstallmentLabel,
  fmtContractDateTime,
  fmtContractMoney,
  fmtInvoiceContractDateTime,
  resolveCollectionPaymentMethod,
  reversedPaidTotal,
} from '../lib/contractFields'
import { contractKindLabel } from '../lib/contractKinds'
import {
  canCancelContract,
  canConvertContractToProblems,
  canExchangeContract,
  canRejectContract,
  canReturnContract,
  canSupportContract,
  type ContractProblemCaseType,
} from '../lib/contractCases'
import { canConvertCashToInstallment, canEditContract, canOperateContract, contractEditPath, isClosedContract } from '../lib/contractEdit'
import { contractStatusLabel } from '../lib/contractStatus'
import { reviewStatusForBadge, reviewStatusLabel } from '../lib/sales'
import { ContractReviewDecisionPanel } from '../components/contracts/ContractReviewDecisionPanel'
import { ContractWarrantySection } from '../components/contracts/ContractWarrantySection'
import { CaseStageChip, CaseStatusBadge, CaseTypeBadge } from '../components/contracts/ContractCaseBadges'
import { canPrintWarrantyCard } from '../lib/warrantyCard'
import { formatRelativeAgeAr, localizeAuditNoteLine } from '../lib/relativeTimeAr'
import { reconcileContractLedger } from '../lib/customerContracts'

const CONTRACT_TABS = [
  { id: 'details', label: 'التفاصيل' },
  { id: 'warranty', label: 'كارت الضمان' },
  { id: 'problems', label: 'مشاكل الجهاز' },
  { id: 'installments', label: 'الأقساط' },
  { id: 'payments', label: 'سجل المدفوعات' },
  { id: 'follow_up', label: 'متابعة التحصيل' },
] as const

type ContractTabId = (typeof CONTRACT_TABS)[number]['id']

function isContractTabId(value: string | null): value is ContractTabId {
  return CONTRACT_TABS.some((tab) => tab.id === value)
}

export function ContractDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canViewDecision = contractReviewPermissions(user).canView
  const canViewFollowUpHistory = userCanPerform(user, 'installments.view')
  const [searchParams, setSearchParams] = useSearchParams()
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardCaseType, setWizardCaseType] = useState<ContractProblemCaseType | null>(null)
  const [convertOpen, setConvertOpen] = useState(false)
  const [correctCustomerOpen, setCorrectCustomerOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteReason, setDeleteReason] = useState('')
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const {
    refs: moreMenuRefs,
    floatingStyles: moreMenuStyles,
    context: moreMenuContext,
  } = useFloating({
    open: moreMenuOpen,
    onOpenChange: setMoreMenuOpen,
    placement: 'bottom-end',
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  })
  const moreMenuDismiss = useDismiss(moreMenuContext)
  const { getReferenceProps: getMoreRefProps, getFloatingProps: getMoreFloatingProps } = useInteractions([moreMenuDismiss])
  const [revertTarget, setRevertTarget] = useState<RevertCaseTarget | null>(null)
  const [revertError, setRevertError] = useState<string | null>(null)
  const [revertSuccess, setRevertSuccess] = useState<string | null>(null)
  const canDelete = userCanPerform(user, 'sales.invoices.delete')
  const deleteMutation = useMutation({
    mutationFn: async (reason: string) => {
      await api.delete(`/sales-invoices/${id}`, { data: { reason } })
    },
    onSuccess: async () => {
      setDeleteOpen(false)
      setDeleteReason('')
      await queryClient.invalidateQueries()
    },
  })

  const query = useQuery({
    queryKey: ['sales-invoice', 'contract-detail', id],
    queryFn: async () => {
      const { data } = await api.get<SalesInvoice>(`/sales-invoices/${id}`, {
        params: {
          include:
            'customer.guarantors,branch,distributor,salesUser,lines,lines.productUnit,lines.service,lines.technician,lines.installmentPlan.items,sourceInvoice.customer,sourceInvoice.lines.installmentPlan.items,sourceInvoice.installmentPlans.items,ownershipTransferRecord.fromCustomer,ownershipTransferRecord.toCustomer,ownershipTransfer.toCustomer,ownershipTransfer.transferInvoice,paymentTransactions.user,paymentTransactions.installmentItem',
        },
      })
      return data
    },
    enabled: Boolean(id),
  })

  const invoice = query.data
  const visibleTabs = useMemo(
    () =>
      CONTRACT_TABS.filter((tab) => {
        if (tab.id === 'follow_up' && !canViewFollowUpHistory) return false
        if (tab.id === 'warranty' && invoice && !canPrintWarrantyCard(invoice)) return false
        return true
      }),
    [canViewFollowUpHistory, invoice],
  )

  const tabParam = searchParams.get('tab')
  const activeTab: ContractTabId =
    isContractTabId(tabParam) && visibleTabs.some((tab) => tab.id === tabParam)
      ? tabParam
      : 'details'

  const problemsQuery = useQuery({
    queryKey: ['sales-invoice', 'device-problems', id],
    queryFn: async () => {
      const { data } = await api.get<InvoiceDeviceProblemsResponse>(`/sales-invoices/${id}/device-problems`)
      return data
    },
    enabled: Boolean(id),
  })

  const canRevertCase = userCanPerform(user, 'contract_cases.manage')
  const revertMutation = useMutation({
    mutationFn: async ({ caseId, note }: { caseId: number; note: string }) => {
      const { data } = await api.post(`/contract-cases/${caseId}/revert`, { note })
      return data
    },
    onSuccess: async (_data, vars) => {
      const isReopenSupport =
        revertTarget?.case_type === 'support' && revertTarget?.status === 'completed'
      setRevertTarget(null)
      setRevertError(null)
      setRevertSuccess(
        isReopenSupport
          ? `تمت إعادة فتح مشكلة الدعم #${vars.caseId} ومهمتها المرتبطة للمتابعة.`
          : `تم إرجاع الحالة #${vars.caseId} بنجاح وتحديث العقد والمهمة المرتبطة.`,
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', id] }),
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'device-problems', id] }),
        queryClient.invalidateQueries({ queryKey: ['contract-cases'] }),
        queryClient.invalidateQueries({ queryKey: ['installments'] }),
        queryClient.invalidateQueries({ queryKey: ['support-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        queryClient.invalidateQueries({ queryKey: ['product-units'] }),
        queryClient.invalidateQueries({ queryKey: ['gps-stock'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
      ])
    },
    onError: (err) => setRevertError(getErrorMessage(err)),
  })

  const setActiveTab = (tab: ContractTabId) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (tab === 'details') next.delete('tab')
        else next.set('tab', tab)
        return next
      },
      { replace: true },
    )
  }

  useEffect(() => {
    if (searchParams.get('resume') === 'problem') {
      setWizardOpen(true)
    }
  }, [searchParams])

  const isReturned = invoice?.contract_status === 'returned'
  const isLockedClosed = isReturned || invoice?.contract_status === 'cancelled'
  const isInProblem = invoice?.contract_status === 'in_problem'
  const activeOpenCase = (problemsQuery.data?.cases ?? []).find(
    (item) =>
      (!invoice?.id || !item.sales_invoice?.id || item.sales_invoice.id === invoice.id) &&
      item.execution_stage !== 'preliminary' &&
      item.execution_stage !== 'cancelled' &&
      ['open', 'in_progress'].includes(item.status),
  )
  const hasActiveOpenCase = isInProblem && Boolean(activeOpenCase)
  const canOperate = canOperateContract(user, invoice)
  const canReject = !isLockedClosed && canRejectContract(user, invoice)
  const canExchange = !isLockedClosed && !isInProblem && canExchangeContract(user, invoice)
  const canReturn = !isLockedClosed && !isInProblem && canReturnContract(user, invoice)
  const canSupport = !isLockedClosed && !isInProblem && canSupportContract(user, invoice)
  const canCancel = !isLockedClosed && !isInProblem && canCancelContract(user, invoice)
  const canConvertToProblems = !isLockedClosed && !isInProblem && canConvertContractToProblems(user, invoice)

  const openWizard = (caseType?: ContractProblemCaseType) => {
    setWizardCaseType(caseType ?? null)
    setWizardOpen(true)
  }

  const openCasesCount = (problemsQuery.data?.cases ?? []).filter(
    (item) =>
      (!invoice?.id || !item.sales_invoice?.id || item.sales_invoice.id === invoice.id) &&
      item.execution_stage !== 'cancelled' &&
      ['open', 'in_progress'].includes(item.status),
  ).length
  const ledger = invoice ? reconcileContractLedger(invoice) : null
  const activeOutstanding = ledger ? ledger.confirmedOutstanding : 0
  const hasOverdue = ledger ? ledger.confirmedOverdue > 0.009 : false

  const closeWizard = () => {
    setWizardOpen(false)
    setWizardCaseType(null)
    if (searchParams.get('resume') === 'problem') {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('resume')
          return next
        },
        { replace: true },
      )
    }
  }

  const handleWizardComplete = () => {
    closeWizard()
    queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', id] })
    queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'device-problems', id] })
    queryClient.invalidateQueries({ queryKey: ['contract-cases'] })
    queryClient.invalidateQueries({ queryKey: ['installments'] })
    queryClient.invalidateQueries({ queryKey: ['support-tasks'] })
    queryClient.invalidateQueries({ queryKey: ['inventory'] })
    queryClient.invalidateQueries({ queryKey: ['product-units'] })
    queryClient.invalidateQueries({ queryKey: ['gps-stock'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['customers'] })
  }

  return (
    <div>
      {/* Breadcrumb separated from actions */}
      <nav aria-label="مسار التنقل" className="mb-sm flex flex-wrap items-center justify-between gap-sm text-[13px] text-on-surface-variant">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link to="/contracts" className="hover:text-primary hover:underline">
              العقود
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li className="font-semibold text-on-surface" dir="ltr">
            {invoice?.invoice_number || (id ? `#${id}` : '—')}
          </li>
        </ol>
        <Link
          to={invoice?.customer_id ? `/customers/${invoice.customer_id}` : '/customers'}
          className="inline-flex items-center gap-1 font-medium text-on-surface-variant hover:text-primary hover:underline"
        >
          <Icon name="arrow_forward" size={16} />
          العودة للعميل
        </Link>
      </nav>

    <SalesPageShell
      title={invoice?.customer?.name ? `عقد ${invoice.customer.name}` : 'تفاصيل العقد'}
      subtitle={
        invoice
          ? [
              invoice.invoice_number,
              contractKindLabel(invoice.contract_kind),
              contractSourceLabel(invoice),
              fmtInvoiceContractDateTime(invoice),
            ]
              .filter(Boolean)
              .join(' · ')
          : undefined
      }
      headerExtra={
        invoice ? (
          <div className="mt-xs flex flex-wrap gap-xs">
            {invoice.contract_status !== 'returned' ? (
              <StatusBadge
                status={reviewStatusForBadge(invoice.review_status)}
                label={reviewStatusLabel(invoice.review_status)}
              />
            ) : null}
            {(() => {
              const reversed = reversedPaidTotal(invoice)
              if (invoice.review_status === 'rejected' || invoice.contract_status === 'cancelled') {
                return reversed > 0 ? (
                  <StatusBadge
                    status="cancelled"
                    label={`تم عكس/استرداد ${fmtContractMoney(reversed)}`}
                  />
                ) : (
                  <StatusBadge
                    status="cancelled"
                    label={invoice.review_status === 'rejected' ? 'ملغى بعد الرفض' : 'ملغى'}
                  />
                )
              }
              if (invoice.review_status === 'pending') {
                if (
                  invoice.contract_kind === 'subscription_renewal' &&
                  invoice.payment_term === 'installment' &&
                  Number(invoice.paid_amount ?? 0) <= 0
                ) {
                  return <StatusBadge status="pending" label="بانتظار سداد أول قسط/المقدم" />
                }
                return null
              }
              return (
                <StatusBadge
                  status={invoice.contract_status ?? 'active'}
                  label={contractStatusLabel(invoice.contract_status)}
                />
              )
            })()}
            {invoice.contract_status !== 'returned' &&
            invoice.contract_status !== 'cancelled' &&
            invoice.review_status !== 'rejected' &&
            invoice.payment_status ? (
              <StatusBadge status={invoice.payment_status} />
            ) : null}
            <InstallationReservationNotice invoice={invoice} />
          </div>
        ) : undefined
      }
      actions={
        <div className="flex max-w-full flex-wrap items-center gap-sm sm:justify-end">
          {/* ONE Primary next-step action */}
          {hasActiveOpenCase && canRevertCase && activeOpenCase ? (
            <button
              type="button"
              onClick={() => setActiveTab('problems')}
              className="inline-flex h-10 shrink-0 items-center gap-xs whitespace-nowrap rounded-lg bg-primary px-md text-sm font-semibold text-on-primary hover:bg-primary/90"
            >
              <Icon name="report_problem" size={18} />
              مشاكل الجهاز ({openCasesCount})
            </button>
          ) : invoice && canConvertToProblems ? (
            <button
              type="button"
              onClick={() => openWizard()}
              className="inline-flex h-10 shrink-0 items-center gap-xs whitespace-nowrap rounded-lg bg-primary px-md text-sm font-semibold text-on-primary hover:bg-primary/90"
            >
              <Icon name="report_problem" size={18} />
              تحويل للمشاكل
            </button>
          ) : null}

          {invoice && canOperate ? (
            <ContractPrintActions
              invoice={invoice}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-xs whitespace-nowrap rounded-lg border border-outline-variant bg-surface-container-lowest px-md text-sm font-semibold text-on-surface hover:bg-surface-container-low"
            />
          ) : null}

          {/* Overflow menu for secondary & danger actions (portal + z-[80] above sidebar) */}
          {invoice ? (
            <>
              <button
                ref={moreMenuRefs.setReference}
                type="button"
                aria-label="المزيد من إجراءات العقد"
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                {...getMoreRefProps({
                  onClick: () => setMoreMenuOpen((p) => !p),
                })}
                className="inline-flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm font-medium text-on-surface hover:bg-surface-container-low"
              >
                <Icon name="more_horiz" size={18} />
                <span>المزيد</span>
              </button>

              {moreMenuOpen ? (
                <FloatingPortal>
                  <div
                    ref={moreMenuRefs.setFloating}
                    style={moreMenuStyles}
                    role="menu"
                    {...getMoreFloatingProps()}
                    className="z-[80] min-w-[220px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest py-1 shadow-xl"
                  >
                    {!isReturned && canEditContract(user, invoice) ? (
                      <>
                        <Link
                          to={contractEditPath(invoice.id)}
                          onClick={() => setMoreMenuOpen(false)}
                          className="flex items-center gap-2 px-3 py-2 text-[13px] text-on-surface hover:bg-surface-container-low"
                        >
                          <Icon name="edit" size={16} className="text-on-surface-variant" />
                          {isClosedContract(invoice) ? 'تصحيح البيانات' : 'تعديل العقد'}
                        </Link>
                        {!isClosedContract(invoice) && (
                          <button
                            type="button"
                            onClick={() => {
                              setMoreMenuOpen(false)
                              setCorrectCustomerOpen(true)
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-on-surface hover:bg-surface-container-low"
                          >
                            <Icon name="person_edit" size={16} className="text-on-surface-variant" />
                            تصحيح العميل ونقل السندات
                          </button>
                        )}
                      </>
                    ) : null}
                    {!isLockedClosed && canConvertCashToInstallment(user, invoice) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false)
                          setConvertOpen(true)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-on-surface hover:bg-surface-container-low"
                      >
                        <Icon name="payments" size={16} className="text-on-surface-variant" />
                        {convertToInstallmentLabel(invoice)}
                      </button>
                    ) : null}
                    {canReject ? (
                      <Link
                        to={`/invoices/review/${invoice.id}`}
                        onClick={() => setMoreMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-[13px] text-error hover:bg-error/5"
                      >
                        <Icon name="cancel" size={16} />
                        رفض العقد
                      </Link>
                    ) : null}
                    {canSupport ? (
                      <button type="button" onClick={() => { setMoreMenuOpen(false); openWizard('support') }} className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-on-surface hover:bg-surface-container-low">
                        <Icon name="support_agent" size={16} /> دعم فني
                      </button>
                    ) : null}
                    {canExchange ? (
                      <button type="button" onClick={() => { setMoreMenuOpen(false); openWizard('exchange') }} className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-on-surface hover:bg-surface-container-low">
                        <Icon name="swap_horiz" size={16} /> استبدال
                      </button>
                    ) : null}
                    {canReturn ? (
                      <button type="button" onClick={() => { setMoreMenuOpen(false); openWizard('return') }} className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-on-surface hover:bg-surface-container-low">
                        <Icon name="assignment_return" size={16} /> استرجاع
                      </button>
                    ) : null}
                    {canCancel ? (
                      <button type="button" onClick={() => { setMoreMenuOpen(false); openWizard('cancel') }} className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] text-error hover:bg-error/5">
                        <Icon name="cancel" size={16} /> إلغاء التعاقد
                      </button>
                    ) : null}
                    {hasActiveOpenCase && canRevertCase && activeOpenCase ? (
                      <button
                        type="button"
                        disabled={revertMutation.isPending}
                        onClick={() => {
                          setMoreMenuOpen(false)
                          setRevertError(null)
                          setRevertSuccess(null)
                          setRevertTarget(activeOpenCase)
                        }}
                        className="flex w-full items-center gap-2 border-t border-outline-variant/50 px-3 py-2 text-start text-[13px] font-medium text-error hover:bg-error/5"
                      >
                        <Icon name="undo" size={16} />
                        إرجاع الحالة
                      </button>
                    ) : null}
                    {invoice.review_status === 'approved' && !isReturned && canDelete ? (
                      <button
                        type="button"
                        title="الرفض غير متاح بعد الاعتماد؛ عكس العقد المعتمد يتم بالحذف مع تسجيل السبب في التدقيق."
                        onClick={() => {
                          setMoreMenuOpen(false)
                          setDeleteOpen(true)
                        }}
                        className="flex w-full items-center gap-2 border-t border-outline-variant/50 px-3 py-2 text-start text-[13px] font-medium text-error hover:bg-error/5"
                      >
                        <Icon name="delete" size={16} />
                        حذف العقد وإلغاء معاملاته
                      </button>
                    ) : null}
                  </div>
                </FloatingPortal>
              ) : null}
            </>
          ) : null}
        </div>
      }
    >
      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        {invoice && (
          <>
            {revertSuccess && (
              <ToastBanner
                message={revertSuccess}
                onDismiss={() => setRevertSuccess(null)}
              />
            )}

            {/* At most ONE contextual status banner (no red banner for closed/completed/returned!) */}
            {isReturned ? (
              <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-xl border border-outline-variant bg-surface-container-low px-md py-sm text-[13px] text-on-surface">
                <div className="flex flex-wrap items-center gap-2">
                  <Icon name="info" size={18} className="shrink-0 text-on-surface-variant" />
                  <span>
                    <strong>عقد مسترجع (للقراءة فقط)</strong> — الاشتراك موقوف بسبب الاسترجاع وجميع إجراءات التعديل والتحصيل مقفولة.
                  </span>
                </div>
                {invoice.return_settlement?.executed_at ? (
                  <span className="text-on-surface-variant">
                    تاريخ الاسترجاع: <strong className="text-on-surface">{fmtContractDateTime(invoice.return_settlement.executed_at)}</strong>
                  </span>
                ) : null}
              </div>
            ) : hasActiveOpenCase && activeOpenCase ? (
              <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-xl border border-amber-300 bg-amber-50 px-md py-sm text-[13px]">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CaseTypeBadge caseType={activeOpenCase.case_type} />
                    <CaseStageChip stage={activeOpenCase.execution_stage} createdAt={activeOpenCase.created_at} status={activeOpenCase.status} />
                    <CaseStatusBadge status={activeOpenCase.status} />
                    <span className="text-amber-950">{formatRelativeAgeAr(activeOpenCase.created_at)}</span>
                    {activeOpenCase.opened_by?.name ? (
                      <span className="text-on-surface-variant">بواسطة {activeOpenCase.opened_by.name}</span>
                    ) : null}
                  </div>
                  {activeOpenCase.reason ? (
                    <p className="text-on-surface">{localizeAuditNoteLine(activeOpenCase.reason)}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('problems')}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                  >
                    متابعة المشكلة
                  </button>
                  {canRevertCase ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRevertError(null)
                        setRevertTarget(activeOpenCase)
                      }}
                      className="rounded-lg border border-error/40 bg-surface-container-lowest px-3 py-1.5 text-xs font-semibold text-error hover:bg-error/5"
                    >
                      إرجاع الحالة
                    </button>
                  ) : null}
                </div>
              </div>
            ) : invoice.rejection_reason || invoice.contract_status === 'cancelled' || invoice.review_status === 'rejected' ? (
              <div className="mb-md space-y-1 rounded-xl border border-error/30 bg-error/5 px-md py-sm text-[13px] text-on-surface">
                {invoice.rejection_reason ? (
                  <p>
                    <span className="font-semibold text-error">سبب الرفض: </span>
                    {invoice.rejection_reason}
                  </p>
                ) : null}
                {reversedPaidTotal(invoice) > 0 ? (
                  <p className="font-medium text-error">
                    تم إلغاء وعكس مبلغ <strong>{fmtContractMoney(reversedPaidTotal(invoice))}</strong>
                    {' '}({collectionPaymentMethodLabel(resolveCollectionPaymentMethod(invoice), 'كاش')}) وإلغاء جميع المعاملات المرتبطة.
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Single compact financial summary strip (no duplication across cards) */}
            {ledger && !isReturned ? (
              <div className={`mb-md grid grid-cols-2 gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-sm ${ledger.installmentDiscountTotal > 0.009 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'}`}>
                <div>
                  <p className="text-xs text-on-surface-variant">صافي التعاقد</p>
                  <p className="mt-0.5 text-base font-extrabold tabular-nums text-on-surface">
                    {Number(invoice.total ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  </p>
                </div>
                <div>
                  <p className="text-xs text-on-surface-variant">المدفوع نقدًا</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-800">
                    {Number(invoice.paid_amount ?? 0).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  </p>
                </div>
                {ledger.installmentDiscountTotal > 0.009 ? (
                  <div>
                    <p className="text-xs text-on-surface-variant">إجمالي الخصومات</p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-amber-800">
                      {ledger.installmentDiscountTotal.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                    </p>
                  </div>
                ) : null}
                <div>
                  <p className="text-xs text-on-surface-variant">المتبقي النشط</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-on-surface">
                    {(invoice.payment_term === 'installment' ? activeOutstanding : Number(invoice.balance_due ?? 0)).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  </p>
                </div>
                <div>
                  <p className="text-xs text-on-surface-variant">المتأخر</p>
                  <p className={`mt-0.5 text-base font-bold tabular-nums ${hasOverdue ? 'text-red-700' : 'text-on-surface-variant'}`}>
                    {ledger.confirmedOverdue.toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  </p>
                </div>
              </div>
            ) : null}

            {/* Sticky mini-header + tabs with live counters */}
            <div className="sticky top-0 z-20 mb-md border-b border-outline-variant bg-surface-container-lowest/95 backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-1.5 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span dir="ltr" className="font-bold tabular-nums text-on-surface">{invoice.invoice_number}</span>
                  <span className="text-on-surface-variant">·</span>
                  <span className="font-medium text-on-surface">{invoice.customer?.name ?? '—'}</span>
                </div>
                <span className="text-xs font-medium text-on-surface-variant">
                  المتبقي: <strong className="tabular-nums text-on-surface">
                    {(isReturned ? 0 : invoice.payment_term === 'installment' ? activeOutstanding : Number(invoice.balance_due ?? 0)).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م
                  </strong>
                </span>
              </div>
              <div className="overflow-x-auto">
                <div className="flex min-w-max gap-xs" role="tablist" aria-label="أقسام تفاصيل العقد">
                  {visibleTabs.map((tab) => {
                    const showOpenProblemsCount = tab.id === 'problems' && openCasesCount > 0
                    const showOverdueCount = tab.id === 'installments' && hasOverdue
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-md py-sm text-sm font-medium transition-colors ${
                          activeTab === tab.id
                            ? 'border-primary text-primary'
                            : 'border-transparent text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {showOpenProblemsCount ? (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-900 tabular-nums">
                            {openCasesCount}
                          </span>
                        ) : null}
                        {showOverdueCount ? (
                          <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-800">
                            متأخر
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            {activeTab === 'details' && (
              <div className="space-y-md">
                {invoice.return_settlement ? (
                  <ContractReturnSettlementSection settlement={invoice.return_settlement} />
                ) : null}
                <div className={`grid grid-cols-1 items-start gap-md ${canViewDecision ? 'lg:grid-cols-[minmax(0,1fr)_minmax(280px,320px)]' : ''}`}>
                  <ContractReviewDetails invoice={invoice} />
                  <ContractReviewDecisionPanel invoice={invoice} />
                </div>
              </div>
            )}
            {activeTab === 'warranty' && <ContractWarrantySection invoice={invoice} />}
            {activeTab === 'problems' && (
              <ContractDeviceProblemsTab
                salesInvoiceId={invoice.id}
                cases={problemsQuery.data?.cases ?? []}
                problemReason={problemsQuery.data?.problem_reason ?? invoice.problem_reason}
                isLoading={problemsQuery.isLoading}
                isError={problemsQuery.isError}
                error={problemsQuery.error}
                canRevert={canRevertCase}
                reverting={revertMutation.isPending}
                onRevert={(caseId) => {
                  const target = (problemsQuery.data?.cases ?? []).find((item) => item.id === caseId)
                  if (!target) return
                  setRevertError(null)
                  setRevertSuccess(null)
                  setRevertTarget(target)
                }}
              />
            )}
            {revertMutation.isError && !revertTarget && (
              <p role="alert" className="mt-sm text-sm text-error">{getErrorMessage(revertMutation.error)}</p>
            )}
            {activeTab === 'installments' && <ContractInstallmentsTab invoice={invoice} />}
            {activeTab === 'payments' && (
              <ContractPaymentsTab invoice={invoice} active={activeTab === 'payments'} />
            )}
            {activeTab === 'follow_up' && canViewFollowUpHistory && (
              <ContractFollowUpTab invoice={invoice} active={activeTab === 'follow_up'} />
            )}
          </>
        )}
      </AsyncState>

      {invoice && wizardOpen && (
        <ContractProblemWizard
          invoice={invoice}
          open
          initialCaseType={wizardCaseType}
          onClose={closeWizard}
          onComplete={handleWizardComplete}
        />
      )}
      <RevertContractCaseModal
        target={revertTarget}
        pending={revertMutation.isPending}
        apiError={revertError}
        onClose={() => {
          setRevertTarget(null)
          setRevertError(null)
        }}
        onSubmit={(caseId, note) => revertMutation.mutate({ caseId, note })}
      />
      <Modal open={deleteOpen} onClose={() => { if (!deleteMutation.isPending) { setDeleteOpen(false); setDeleteReason('') } }} title="حذف العقد وإلغاء معاملاته" size="sm">
        <p className="mb-md text-sm">سيتم حذف هذا العقد وإلغاء مدفوعاته وأقساطه وقيوده. السبب إلزامي ويُسجَّل في التدقيق.</p>
        <label className="mb-md block text-sm">
          سبب الحذف
          <textarea className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-xs" rows={3} value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} />
        </label>
        {deleteMutation.isError && <ContractDeletionError error={deleteMutation.error} onOpenContract={() => setDeleteOpen(false)} />}
        <div className="flex justify-end gap-sm">
          <button type="button" disabled={deleteMutation.isPending} onClick={() => { setDeleteOpen(false); setDeleteReason('') }}>إلغاء</button>
          <button
            type="button"
            className="rounded-lg bg-error px-md py-sm text-sm font-bold text-on-error"
            disabled={deleteMutation.isPending || deleteReason.trim().length < 3}
            onClick={() => deleteMutation.mutate(deleteReason.trim())}
          >
            {deleteMutation.isPending ? 'جارٍ الحذف...' : 'حذف وإلغاء المعاملات'}
          </button>
        </div>
      </Modal>
      {invoice && (
        <ConvertCashToInstallmentModal
          invoice={invoice}
          open={convertOpen}
          onClose={() => setConvertOpen(false)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', id] })
            setActiveTab('installments')
          }}
        />
      )}
      {invoice && (
        <CorrectContractCustomerModal
          invoice={invoice}
          open={correctCustomerOpen}
          onClose={() => setCorrectCustomerOpen(false)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
            queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
            queryClient.invalidateQueries({ queryKey: ['customers'] })
            queryClient.invalidateQueries({ queryKey: ['custody-vouchers'] })
          }}
        />
      )}
    </SalesPageShell>
    </div>
  )
}
