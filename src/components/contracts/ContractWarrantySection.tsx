import { Link } from 'react-router-dom'
import type { SalesInvoice } from '../../api/types'
import { Icon } from '../Icon'
import { warrantyCardFields, warrantyCardLines, warrantyCardPrintPath } from '../../lib/warrantyCard'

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
              <li key={line.id} className="flex flex-wrap items-center justify-between gap-sm px-lg py-md">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-on-surface">
                    جهاز {index + 1}
                    {fields.username ? ` — ${fields.username}` : ''}
                  </p>
                  <p className="mt-1 text-on-surface-variant">
                    السيريال: <span dir="ltr">{fields.serial || '—'}</span>
                    {' · '}
                    رقم العميل: <span dir="ltr">{fields.customerNumber || '—'}</span>
                    {' · '}
                    الشريحة: <span dir="ltr">{fields.sim || '—'}</span>
                    {' · '}
                    التركيب: {fields.installedAt || '—'}
                    {' · '}
                    انتهاء الاشتراك: {fields.renewalAt || '—'}
                  </p>
                </div>
                <Link
                  to={warrantyCardPrintPath(invoice.id, line.id)}
                  className="inline-flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium text-on-surface hover:bg-surface-container-low"
                >
                  <Icon name="print" size={18} />
                  طباعة الكارت
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
