import { contractReviewPermissions } from '../lib/contractReviewPermissions'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../api/client'
import type { SalesInvoice } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { ContractPrintActions } from '../components/contracts/ContractPrintActions'
import { ContractProblemWizard } from '../components/contracts/ContractProblemWizard'
import { CorrectContractCustomerModal } from '../components/contracts/CorrectContractCustomerModal'
import { ConvertCashToInstallmentModal } from '../components/contracts/ConvertCashToInstallmentModal'
import { ContractInstallmentsTab } from '../components/contracts/ContractInstallmentsTab'
import { ContractReviewDecisionPanel } from '../components/contracts/ContractReviewDecisionPanel'
import { ContractReviewDetails } from '../components/contracts/ContractReviewDetails'
import { Icon } from '../components/Icon'
import { SalesPageShell } from '../components/SalesPageShell'
import { InstallationReservationNotice } from '../components/contracts/InstallationReservationNotice'
import { StatusBadge } from '../components/StatusBadge'
import { useAuthStore } from '../stores/authStore'
import {
  collectionPaymentMethodLabel,
  contractSourceLabel,
  convertToInstallmentLabel,
  fmtContractMoney,
  fmtInvoiceContractDateTime,
  resolveCollectionPaymentMethod,
  reversedPaidTotal,
} from '../lib/contractFields'
import { contractKindLabel, reviewApproveLabel } from '../lib/contractKinds'
import { canCancelContract, canExchangeContract } from '../lib/contractCases'
import { canConvertCashToInstallment, canEditContract, contractEditPath } from '../lib/contractEdit'
import { reviewStatusForBadge, reviewStatusLabel } from '../lib/sales'

export function InvoiceReviewDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [rejectReason, setRejectReason] = useState('')
  const [customerDataReviewedOverride, setCustomerDataReviewedOverride] = useState<boolean | null>(null)
  const [customerAppPasswordUpdatedOverride, setCustomerAppPasswordUpdatedOverride] = useState<boolean | null>(null)
  const [exchangeOpen, setExchangeOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [convertOpen, setConvertOpen] = useState(false)
  const [correctCustomerOpen, setCorrectCustomerOpen] = useState(false)
  const user = useAuthStore((s) => s.user)
  const { canApprove, canReject, canView: canViewDecision } = contractReviewPermissions(user)

  const query = useQuery({
    queryKey: ['sales-invoice', 'review', id],
    queryFn: async () => {
      const { data } = await api.get<SalesInvoice>(`/sales-invoices/${id}`, {
        params: {
          include:
            'customer.guarantors,branch,distributor,salesUser,lines,lines.productUnit,lines.service,lines.technician,lines.installmentPlan,sourceInvoice.customer,sourceInvoice.lines.installmentPlan.items,sourceInvoice.installmentPlans.items,ownershipTransferRecord.fromCustomer,ownershipTransferRecord.toCustomer',
        },
      })
      return data
    },
    enabled: Boolean(id),
  })

  const approveMutation = useMutation({
    mutationFn: async ({
      invoiceId,
      customerDataReviewed,
      customerAppPasswordUpdated,
    }: {
      invoiceId: number
      customerDataReviewed: boolean
      customerAppPasswordUpdated: boolean
    }) => {
      const { data } = await api.post<SalesInvoice>(`/sales-invoices/${invoiceId}/approve`, {
        customer_data_reviewed: customerDataReviewed,
        customer_app_password_updated: customerAppPasswordUpdated,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['installments'] })
      queryClient.invalidateQueries({ queryKey: ['gps-stock'] })
      navigate('/invoices/review')
    },
  })

  const rejectMutation = useMutation({
    mutationFn: async ({
      invoiceId,
      reason,
      customerDataReviewed,
      customerAppPasswordUpdated,
    }: {
      invoiceId: number
      reason: string
      customerDataReviewed: boolean
      customerAppPasswordUpdated: boolean
    }) => {
      const { data } = await api.post<SalesInvoice>(`/sales-invoices/${invoiceId}/reject`, {
        reason,
        customer_data_reviewed: customerDataReviewed,
        customer_app_password_updated: customerAppPasswordUpdated,
      })
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['gps-stock'] })
      navigate('/invoices/review')
    },
  })

  const mutationError = approveMutation.isError || rejectMutation.isError
    ? getErrorMessage(approveMutation.error ?? rejectMutation.error)
    : undefined

  const invoice = query.data
  const invoiceId = Number(id)
  const isLockedClosed = invoice?.contract_status === 'returned' || invoice?.contract_status === 'cancelled'
  const canReview = !isLockedClosed && invoice?.review_status === 'pending' && (canApprove || canReject)
  const customerDataReviewed = customerDataReviewedOverride ?? Boolean(invoice?.customer_data_reviewed)
  const customerAppPasswordUpdated =
    customerAppPasswordUpdatedOverride ?? Boolean(invoice?.customer_app_password_updated)
  const checklistComplete = customerDataReviewed && customerAppPasswordUpdated

  return (
    <SalesPageShell
      title={
        invoice?.customer?.name
          ? `مراجعة عقد ${invoice.customer.name}`
          : 'مراجعة العقد'
      }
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
            {invoice.review_status === 'rejected' || invoice.contract_status === 'cancelled' ? (
              reversedPaidTotal(invoice) > 0 ? (
                <StatusBadge
                  status="cancelled"
                  label={`تم عكس/استرداد ${fmtContractMoney(reversedPaidTotal(invoice))}`}
                />
              ) : null
            ) : invoice.payment_status ? (
              <StatusBadge status={invoice.payment_status} />
            ) : null}
            <InstallationReservationNotice invoice={invoice} />
          </div>
        ) : undefined
      }
      actions={
        <div className="flex flex-wrap items-center gap-sm">
          {invoice && !isLockedClosed && canEditContract(user, invoice) ? (
            <>
              <Link
                to={contractEditPath(invoice.id)}
                className="inline-flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary"
              >
                <Icon name="edit" size={18} />
                تعديل العقد
              </Link>
              <button
                type="button"
                onClick={() => setCorrectCustomerOpen(true)}
                className="inline-flex items-center gap-xs rounded-lg border border-primary px-md py-sm text-sm font-medium text-primary hover:bg-primary/5"
              >
                <Icon name="person_edit" size={18} />
                تصحيح العميل ونقل السندات
              </button>
            </>
          ) : null}
          {invoice && !isLockedClosed && canConvertCashToInstallment(user, invoice) ? (
            <button
              type="button"
              onClick={() => setConvertOpen(true)}
              className="inline-flex items-center gap-xs rounded-lg border border-primary px-md py-sm text-sm font-medium text-primary hover:bg-primary/5"
            >
              <Icon name="payments" size={18} />
              {convertToInstallmentLabel(invoice)}
            </button>
          ) : null}
          {invoice && !isLockedClosed && canCancelContract(user, invoice) ? (
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="inline-flex items-center gap-xs rounded-lg border border-error px-md py-sm text-sm font-medium text-error hover:bg-error/5"
            >
              <Icon name="cancel" size={18} />
              إلغاء واسترداد
            </button>
          ) : null}
          {invoice && !isLockedClosed && canExchangeContract(user, invoice) ? (
            <button
              type="button"
              onClick={() => setExchangeOpen(true)}
              className="inline-flex items-center gap-xs rounded-lg bg-error px-md py-sm text-sm font-medium text-on-error hover:bg-error/90"
            >
              <Icon name="swap_horiz" size={18} />
              استبدال
            </button>
          ) : null}
          <Link
            to="/invoices/review"
            className="inline-flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container-low"
          >
            <Icon name="arrow_forward" size={18} />
            رجوع للقائمة
          </Link>
        </div>
      }
    >
      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        {invoice && (
          <div className={`grid grid-cols-1 items-start gap-md ${canViewDecision ? 'lg:grid-cols-[minmax(0,1fr)_minmax(280px,320px)]' : ''}`}>
            <div className="flex flex-col gap-md">
              {isLockedClosed ? (
                <div className="rounded-lg border border-error/40 bg-error/10 px-md py-sm text-sm font-medium text-error">
                  {invoice.contract_status === 'returned'
                    ? 'تم استرجاع هذا العقد — الاعتماد والرفض والتعديل وإتمام التركيب مقفولة، والعقد للقراءة فقط.'
                    : 'تم إلغاء هذا العقد — الاعتماد والرفض والتعديل مقفولة، والعقد للقراءة فقط.'}
                </div>
              ) : null}
              {invoice.rejection_reason || (isLockedClosed && reversedPaidTotal(invoice) > 0) ? (
                <div className="space-y-1 rounded-lg border border-error/30 bg-error/5 px-md py-sm text-sm">
                  {invoice.rejection_reason ? (
                    <p>
                      <span className="font-medium text-error">سبب الرفض: </span>
                      {invoice.rejection_reason}
                    </p>
                  ) : null}
                  {reversedPaidTotal(invoice) > 0 ? (
                    <p className="font-medium text-error">
                      تم عكس/إلغاء مبلغ <strong>{fmtContractMoney(reversedPaidTotal(invoice))}</strong>
                      {' '}({collectionPaymentMethodLabel(resolveCollectionPaymentMethod(invoice), 'كاش')}) وإثبات إلغاء المعاملات في سجل المدفوعات.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <ContractReviewDetails invoice={invoice} />
              {invoice.payment_term === 'installment' ? (
                <ContractInstallmentsTab invoice={invoice} />
              ) : null}
            </div>

            <ContractReviewDecisionPanel invoice={invoice} hideChecklistSummary={canReview}>
              <ContractPrintActions invoice={invoice} autoPrint />
              {canReview ? (
                <>
                  <div className="space-y-xs rounded-lg border border-outline-variant/60 bg-surface-container-low/40 p-sm">
                    <p className="text-[11px] font-medium text-on-surface-variant">
                      إقرارات مراجعة اختيارية تُسجَّل في سجل التدقيق ولا توقف الاعتماد عند عدم انطباقها (مثل العقود التي لا تتطلب تحديث كلمة مرور التطبيق).
                    </p>
                    <label className="flex cursor-pointer items-center gap-xs text-xs font-medium text-on-surface">
                      <input
                        type="checkbox"
                        checked={customerDataReviewed}
                        onChange={(e) => setCustomerDataReviewedOverride(e.target.checked)}
                        className="size-4 shrink-0 accent-primary"
                      />
                      <span>هل تم مراجعة بيانات العميل (اختياري للتوثيق)</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-xs text-xs font-medium text-on-surface">
                      <input
                        type="checkbox"
                        checked={customerAppPasswordUpdated}
                        onChange={(e) => setCustomerAppPasswordUpdatedOverride(e.target.checked)}
                        className="size-4 shrink-0 accent-primary"
                      />
                      <span>هل تم تحديث الباسورد للعميل على التطبيق (اختياري، للمسؤول عن حساب التطبيق فقط)</span>
                    </label>
                  </div>

                  {canReject ? (
                    <label className="block text-xs text-on-surface-variant">
                      سبب الرفض
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="مثال: بيانات غير مكتملة"
                        required
                        className="mt-xs w-full rounded-lg border border-outline-variant px-sm py-2 text-sm"
                      />
                    </label>
                  ) : null}

                  {mutationError ? (
                    <p className="text-sm text-error">{mutationError}</p>
                  ) : null}

                  {canApprove ? (
                    <>
                      {!checklistComplete ? (
                        <p className="text-xs text-on-surface-variant">
                          سيُحفظ الاعتماد بحالة الإقرارات المختارة أعلاه في سجل التدقيق.
                        </p>
                      ) : null}
                      {invoice.is_ready_for_review === false ? (
                        <p className="text-xs text-on-surface-variant">
                          سياسة النظام: يتم تنفيذ التركيب أولاً ثم اعتماد المراجعة. الجهاز محجوز حتى إتمام مهمة الدعم.
                        </p>
                      ) : null}
                      <button
                        type="button"
                        onClick={() =>
                          approveMutation.mutate({
                            invoiceId,
                            customerDataReviewed,
                            customerAppPasswordUpdated,
                          })
                        }
                        disabled={
                          approveMutation.isPending ||
                          rejectMutation.isPending ||
                          invoice.is_ready_for_review === false
                        }
                        className="flex w-full items-center justify-center gap-xs rounded-lg bg-secondary px-md py-3 text-sm font-bold text-on-secondary disabled:opacity-60"
                      >
                        <Icon name="check_circle" size={20} />
                        {reviewApproveLabel(invoice.contract_kind)}
                      </button>
                    </>
                  ) : null}

                  {canReject ? (
                    <button
                      type="button"
                      onClick={() =>
                        rejectMutation.mutate({
                          invoiceId,
                          reason: rejectReason.trim(),
                          customerDataReviewed,
                          customerAppPasswordUpdated,
                        })
                      }
                      disabled={
                        approveMutation.isPending ||
                        rejectMutation.isPending ||
                        rejectReason.trim() === ''
                      }
                      className="flex w-full items-center justify-center gap-xs rounded-lg border border-error px-md py-3 text-sm font-bold text-error disabled:opacity-60"
                    >
                      <Icon name="cancel" size={20} />
                      رفض العقد
                    </button>
                  ) : null}
                </>
              ) : invoice.review_status === 'approved' ? (
                <p className="text-center text-sm text-on-surface-variant">
                  الرفض غير متاح بعد الاعتماد. عكس العقد المعتمد يتم بحذف العقد بصلاحية الحذف، مع تسجيل السبب في التدقيق، ويعكس المخزون والمبيعات والمستحقات.
                </p>
              ) : (
                <p className="text-center text-sm text-on-surface-variant">
                  هذه الفاتورة ليست بانتظار المراجعة.
                </p>
              )}
            </ContractReviewDecisionPanel>
          </div>
        )}
      </AsyncState>

      {invoice && exchangeOpen && (
        <ContractProblemWizard
          invoice={invoice}
          open
          initialCaseType="exchange"
          onClose={() => setExchangeOpen(false)}
          onComplete={() => {
            setExchangeOpen(false)
            queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'review', id] })
            queryClient.invalidateQueries({ queryKey: ['contract-cases'] })
          }}
        />
      )}
      {invoice && cancelOpen && (
        <ContractProblemWizard
          invoice={invoice}
          open
          initialCaseType="cancel"
          onClose={() => setCancelOpen(false)}
          onComplete={() => {
            setCancelOpen(false)
            queryClient.invalidateQueries({ queryKey: ['sales-invoice'] })
            queryClient.invalidateQueries({ queryKey: ['sales-invoices'] })
            queryClient.invalidateQueries({ queryKey: ['contract-cases'] })
          }}
        />
      )}
      {invoice && (
        <ConvertCashToInstallmentModal
          invoice={invoice}
          open={convertOpen}
          onClose={() => setConvertOpen(false)}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['sales-invoice', 'review', id] })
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
  )
}
