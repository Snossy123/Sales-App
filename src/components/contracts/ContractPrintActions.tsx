import { Link } from 'react-router-dom'
import type { SalesInvoice, SalesInvoiceLine } from '../../api/types'
import {
  collectionPaymentMethodLabel,
  resolveCollectionPaymentMethod,
  usesCashContractTemplate,
} from '../../lib/contractFields'
import { contractKindLabel } from '../../lib/contractKinds'
import { contractPrintPath, isServiceInvoiceLine, ownershipTransferContractPrintPath, paymentTermLabel, serviceContractPrintPath, usesServiceContractPrint } from '../../lib/sales'
import { Icon } from '../Icon'
import { canAccessRoute } from '../../lib/permissions'
import { canAccessBranch } from '../../lib/access'
import { useAuthStore } from '../../stores/authStore'

function deviceLines(invoice: SalesInvoice): SalesInvoiceLine[] {
  return (invoice.lines ?? []).filter((line) => !isServiceInvoiceLine(line))
}

function printLabel(line: SalesInvoiceLine, invoice: SalesInvoice, index: number, total: number): string {
  const cashTemplate = usesCashContractTemplate(line, invoice)
  const actualMethod = resolveCollectionPaymentMethod(invoice)
  const methodLabel = cashTemplate
    ? collectionPaymentMethodLabel(actualMethod, 'كاش')
    : 'تقسيط'
  const isRenewal = invoice.contract_kind === 'subscription_renewal'
  const isCancelled = invoice.contract_status === 'cancelled'
  const isRejected = invoice.review_status === 'rejected'
  const statusSuffix = isCancelled ? ' (ملغى)' : isRejected ? ' (مرفوض)' : ''

  if (isRenewal) {
    if (total === 1) {
      return `طباعة عقد تجديد — ${methodLabel}${statusSuffix}`
    }
    return `طباعة عقد تجديد ${methodLabel} — جهاز ${index + 1}${statusSuffix}`
  }

  if (total === 1) {
    return `طباعة عقد ${methodLabel}${statusSuffix}`
  }
  return `طباعة عقد ${methodLabel} — جهاز ${index + 1}${statusSuffix}`
}

interface ContractPrintActionsProps {
  invoice: SalesInvoice
  autoPrint?: boolean
  className?: string
}

export function ContractPrintActions({
  invoice,
  autoPrint = false,
  className = 'flex w-full items-center justify-center gap-xs rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-3 text-sm font-bold text-on-surface hover:bg-surface-container-low',
}: ContractPrintActionsProps) {
  const user = useAuthStore((state) => state.user)
  if (!canAccessRoute(contractPrintPath(invoice.id), user)
    || (invoice.branch && !canAccessBranch(user, invoice.branch))) return null

  if (invoice.contract_kind === 'ownership_transfer') {
    return (
      <Link
        to={ownershipTransferContractPrintPath(invoice.id, { autoPrint })}
        className={className}
      >
        <Icon name="print" size={20} />
        طباعة عقد {contractKindLabel(invoice.contract_kind)}
      </Link>
    )
  }

  if (usesServiceContractPrint(invoice)) {
    return (
      <Link
        to={serviceContractPrintPath(invoice.id, undefined, { autoPrint })}
        className={className}
      >
        <Icon name="print" size={20} />
        طباعة العقد
      </Link>
    )
  }

  const lines = deviceLines(invoice)
  if (lines.length === 0) return null

  if (lines.length === 1) {
    const line = lines[0]
    return (
      <Link
        to={contractPrintPath(invoice.id, { autoPrint, lineId: line.id })}
        className={className}
      >
        <Icon name="print" size={20} />
        {printLabel(line, invoice, 0, 1)}
      </Link>
    )
  }

  return (
    <div className="flex w-full flex-col gap-2">
      {lines.map((line, index) => (
        <Link
          key={line.id}
          to={contractPrintPath(invoice.id, { autoPrint, lineId: line.id })}
          className={className}
        >
          <Icon name="print" size={20} />
          {printLabel(line, invoice, index, lines.length)}
          <span className="text-xs font-normal text-on-surface-variant">
            ({paymentTermLabel(line.payment_term ?? invoice.payment_term)})
          </span>
        </Link>
      ))}
    </div>
  )
}
