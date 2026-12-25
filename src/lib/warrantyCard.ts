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
  const formatted = formatDate(value)
  return formatted === '—' ? '' : formatted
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
  if (len > 40) return 1.85
  if (len > 30) return 2.05
  if (len > 22) return 2.25
  if (len > 16) return 2.45
  return 2.65
}

export function warrantyCardSerialFontSizeMm(serial: string): number {
  const len = serial.trim().length
  if (len > 22) return 2.7
  if (len > 18) return 3.2
  if (len > 15) return 3.6
  return 4.1
}

export function warrantyCardUsernameFontSizeMm(username: string): number {
  const len = username.trim().length
  if (len > 22) return 2.0
  if (len > 16) return 2.25
  return 2.55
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
