import { contractReviewPermissions } from '../lib/contractReviewPermissions'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { InvoiceDeviceProblemsResponse, SalesInvoice } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { Modal } from '../components/Modal'
import { ContractDeletionError } from '../components/contracts/ContractDeletionError'
import { ContractDeviceProblemsTab } from '../components/contracts/ContractDeviceProblemsTab'
import { ContractFollowUpTab } from '../components/contracts/ContractFollowUpTab'
import { ContractInstallmentsTab } from '../components/contracts/ContractInstallmentsTab'
import { ContractPaymentsTab } from '../components/contracts/ContractPaymentsTab'
import { ContractPrintActions } from '../components/contracts/ContractPrintActions'
import { ContractReviewDetails } from '../components/contracts/ContractReviewDetails'
import { ContractReturnSettlementSection } from '../components/contracts/ContractReturnSettlementSection'
import { ContractProblemWizard } from '../components/contracts/ContractProblemWizard'
import { ConvertCashToInstallmentModal } from '../components/contracts/ConvertCashToInstallmentModal'
import { Icon } from '../components/Icon'
import { SalesPageShell } from '../components/SalesPageShell'
import { InstallationReservationNotice } from '../components/contracts/InstallationReservationNotice'
import { StatusBadge } from '../components/StatusBadge'
import { useAuthStore } from '../stores/authStore'
import { userCanPerform } from '../lib/access'
import { contractSourceLabel, fmtInvoiceContractDateTime } from '../lib/contractFields'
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
import { canPrintWarrantyCard } from '../lib/warrantyCard'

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
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteReason, setDeleteReason] = useState('')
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
    enabled: Boolean(id) && (activeTab === 'problems' || invoice?.contract_status === 'in_problem'),
  })

  const canRevertCase = userCanPerform(user, 'contract_cases.manage')
  const revertMutation = useMutation({
    mutationFn: async ({ caseId, note }: { caseId: number; note: string }) => {
      await api.post(`/contract-cases/${caseId}/revert`, { note })
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'contract-detail', id] }),
        queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'device-problems', id] }),
        queryClient.invalidateQueries({ queryKey: ['contract-cases'] }),
        queryClient.invalidateQueries({ queryKey: ['installments'] }),
      ])
    },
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
  const canOperate = canOperateContract(user, invoice)
  const canReject = !isLockedClosed && canRejectContract(user, invoice)
  const canExchange = !isLockedClosed && canExchangeContract(user, invoice)
  const canReturn = !isLockedClosed && canReturnContract(user, invoice)
  const canSupport = !isLockedClosed && canSupportContract(user, invoice)
  const canCancel = !isLockedClosed && canCancelContract(user, invoice)
  const canConvertToProblems = !isLockedClosed && canConvertContractToProblems(user, invoice)

  const openWizard = (caseType?: ContractProblemCaseType) => {
    setWizardCaseType(caseType ?? null)
    setWizardOpen(true)
  }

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
  }

  return (
    <SalesPageShell
      title={invoice?.customer?.name ? `تفاصيل عقد ${invoice.customer.name}` : 'تفاصيل العقد'}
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
            <StatusBadge
              status={reviewStatusForBadge(invoice.review_status)}
              label={reviewStatusLabel(invoice.review_status)}
            />
            <StatusBadge
              status={invoice.contract_status ?? 'active'}
              label={contractStatusLabel(invoice.contract_status)}
            />
            {invoice.payment_status ? <StatusBadge status={invoice.payment_status} /> : null}
            <InstallationReservationNotice invoice={invoice} />
          </div>
        ) : undefined
      }
      actions={
        <div className="flex max-w-full flex-wrap items-center gap-sm">
          {invoice && !isReturned && canEditContract(user, invoice) ? (
            <Link
              to={contractEditPath(invoice.id)}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary"
            >
              <Icon name="edit" size={18} />
              {isClosedContract(invoice) ? 'تصحيح البيانات' : 'تعديل العقد'}
            </Link>
          ) : null}
          {invoice && !isLockedClosed && canConvertCashToInstallment(user, invoice) ? (
            <button
              type="button"
              onClick={() => setConvertOpen(true)}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg border border-primary px-md py-sm text-sm font-medium text-primary hover:bg-primary/5"
            >
              <Icon name="payments" size={18} />
              تحويل من كاش لقسط
            </button>
          ) : null}
          {canReject && invoice && (
            <Link
              to={`/invoices/review/${invoice.id}`}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg border border-error px-md py-sm text-sm font-medium text-error hover:bg-error/5"
            >
              <Icon name="cancel" size={18} />
              رفض
            </Link>
          )}
          {canSupport && invoice && (
            <button
              type="button"
              onClick={() => openWizard('support')}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error hover:bg-error/90"
            >
              <Icon name="support_agent" size={18} />
              دعم فني
            </button>
          )}
          {canExchange && invoice && (
            <button
              type="button"
              onClick={() => openWizard('exchange')}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error hover:bg-error/90"
            >
              <Icon name="swap_horiz" size={18} />
              استبدال
            </button>
          )}
          {canReturn && invoice && (
            <button
              type="button"
              onClick={() => openWizard('return')}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error hover:bg-error/90"
            >
              <Icon name="assignment_return" size={18} />
              استرجاع
            </button>
          )}
          {canCancel && invoice && (
            <button
              type="button"
              onClick={() => openWizard('cancel')}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg border border-error px-md py-sm text-sm font-medium text-error hover:bg-error/5"
            >
              <Icon name="cancel" size={18} />
              إلغاء التعاقد
            </button>
          )}
          {invoice?.contract_status === 'in_problem' && canRevertCase && (problemsQuery.data?.cases ?? []).some((item) => item.execution_stage !== 'preliminary' && ['open', 'in_progress', 'completed'].includes(item.status)) && (
            <button
              type="button"
              disabled={revertMutation.isPending}
              onClick={() => {
                const target = (problemsQuery.data?.cases ?? []).find((item) => item.execution_stage !== 'preliminary' && ['open', 'in_progress', 'completed'].includes(item.status))
                if (!target) return
                const note = window.prompt('اكتب سبب/ملاحظة إرجاع الحالة (هيترجع العقد نشط والجهاز للعميل، والحالة هتتلغى):')
                if (!note || note.trim().length < 2) return
                revertMutation.mutate({ caseId: target.id, note: note.trim() })
              }}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg border border-primary px-md py-sm text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
            >
              <Icon name="undo" size={18} />
              إرجاع الحالة
            </button>
          )}
          {invoice && canConvertToProblems && (
            <button
              type="button"
              onClick={() => openWizard()}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error hover:bg-error/90"
            >
              <Icon name="report_problem" size={18} />
              تحويل للمشاكل
            </button>
          )}
          {invoice && canOperate && (
            <div className="shrink-0">
              <ContractPrintActions invoice={invoice} />
            </div>
          )}
          {invoice?.review_status === 'approved' && !isReturned && canDelete && (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg border border-error px-md py-sm text-sm font-medium text-error hover:bg-error/5"
            >
              <Icon name="delete" size={18} />
              حذف العقد وإلغاء معاملاته
            </button>
          )}
          <Link
            to={invoice?.customer_id ? `/customers/${invoice.customer_id}` : '/customers'}
            className="inline-flex shrink-0 items-center gap-xs whitespace-nowrap rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container-low"
          >
            <Icon name="arrow_forward" size={18} />
            العودة للعميل
          </Link>
        </div>
      }
    >
      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        {invoice && (
          <>
            {isReturned && (
              <div className="mb-md rounded-lg border border-error/40 bg-error/10 px-md py-sm text-sm font-medium text-error">
                تم استرجاع هذا العقد — جميع إجراءات التعديل وتصحيح البيانات والاعتماد والرفض والتحويل للمشاكل وتحصيل الأقساط وإتمام التركيب مقفولة. الاشتراك موقوف/منتهٍ بسبب الاسترجاع، والسجل والمدفوعات التاريخية للقراءة فقط.
              </div>
            )}
            {invoice.problem_reason && (
              <div className="mb-md rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm">
                <span className="font-medium text-error">سبب المشكلة: </span>
                {invoice.problem_reason}
              </div>
            )}
            {invoice.rejection_reason && (
              <div className="mb-md rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm">
                <span className="font-medium text-error">سبب الرفض: </span>
                {invoice.rejection_reason}
              </div>
            )}
            {invoice.review_status === 'approved' && (
              <div className="mb-md rounded-lg border border-outline-variant bg-surface-container-low px-md py-sm text-sm text-on-surface-variant">
                الرفض غير متاح بعد الاعتماد. عكس العقد المعتمد يتم بحذف العقد بصلاحية الحذف، مع تسجيل السبب في التدقيق، ويعكس المخزون والمبيعات والمستحقات.
              </div>
            )}
            <div className="mb-md overflow-x-auto border-b border-outline-variant">
              <div className="flex min-w-max gap-xs" role="tablist" aria-label="أقسام تفاصيل العقد">
                {visibleTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`shrink-0 whitespace-nowrap border-b-2 px-md py-sm text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'border-primary text-primary'
                        : 'border-transparent text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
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
                cases={problemsQuery.data?.cases ?? []}
                problemReason={problemsQuery.data?.problem_reason ?? invoice.problem_reason}
                isLoading={problemsQuery.isLoading}
                isError={problemsQuery.isError}
                error={problemsQuery.error}
                canRevert={canRevertCase}
                reverting={revertMutation.isPending}
                onRevert={(caseId) => {
                  const note = window.prompt('اكتب سبب/ملاحظة إرجاع الحالة:')
                  if (!note || note.trim().length < 2) return
                  revertMutation.mutate({ caseId, note: note.trim() })
                }}
              />
            )}
            {revertMutation.isError && (
              <p className="mt-sm text-sm text-error">{getErrorMessage(revertMutation.error)}</p>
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
    </SalesPageShell>
  )
}
