import type { SalesInvoice, SalesInvoiceLine } from '../../api/types'
import { warrantyCardFields } from '../../lib/warrantyCard'

interface WarrantyCardDocumentProps {
  invoice: SalesInvoice
  line: SalesInvoiceLine
  qrSrc?: string
  side?: 'front' | 'back' | 'both'
}

const VALUE_ROWS = [
  { key: 'name', className: 'warranty-card-value-name' },
  { key: 'username', className: 'warranty-card-value-username' },
  { key: 'password', className: 'warranty-card-value-password' },
  { key: 'sim', className: 'warranty-card-value-sim' },
  { key: 'customerNumber', className: 'warranty-card-value-customer' },
  { key: 'installedAt', className: 'warranty-card-value-installed' },
  { key: 'renewalAt', className: 'warranty-card-value-renewal' },
] as const

export function WarrantyCardDocument({
  invoice,
  line,
  qrSrc,
  side = 'both',
}: WarrantyCardDocumentProps) {
  const fields = warrantyCardFields(invoice, line)

  return (
    <div className="warranty-card-stack">
      {side !== 'back' && (
        <article className="warranty-card warranty-card-front" aria-label="وش كارت الضمان">
          <img className="warranty-card-art" src="/contract/id_front.jpg" alt="" />
          {VALUE_ROWS.map((row) => (
            <span key={row.key} className={`warranty-card-value ${row.className}`}>
              {fields[row.key]}
            </span>
          ))}
          {qrSrc ? <img className="warranty-card-qr" src={qrSrc} alt="" /> : null}
        </article>
      )}
      {side !== 'front' && (
        <article className="warranty-card warranty-card-back" aria-label="ظهر كارت الضمان">
          <img className="warranty-card-art" src="/contract/id_back.jpg" alt="" />
        </article>
      )}
    </div>
  )
}
