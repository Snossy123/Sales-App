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
        <article className="warranty-card warranty-card-front" aria-label="وش كارت الضمان" dir="rtl">
          <div className="wc-rail-right">
            <div className="wc-labels-top">
              <div className="wc-label">الاسم :</div>
              <div className="wc-label">اسم المستخدم :</div>
              <div className="wc-label">كلمة المرور :</div>
              <div className="wc-label">الشريحة :</div>
              <div className="wc-label">رقم العميل :</div>
            </div>
            <div className="wc-labels-dates">
              <div className="wc-label">تاريخ التركيب :</div>
              <div className="wc-label">انتهاء الاشتراك :</div>
            </div>
            <div className="wc-qr-box">
              {qrSrc ? <img className="wc-qr-img" src={qrSrc} alt="QR" /> : <span className="wc-qr-placeholder">QR</span>}
            </div>
          </div>

          <div className="wc-body">
            <div className="wc-main-row">
              <div className="wc-values">
                <div
                  className={`wc-value wc-value-name${!fields.name ? ' wc-empty' : ''}`}
                  style={{ fontSize: `${nameSize}mm` }}
                  title={fields.name || undefined}
                >
                  {fields.name || '—'}
                </div>
                <div
                  className={`wc-value wc-value-ltr${!fields.username ? ' wc-empty' : ''}`}
                  style={{ fontSize: `${usernameSize}mm` }}
                  dir="ltr"
                >
                  {fields.username || '—'}
                </div>
                <div className="wc-value wc-value-ltr wc-value-password" dir="ltr">
                  {fields.password}
                </div>
                <div className={`wc-value wc-value-ltr wc-value-digits${!fields.sim ? ' wc-empty' : ''}`} dir="ltr">
                  {fields.sim || '—'}
                </div>
                <div className={`wc-value wc-value-ltr wc-value-digits${!fields.customerNumber ? ' wc-empty' : ''}`} dir="ltr">
                  {fields.customerNumber || '—'}
                </div>
              </div>

              <div className="wc-brand">
                <img className="wc-logo" src="/contract/logo.png" alt="Eleraqy Trading" />
                <div className="wc-brand-name" dir="ltr">Eleraqy Trading</div>
              </div>
            </div>

            <div className="wc-dates-box">
              <div className="wc-date-row" dir="ltr">
                {fields.installedAt || '—'}
              </div>
              <div className="wc-date-row" dir="ltr">
                {fields.renewalAt || '—'}
              </div>
            </div>

            <div className="wc-serial-bar">
              <span
                className="wc-serial-text"
                dir="ltr"
                style={{ fontSize: `${serialSize}mm` }}
              >
                {fields.serial || '—'}
              </span>
            </div>
          </div>

          <div className="wc-rail-left" aria-hidden="true" />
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
