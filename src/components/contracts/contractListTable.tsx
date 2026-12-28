import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import type { AuthUser, SalesInvoice } from '../../api/types'
import type { Column } from '../DataTable'
import { StatusBadge } from '../StatusBadge'
import {
  contractSourceLabel,
  contractSortTimestamp,
  convertToInstallmentLabel,
  fmtContractDate,
  fmtContractDateTime,
  fmtContractMoney,
  invoiceContractSummary,
} from '../../lib/contractFields'
import { displayPhone } from '../../lib/pii'
import { contractKindLabel } from '../../lib/contractKinds'
import { installationReviewBadge } from '../../lib/installationReviewStatus'
import { distributorLabel, reviewStatusForBadge, reviewStatusLabel } from '../../lib/sales'
import { ContractPrintActions } from './ContractPrintActions'
import { ContractActionsMenu } from './ContractActionsMenu'
import { userHasPermission } from '../../lib/access'
import {
  canCancelContract,
  canConvertContractToProblems,
  canExchangeContract,
  canRejectContract,
  canReturnContract,
  canSupportContract,
  type ContractProblemCaseType,
} from '../../lib/contractCases'
import { canConvertCashToInstallment, canEditContract, canOperateContract, contractEditPath, isClosedContract } from '../../lib/contractEdit'

export function contractReviewRowClass(reviewStatus?: string | null): string {
  if (reviewStatus === 'pending') return 'bg-error/20'
  if (reviewStatus === 'approved') return 'bg-secondary/25'
  return ''
}

interface ContractListColumnOptions {
  showInstallationStatus?: boolean
  renderActions?: (row: SalesInvoice) => ReactNode
}

export function buildContractListColumns(
  options: ContractListColumnOptions = {},
): Column<SalesInvoice & Record<string, unknown>>[] {
  const columns: Column<SalesInvoice & Record<string, unknown>>[] = [
    {
      key: 'invoice_number',
      header: 'رقم التعاقد',
      render: (row) => <Link className="whitespace-nowrap font-medium text-primary" to={`/contracts/${row.id}`}>{row.invoice_number || `#${row.id}`}</Link>,
    },
    {
      key: 'customer',
      header: 'العميل',
      render: (row) => (
        <div>
          <p className="font-medium">{row.customer?.name ?? '—'}</p>
          {row.customer?.phone && (
            <p className="text-xs text-on-surface-variant" dir="ltr">
              {displayPhone(row.customer.phone, false)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'contract_kind',
      header: 'نوع الخدمة',
      render: (row) => contractKindLabel(row.contract_kind),
    },
    {
      key: 'source',
      header: 'المصدر',
      render: (row) => contractSourceLabel(row),
    },
    {
      key: 'action_branch',
      header: 'فرع التنفيذ',
      render: (row) => row.action_branch?.name_ar || row.action_branch?.name || '—',
    },
    {
      key: 'invoice_date',
      header: 'تاريخ العقد',
      render: (row) => (
        <div className="whitespace-nowrap">
          <p>{fmtContractDate(row.invoice_date)}</p>
          {row.confirmed_at ? (
            <p className="text-[11px] text-on-surface-variant">
              تسجيل: {fmtContractDateTime(row.confirmed_at)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'fee_net',
      header: 'رسوم التركيب',
      render: (row) => {
        const summary = invoiceContractSummary(row)
        return (
          <span className="tabular-nums whitespace-nowrap">
            {summary.feeNet > 0 ? fmtContractMoney(summary.feeNet) : '—'}
          </span>
        )
      },
    },
    {
      key: 'transportation_fee',
      header: 'تنقلات',
      render: (row) => {
        const fee = Number(row.transportation_fee ?? 0)
        if (fee <= 0) return '—'
        return (
          <span className="inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
            <span className="rounded bg-surface-container-high px-1.5 py-0.5 text-[11px] font-bold text-on-surface">
              تنقلات
            </span>
            {fmtContractMoney(fee)}
          </span>
        )
      },
    },
    {
      key: 'device_count',
      header: 'عدد الأجهزة',
      render: (row) => invoiceContractSummary(row).lineCount,
    },
    {
      key: 'devices_subtotal',
      header: 'إجمالي سعر الأجهزة',
      render: (row) => (
        <span className="tabular-nums whitespace-nowrap">
          {fmtContractMoney(invoiceContractSummary(row).devicesSubtotal)}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'إجمالي التعاقد',
      render: (row) => (
        <span className="tabular-nums font-medium whitespace-nowrap">
          {fmtContractMoney(invoiceContractSummary(row).contractAmount)}
        </span>
      ),
    },
    {
      key: 'paid_amount',
      header: 'المدفوع',
      render: (row) => (
        <span className="tabular-nums whitespace-nowrap">
          {fmtContractMoney(row.paid_amount)}
        </span>
      ),
    },
    {
      key: 'balance_due',
      header: 'المتبقي',
      render: (row) => (
        <span className="tabular-nums whitespace-nowrap">
          {fmtContractMoney(row.balance_due)}
        </span>
      ),
    },
    {
      key: 'payment_status',
      header: 'حالة السداد',
      render: (row) =>
        row.payment_status ? <StatusBadge status={row.payment_status} /> : '—',
    },
    {
      key: 'review_status',
      header: 'حالة المراجعة',
      headerDataTour: 'invoices-status',
      render: (row) => (
        <StatusBadge
          status={reviewStatusForBadge(row.review_status)}
          label={reviewStatusLabel(row.review_status)}
        />
      ),
    },
  ]

  if (options.showInstallationStatus) {
    columns.splice(6, 0, {
      key: 'installation_executed',
      header: 'حالة التركيب',
      render: (row) => {
        const badge = installationReviewBadge(row)
        if (!badge) return '—'
        return <StatusBadge status={badge.status} label={badge.label} />
      },
    })
  }

  if (options.renderActions) {
    columns.push({
      key: 'actions',
      header: 'الإجراءات',
      headerDataTour: 'invoices-actions',
      render: (row) => options.renderActions!(row),
    })
  }

  return columns
}

export function defaultContractListActions(
  row: SalesInvoice,
  user?: AuthUser | null,
  onOpenProblems?: (invoice: SalesInvoice, caseType?: ContractProblemCaseType) => void,
  onConvertCash?: (invoice: SalesInvoice) => void,
  onDelete?: (invoice: SalesInvoice) => void,
): ReactNode {
  return (
    <ContractActionsMenu contractNumber={row.invoice_number || `#${row.id}`}>
      <Link
        to={`/contracts/${row.id}`}
        className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
      >
        تفاصيل
      </Link>
      {onConvertCash && canConvertCashToInstallment(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onConvertCash(row)}
          className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
        >
          {convertToInstallmentLabel(row)}
        </button>
      )}
      {canEditContract(user ?? null, row) && (
        <Link
          to={contractEditPath(row.id)}
          className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
        >
          {isClosedContract(row) ? 'تصحيح البيانات' : 'تعديل'}
        </Link>
      )}
      {row.review_status === 'pending' &&
        userHasPermission(user ?? null, 'review.view_queue') && (
        <Link
          to={`/invoices/review/${row.id}`}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          مراجعة
        </Link>
      )}
      {canRejectContract(user ?? null, row) && (
        <Link
          to={`/invoices/review/${row.id}`}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          رفض
        </Link>
      )}
      {onOpenProblems && canSupportContract(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onOpenProblems(row, 'support')}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          دعم فني
        </button>
      )}
      {onOpenProblems && canExchangeContract(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onOpenProblems(row, 'exchange')}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          استبدال
        </button>
      )}
      {onOpenProblems && canReturnContract(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onOpenProblems(row, 'return')}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          استرجاع
        </button>
      )}
      {onOpenProblems && canCancelContract(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onOpenProblems(row, 'cancel')}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          إلغاء التعاقد
        </button>
      )}
      {onOpenProblems && canConvertContractToProblems(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onOpenProblems(row)}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          تحويل للمشاكل
        </button>
      )}
      {canOperateContract(user ?? null, row) && (
      <ContractPrintActions
        invoice={row}
        className="inline-flex items-center gap-1 text-sm text-primary hover:underline whitespace-nowrap"
      />
      )}
      {onDelete && <button type="button" className="text-sm font-medium text-error" onClick={() => onDelete(row)}>حذف التعاقد وإلغاء معاملاته</button>}
    </ContractActionsMenu>
  )
}

export function reviewOnlyContractListActions(
  row: SalesInvoice,
  user?: AuthUser | null,
  onOpenProblems?: (invoice: SalesInvoice, caseType?: ContractProblemCaseType) => void,
  onConvertCash?: (invoice: SalesInvoice) => void,
): ReactNode {
  return (
    <ContractActionsMenu contractNumber={row.invoice_number || `#${row.id}`}>
      {onConvertCash && canConvertCashToInstallment(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onConvertCash(row)}
          className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
        >
          {convertToInstallmentLabel(row)}
        </button>
      )}
      {canEditContract(user ?? null, row) && (
        <Link
          to={contractEditPath(row.id)}
          className="text-sm font-medium text-primary hover:underline whitespace-nowrap"
        >
          {isClosedContract(row) ? 'تصحيح البيانات' : 'تعديل'}
        </Link>
      )}
      <Link
        to={`/invoices/review/${row.id}`}
        className="text-sm font-medium text-error hover:underline whitespace-nowrap"
      >
        مراجعة
      </Link>
      {canRejectContract(user ?? null, row) && (
        <Link
          to={`/invoices/review/${row.id}`}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          رفض
        </Link>
      )}
      {onOpenProblems && canExchangeContract(user ?? null, row) && (
        <button
          type="button"
          onClick={() => onOpenProblems(row, 'exchange')}
          className="text-sm font-medium text-error hover:underline whitespace-nowrap"
        >
          استبدال
        </button>
      )}
    </ContractActionsMenu>
  )
}

export function filterContractListRows(rows: SalesInvoice[], search: string): SalesInvoice[] {
  const q = search.trim().toLowerCase()
  if (!q) return rows
  return rows.filter((row) => {
    const customer = String(row.customer?.name ?? '').toLowerCase()
    const phone1 = String(row.customer?.phone ?? '').toLowerCase()
    const phone2 = String(row.customer?.phone_2 ?? '').toLowerCase()
    const source = contractSourceLabel(row).toLowerCase()
    const distributor = distributorLabel(row.distributor).toLowerCase()
    return (
      customer.includes(q) ||
      phone1.includes(q) ||
      phone2.includes(q) ||
      source.includes(q) ||
      distributor.includes(q)
      || String(row.invoice_number ?? row.id).toLowerCase().includes(q)
      || String(row.action_branch?.name_ar || row.action_branch?.name || '').toLowerCase().includes(q)
    )
  })
}

export function sortContractsByDateTime(
  rows: SalesInvoice[],
  direction: 'asc' | 'desc' = 'desc',
): SalesInvoice[] {
  return [...rows].sort((a, b) => {
    const diff = contractSortTimestamp(a) - contractSortTimestamp(b)
    if (diff !== 0) return direction === 'desc' ? -diff : diff
    return direction === 'desc' ? b.id - a.id : a.id - b.id
  })
}

export function contractDateFilterParams(
  dateFrom: string,
  dateTo: string,
): Record<string, string> {
  const params: Record<string, string> = {}
  if (dateFrom) params['filter[invoice_date_from]'] = dateFrom
  if (dateTo) params['filter[invoice_date_to]'] = dateTo
  return params
}
