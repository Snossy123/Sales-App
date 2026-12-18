import { Link } from 'react-router-dom'
import type { SalesInvoice } from '../../api/types'
import { Icon } from '../Icon'
import { warrantyCardFields, warrantyCardPrintPath, warrantyCardsFromInvoices } from '../../lib/warrantyCard'

interface CustomerWarrantySectionProps {
  invoices: SalesInvoice[]
}

export function CustomerWarrantySection({ invoices }: CustomerWarrantySectionProps) {
  const cards = warrantyCardsFromInvoices(invoices)

  return (
    <section id="customer-warranty" className="mb-md scroll-mt-24">
      <h2 className="mb-sm text-lg font-semibold">الضمان</h2>
      {cards.length === 0 ? (
        <div className="rounded-lg border border-dashed border-outline-variant bg-surface-container-lowest px-md py-lg text-center">
          <p className="text-sm font-medium text-on-surface">لا توجد كروت ضمان</p>
          <p className="mt-1 text-xs text-on-surface-variant">
            يظهر كارت الضمان لكل جهاز في تعاقدات العميل
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-outline-variant overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
          {cards.map(({ invoice, line }) => {
            const fields = warrantyCardFields(invoice, line)
            return (
              <li key={`${invoice.id}-${line.id}`} className="flex flex-wrap items-center justify-between gap-sm px-lg py-md">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-on-surface">
                    {invoice.invoice_number}
                    {fields.username ? ` — ${fields.username}` : ''}
                  </p>
                  <p className="mt-1 text-on-surface-variant">
                    الشريحة: {fields.sim || '—'}
                    {' · '}
                    رقم العميل: {fields.customerNumber || '—'}
                    {' · '}
                    التجديد: {fields.renewalAt || '—'}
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
