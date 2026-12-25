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
  serial: string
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
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (isoMatch) {
    const year = isoMatch[1]
    const month = String(Number(isoMatch[2]))
    const day = String(Number(isoMatch[3]))
    return `${day}-${month}-${year}`
  }
  const formatted = formatDate(value)
  if (formatted === '—') return ''
  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(formatted)
  if (slashMatch) {
    return `${Number(slashMatch[1])}-${Number(slashMatch[2])}-${slashMatch[3]}`
  }
  return formatted
}

export function warrantyCardFields(invoice: SalesInvoice, line: SalesInvoiceLine): WarrantyCardFields {
  return {
    name: invoice.customer?.name?.trim() ?? '',
    username: (line.username || line.product_unit?.username || '').trim(),
    password: WARRANTY_CARD_PASSWORD,
    sim: (line.sim_number || line.product_unit?.sim_number || '').trim(),
    // Customer phone (NOT numeric customer ID) as printed on the physical warranty card.
    customerNumber: (invoice.customer?.phone ?? '').trim(),
    installedAt: cardDate(invoice.invoice_date),
    renewalAt: cardDate(line.subscription_renewal_date ?? invoice.subscription_renewal_date),
    serial: (line.serial_number || line.product_unit?.serial_number || line.product_unit?.imei || '').trim(),
  }
}

export function warrantyCardNameFontSizeMm(name: string): number {
  const len = name.trim().length
  if (len > 40) return 1.4
  if (len > 32) return 1.6
  if (len > 24) return 1.8
  if (len > 18) return 2.0
  return 2.25
}

export function warrantyCardSerialFontSizeMm(serial: string): number {
  const len = serial.trim().length
  if (len > 22) return 3.4
  if (len > 18) return 4.1
  if (len > 15) return 4.7
  if (len > 12) return 5.3
  return 6.0
}

export function warrantyCardUsernameFontSizeMm(username: string): number {
  const len = username.trim().length
  if (len > 26) return 1.5
  if (len > 22) return 1.75
  if (len > 16) return 2.0
  return 2.25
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
