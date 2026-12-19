import type { SalesInvoice, SalesInvoiceLine } from '../api/types'
import { formatDate } from './format'
import { isServiceInvoiceLine } from './sales'

export const WARRANTY_CARD_PASSWORD = '#####'

export interface WarrantyCardFields {
  name: string
  username: string
  password: string
  sim: string
  customerNumber: string
  installedAt: string
  renewalAt: string
}

export function isWarrantyDeviceLine(line: SalesInvoiceLine): boolean {
  if (line.line_type === 'accessory' || line.line_type === 'package') return false
  return !isServiceInvoiceLine(line)
}

/** Warranty cards print only for a new GPS contract. Missing kind is treated as new. */
export function canPrintWarrantyCard(invoice: Pick<SalesInvoice, 'contract_kind'>): boolean {
  return !invoice.contract_kind || invoice.contract_kind === 'new_contract'
}

export function warrantyCardLines(invoice: SalesInvoice): SalesInvoiceLine[] {
  if (!canPrintWarrantyCard(invoice)) return []
  return (invoice.lines ?? []).filter(isWarrantyDeviceLine)
}

function cardDate(value?: string | null): string {
  if (!value) return ''
  const formatted = formatDate(value)
  return formatted === '—' ? '' : formatted
}

export function warrantyCardFields(invoice: SalesInvoice, line: SalesInvoiceLine): WarrantyCardFields {
  const customerId = invoice.customer?.id ?? invoice.customer_id
  return {
    name: invoice.customer?.name?.trim() ?? '',
    username: (line.username || line.product_unit?.username || '').trim(),
    password: WARRANTY_CARD_PASSWORD,
    sim: (line.sim_number || line.product_unit?.sim_number || '').trim(),
    customerNumber: customerId != null ? String(customerId) : '',
    installedAt: cardDate(invoice.invoice_date),
    renewalAt: cardDate(line.subscription_renewal_date),
  }
}

export function warrantyCardPrintPath(invoiceId: number, lineId: number): string {
  return `/invoices/${invoiceId}/warranty-card?line=${lineId}`
}

export interface WarrantyCardEntry {
  invoice: SalesInvoice
  line: SalesInvoiceLine
}

export function warrantyCardsFromInvoices(invoices: SalesInvoice[]): WarrantyCardEntry[] {
  return invoices.flatMap((invoice) =>
    warrantyCardLines(invoice).map((line) => ({ invoice, line })),
  )
}
