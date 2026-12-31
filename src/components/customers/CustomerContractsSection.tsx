import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import type { InstallmentItem, SalesInvoice } from '../../api/types'
import {
  canCancelContract,
  canConvertContractToProblems,
  canExchangeContract,
  canRejectContract,
  canReturnContract,
  canSupportContract,
  type ContractProblemCaseType,
} from '../../lib/contractCases'
import { canConvertCashToInstallment, canOperateContract } from '../../lib/contractEdit'
import { useAuthStore } from '../../stores/authStore'
import { ConvertCashToInstallmentModal } from '../contracts/ConvertCashToInstallmentModal'
import { ContractPrintActions } from '../contracts/ContractPrintActions'
import { ContractProblemWizard } from '../contracts/ContractProblemWizard'
import { contractKindLabel } from '../../lib/contractKinds'
import { convertToInstallmentLabel } from '../../lib/contractFields'
import {
  buildContractSummary,
  buildContractSummaryLine,
  filterContracts,
  formatContractMoney,
  getInstallmentItems,
  getInstallmentNumber,
  installmentRemainingAmount,
  installmentStatusLabel,
  invoiceStatusLabel,
  normalizeInstallmentStatus,
  paymentStatusLabel,
  reconcileContractLedger,
  type ContractStatusFilter,
} from '../../lib/customerContracts'
import { formatInvoiceDate } from '../../lib/sales'
import { CollapsibleSection } from '../CollapsibleSection'
import { DataTable } from '../DataTable'
import { FilterBar } from '../FilterBar'
import { Icon } from '../Icon'
import { StatusBadge } from '../StatusBadge'

const STATUS_FILTER_OPTIONS = [
  { value: 'confirmed', label: 'مؤكد' },
  { value: 'unconfirmed', label: 'غير مؤكد' },
  { value: 'all', label: 'الكل' },
]

interface CustomerContractsSectionProps {
  invoices: SalesInvoice[]
}

function showInvoiceStatusBadge(filter: ContractStatusFilter): boolean {
  return filter === 'all' || filter === 'unconfirmed'
}

export function CustomerContractsSection({ invoices }: CustomerContractsSectionProps) {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const [statusFilter, setStatusFilter] = useState<ContractStatusFilter>('all')
  const [problemInvoice, setProblemInvoice] = useState<SalesInvoice | null>(null)
  const [problemCaseType, setProblemCaseType] = useState<ContractProblemCaseType | null>(null)
  const [convertInvoice, setConvertInvoice] = useState<SalesInvoice | null>(null)

  const filteredInvoices = useMemo(() => {
    const seen = new Set<number>()
    const unique = invoices.filter((inv) => {
      if (seen.has(inv.id)) return false
      seen.add(inv.id)
      return true
    })
    return filterContracts(unique, statusFilter)
  }, [invoices, statusFilter])

  return (
    <section className="mb-md">
      <div className="mb-sm flex flex-wrap items-center justify-between gap-sm">
        <h2 className="text-lg font-semibold">التعاقدات</h2>
      </div>

      <FilterBar
        selects={[
          {
            id: 'contract-status',
            label: 'حالة التعاقد',
            value: statusFilter,
            options: STATUS_FILTER_OPTIONS,
            onChange: (value) => setStatusFilter(value as ContractStatusFilter),
          },
        ]}
      />

      {filteredInvoices.length === 0 ? (
        <p className="rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-lg text-center text-sm text-on-surface-variant">
          لا توجد تعاقدات
        </p>
      ) : (
        <div className="space-y-sm">
          {filteredInvoices.map((invoice) => {
            const summary = buildContractSummary(invoice)
            const ledger = reconcileContractLedger(invoice)
            const installmentItems = getInstallmentItems(invoice)
            const summaryLine = buildContractSummaryLine(invoice)
            const saleBranch = invoice.branch?.name_ar || invoice.branch?.name
            const actionBranch = invoice.action_branch?.name_ar || invoice.action_branch?.name
            const canOperate = canOperateContract(user, invoice)

            const isReturned = invoice.contract_status === 'returned'
            const isCancelled = invoice.contract_status === 'cancelled'
            const displayedRemaining =
              isReturned || isCancelled ? ledger.confirmedOutstanding : summary.remaining
            return (
              <CollapsibleSection
                key={invoice.id}
                title={invoice.invoice_number ? `${invoice.invoice_number} · ${summaryLine}` : summaryLine}
                summary={
                  [
                    isReturned
                      ? 'مسترجع'
                      : isCancelled
                        ? 'ملغى'
                        : showInvoiceStatusBadge(statusFilter) && invoice.status
                          ? invoiceStatusLabel(invoice.review_status === 'rejected' ? 'rejected' : invoice.status === 'confirmed' && invoice.review_status !== 'approved' ? 'pending_review' : String(invoice.status))
                          : null,
                    saleBranch ? `فرع البيع: ${saleBranch}` : null,
                    actionBranch && actionBranch !== saleBranch ? `فرع التنفيذ: ${actionBranch}` : null,
                    invoice.ownership_transferred_at ? 'مستلم بنقل ملكية' : null,
                    invoice.contract_kind === 'ownership_transfer'
                      ? contractKindLabel(invoice.contract_kind)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                defaultOpen={filteredInvoices.length === 1}
              >
                <div className="space-y-md">
                  <div className="flex flex-wrap items-center gap-sm">
                    {isReturned ? (
                      <>
                        <span className="text-sm text-on-surface-variant">حالة العقد</span>
                        <StatusBadge status="cancelled" label="مسترجع" />
                      </>
                    ) : isCancelled ? (
                      <>
                        <span className="text-sm text-on-surface-variant">حالة العقد</span>
                        <StatusBadge status="cancelled" label="ملغى" />
                      </>
                    ) : null}
                    {invoice.payment_status && (
                      <>
                        <span className="text-sm text-on-surface-variant">حالة السداد</span>
                        <StatusBadge
                          status={String(invoice.payment_status)}
                          label={paymentStatusLabel(invoice.payment_status)}
                        />
                      </>
                    )}
                    {!isReturned && !isCancelled && showInvoiceStatusBadge(statusFilter) && invoice.status && (
                      <>
                        <span className="text-sm text-on-surface-variant">حالة التعاقد</span>
                        <StatusBadge status={String(invoice.status)} />
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-sm rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-sm text-sm">
                    <dl className="flex flex-wrap items-center gap-x-md gap-y-1">
                      {(invoice.payment_term === 'installment' || installmentItems.length > 0) && (
                        <>
                          <div>
                            <dt className="inline text-on-surface-variant">المقدم: </dt>
                            <dd className="inline tabular-nums font-medium">{formatContractMoney(summary.downPayment)}</dd>
                          </div>
                          <div>
                            <dt className="inline text-on-surface-variant">الأقساط: </dt>
                            <dd className="inline tabular-nums font-medium">{summary.installmentCount}</dd>
                          </div>
                        </>
                      )}
                      <div>
                        <dt className="inline text-on-surface-variant">المدفوع: </dt>
                        <dd className="inline tabular-nums font-semibold text-emerald-700">{formatContractMoney(summary.paidAmount)}</dd>
                      </div>
                      <div>
                        <dt className="inline text-on-surface-variant">المتبقي: </dt>
                        <dd className="inline tabular-nums font-semibold text-primary">{formatContractMoney(displayedRemaining)}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap items-center gap-sm">
                    <Link
                      to={`/contracts/${invoice.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-primary bg-primary/5 px-md py-sm text-sm font-medium text-primary hover:bg-primary/10"
                    >
                      <Icon name="description" size={18} />
                      {isReturned ? 'تفاصيل العقد وتسوية الاسترجاع' : 'تفاصيل العقد'}
                    </Link>
                    {canOperate && canConvertCashToInstallment(user, invoice) && (
                      <button
                        type="button"
                        onClick={() => setConvertInvoice(invoice)}
                        className="inline-flex items-center gap-1 rounded-lg border border-primary px-md py-sm text-sm font-medium text-primary hover:bg-primary/5"
                      >
                        <Icon name="payments" size={18} />
                        {convertToInstallmentLabel(invoice)}
                      </button>
                    )}
                    {canOperate && (
                      <ContractPrintActions
                        invoice={invoice}
                        className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container-low"
                      />
                    )}
                    {(canRejectContract(user, invoice) ||
                      canSupportContract(user, invoice) ||
                      canExchangeContract(user, invoice) ||
                      canReturnContract(user, invoice) ||
                      canCancelContract(user, invoice) ||
                      canConvertContractToProblems(user, invoice)) && (
                      <details className="relative">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container-low">
                          <Icon name="more_horiz" size={18} />
                          إجراءات إضافية
                        </summary>
                        <div className="absolute start-0 z-20 mt-1 min-w-[180px] rounded-xl border border-outline-variant bg-surface-container-lowest p-1 shadow-lg">
                          {canRejectContract(user, invoice) && (
                            <Link
                              to={`/invoices/review/${invoice.id}`}
                              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-error hover:bg-error/5"
                            >
                              <Icon name="cancel" size={15} />
                              رفض
                            </Link>
                          )}
                          {canSupportContract(user, invoice) && (
                            <button
                              type="button"
                              onClick={() => {
                                setProblemInvoice(invoice)
                                setProblemCaseType('support')
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs font-medium text-on-surface hover:bg-surface-container-low"
                            >
                              <Icon name="support_agent" size={15} />
                              دعم فني
                            </button>
                          )}
                          {canExchangeContract(user, invoice) && (
                            <button
                              type="button"
                              onClick={() => {
                                setProblemInvoice(invoice)
                                setProblemCaseType('exchange')
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs font-medium text-on-surface hover:bg-surface-container-low"
                            >
                              <Icon name="swap_horiz" size={15} />
                              استبدال
                            </button>
                          )}
                          {canReturnContract(user, invoice) && (
                            <button
                              type="button"
                              onClick={() => {
                                setProblemInvoice(invoice)
                                setProblemCaseType('return')
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs font-medium text-error hover:bg-error/5"
                            >
                              <Icon name="assignment_return" size={15} />
                              استرجاع
                            </button>
                          )}
                          {canCancelContract(user, invoice) && (
                            <button
                              type="button"
                              onClick={() => {
                                setProblemInvoice(invoice)
                                setProblemCaseType('cancel')
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs font-medium text-error hover:bg-error/5"
                            >
                              <Icon name="cancel" size={15} />
                              إلغاء التعاقد
                            </button>
                          )}
                          {canConvertContractToProblems(user, invoice) && (
                            <button
                              type="button"
                              onClick={() => {
                                setProblemInvoice(invoice)
                                setProblemCaseType(null)
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-xs font-medium text-error hover:bg-error/5"
                            >
                              <Icon name="report_problem" size={15} />
                              تحويل للمشاكل
                            </button>
                          )}
                        </div>
                      </details>
                    )}
                  </div>

                  {installmentItems.length > 0 && (
                    <div>
                      <h3 className="mb-sm text-sm font-semibold text-on-surface">جدول الأقساط</h3>
                      <DataTable
                        data={installmentItems as unknown as Record<string, unknown>[]}
                        keyExtractor={(row) => `${invoice.id}-${row.id as number}`}
                        pageSize={10}
                        columns={[
                          {
                            key: 'invoice_number',
                            header: 'فاتورة',
                            render: () => invoice.invoice_number ?? `#${invoice.id}`,
                          },
                          {
                            key: 'installment_number',
                            header: 'قسط رقم',
                            render: (row) =>
                              getInstallmentNumber(row as unknown as InstallmentItem),
                          },
                          {
                            key: 'due_date',
                            header: 'الاستحقاق',
                            render: (row) => formatInvoiceDate(String(row.due_date)),
                          },
                          {
                            key: 'amount',
                            header: 'المطلوب سداده',
                            render: (row) => formatContractMoney(Number(row.amount)),
                          },
                          {
                            key: 'paid_amount',
                            header: 'مسدد',
                            render: (row) =>
                              formatContractMoney(Number((row as unknown as InstallmentItem).paid_amount ?? 0)),
                          },
                          {
                            key: 'remaining',
                            header: 'متبقي',
                            render: (row) =>
                              formatContractMoney(
                                installmentRemainingAmount(row as unknown as InstallmentItem),
                              ),
                          },
                          {
                            key: 'paid_at',
                            header: 'تاريخ السداد',
                            render: (row) => {
                              const paidAt = (row as unknown as InstallmentItem).paid_at
                              return paidAt ? formatInvoiceDate(paidAt) : '—'
                            },
                          },
                          {
                            key: 'status',
                            header: 'الحالة',
                            render: (row) => {
                              const item = row as unknown as InstallmentItem
                              const transferred =
                                item.is_ownership_transferred ||
                                Boolean(item.ownership_transferred_at)
                              const suspended =
                                item.status !== 'cancelled' &&
                                (item.is_suspended || Boolean(item.suspended_at))
                              return (
                                <StatusBadge
                                  status={
                                    item.status === 'cancelled'
                                      ? 'cancelled'
                                      : transferred || suspended
                                        ? 'blocked'
                                        : normalizeInstallmentStatus(
                                            String(row.status),
                                            item.due_date,
                                          )
                                  }
                                  label={installmentStatusLabel(
                                    String(row.status),
                                    item.due_date,
                                    item,
                                  )}
                                />
                              )
                            },
                          },
                        ]}
                      />
                    </div>
                  )}
                </div>
              </CollapsibleSection>
            )
          })}
        </div>
      )}

      {problemInvoice && (
        <ContractProblemWizard
          invoice={problemInvoice}
          open
          initialCaseType={problemCaseType}
          onClose={() => {
            setProblemInvoice(null)
            setProblemCaseType(null)
          }}
          onComplete={() => {
            setProblemInvoice(null)
            setProblemCaseType(null)
            queryClient.invalidateQueries({ queryKey: ['customer'] })
            queryClient.invalidateQueries({ queryKey: ['contract-cases'] })
          }}
        />
      )}
      <ConvertCashToInstallmentModal
        invoice={convertInvoice}
        open={Boolean(convertInvoice)}
        onClose={() => setConvertInvoice(null)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['customer'] })}
      />
    </section>
  )
}
