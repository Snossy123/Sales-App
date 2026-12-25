import { Link } from 'react-router-dom'
import type { SalesInvoice } from '../../api/types'
import { Icon } from '../Icon'
import { WarrantyCardDocument } from './WarrantyCardDocument'
import { warrantyCardFields, warrantyCardLines, warrantyCardPrintPath } from '../../lib/warrantyCard'
import '../../styles/warranty-card.css'

export function ContractWarrantySection({ invoice }: { invoice: SalesInvoice }) {
  const lines = warrantyCardLines(invoice)

  return (
    <section className="rounded-xl border border-outline-variant bg-surface-container-lowest">
      <div className="border-b border-outline-variant/60 px-lg py-sm">
        <h2 className="text-lg font-semibold">كارت الضمان</h2>
      </div>
      {lines.length === 0 ? (
        <p className="px-lg py-md text-sm text-on-surface-variant">
          هذا التعاقد لا يحتوي على جهاز لطباعة كارت الضمان.
        </p>
      ) : (
        <ul className="divide-y divide-outline-variant/60">
          {lines.map((line, index) => {
            const fields = warrantyCardFields(invoice, line)
            return (
              <li key={line.id} className="flex flex-col gap-md px-lg py-md lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-2 text-sm">
                  <p className="font-semibold text-on-surface">
                    جهاز {index + 1}
                    {fields.username ? (
                      <>
                        {' — '}
                        <span dir="ltr" className="tabular-nums">{fields.username}</span>
                      </>
                    ) : null}
                  </p>
                  <p className="text-[13px] text-on-surface-variant">
                    السيريال: <span dir="ltr" className="tabular-nums text-on-surface">{fields.serial || '—'}</span>
                    {' · '}
                    رقم العميل: <span dir="ltr" className="tabular-nums text-on-surface">{fields.customerNumber || '—'}</span>
                    {' · '}
                    الشريحة: <span dir="ltr" className="tabular-nums text-on-surface">{fields.sim || '—'}</span>
                    {' · '}
                    التركيب: <span className="tabular-nums text-on-surface">{fields.installedAt || '—'}</span>
                    {' · '}
                    انتهاء الاشتراك: <span className="tabular-nums text-on-surface">{fields.renewalAt || '—'}</span>
                  </p>
                  <Link
                    to={warrantyCardPrintPath(invoice.id, line.id)}
                    className="inline-flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-semibold text-on-primary hover:bg-primary/90"
                  >
                    <Icon name="print" size={18} />
                    طباعة الكارت (الوش / الضهر)
                  </Link>
                </div>

                <div className="shrink-0 overflow-x-auto rounded-lg border border-outline-variant/60 bg-surface-container-low p-2">
                  <WarrantyCardDocument invoice={invoice} line={line} side="front" />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
