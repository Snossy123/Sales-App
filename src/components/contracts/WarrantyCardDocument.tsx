import type { SalesInvoice, SalesInvoiceLine } from '../../api/types'
import {
  warrantyCardFields,
  warrantyCardNameFontSizeMm,
  warrantyCardSerialFontSizeMm,
  warrantyCardUsernameFontSizeMm,
} from '../../lib/warrantyCard'

interface WarrantyCardDocumentProps {
  invoice: SalesInvoice
  line: SalesInvoiceLine
  qrSrc?: string
  side?: 'front' | 'back' | 'both'
}

export function WarrantyCardDocument({
  invoice,
  line,
  qrSrc,
  side = 'both',
}: WarrantyCardDocumentProps) {
  const fields = warrantyCardFields(invoice, line)
  const nameSize = warrantyCardNameFontSizeMm(fields.name)
  const usernameSize = warrantyCardUsernameFontSizeMm(fields.username)
  const serialSize = warrantyCardSerialFontSizeMm(fields.serial)

  return (
    <div className="warranty-card-stack">
      {side !== 'back' && (
        <article className="warranty-card warranty-card-front" aria-label="وش كارت الضمان">
          <img className="warranty-card-art" src="/contract/id_front.jpg" alt="" />
          {fields.name ? (
            <span
              className="warranty-card-value warranty-card-value-name"
              style={{ fontSize: `${nameSize}mm` }}
              title={fields.name}
            >
              {fields.name}
            </span>
          ) : null}
          {fields.username ? (
            <span
              className="warranty-card-value warranty-card-value-username"
              style={{ fontSize: `${usernameSize}mm` }}
              dir="ltr"
            >
              {fields.username}
            </span>
          ) : null}
          <span className="warranty-card-value warranty-card-value-password" dir="ltr">
            {fields.password}
          </span>
          {fields.sim ? (
            <span className="warranty-card-value warranty-card-value-sim" dir="ltr">
              {fields.sim}
            </span>
          ) : null}
          {fields.customerNumber ? (
            <span className="warranty-card-value warranty-card-value-customer" dir="ltr">
              {fields.customerNumber}
            </span>
          ) : null}
          {fields.installedAt ? (
            <span className="warranty-card-value warranty-card-value-installed" dir="ltr">
              {fields.installedAt}
            </span>
          ) : null}
          {fields.renewalAt ? (
            <span className="warranty-card-value warranty-card-value-renewal" dir="ltr">
              {fields.renewalAt}
            </span>
          ) : null}
          {fields.serial ? (
            <span
              className="warranty-card-value warranty-card-value-serial"
              style={{ fontSize: `${serialSize}mm` }}
              dir="ltr"
            >
              {fields.serial}
            </span>
          ) : null}
          {qrSrc ? <img className="warranty-card-qr" src={qrSrc} alt="QR" /> : null}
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
