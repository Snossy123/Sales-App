import { describe, expect, it } from 'vitest'
import type { SalesInvoice, SalesInvoiceLine } from '../api/types'
import {
  WARRANTY_CARD_PASSWORD,
  canPrintWarrantyCard,
  warrantyCardFields,
  warrantyCardLines,
  warrantyCardPrintPath,
  warrantyCardsFromInvoices,
} from './warrantyCard'

function line(partial: Partial<SalesInvoiceLine> & Pick<SalesInvoiceLine, 'id'>): SalesInvoiceLine {
  return { unit_price: 0, ...partial }
}

function invoice(lines: SalesInvoiceLine[], contractKind?: SalesInvoice['contract_kind']): SalesInvoice {
  return {
    id: 9,
    invoice_number: 'INV-9',
    invoice_date: '2026-03-15',
    customer_id: 42,
    customer: { id: 42, name: 'أحمد علي', phone: '0100' },
    contract_kind: contractKind,
    lines,
  } as SalesInvoice
}

describe('canPrintWarrantyCard', () => {
  it('allows printing only for a new contract', () => {
    expect(canPrintWarrantyCard(invoice([], 'new_contract'))).toBe(true)
    expect(canPrintWarrantyCard(invoice([]))).toBe(true)
    expect(canPrintWarrantyCard(invoice([], 'subscription_renewal'))).toBe(false)
    expect(canPrintWarrantyCard(invoice([], 'external_device'))).toBe(false)
    expect(canPrintWarrantyCard(invoice([], 'ownership_transfer'))).toBe(false)
    expect(canPrintWarrantyCard(invoice([], 'mixed'))).toBe(false)
  })
})

describe('warrantyCardLines', () => {
  it('keeps new-contract device lines and drops services and accessories', () => {
    const lines = warrantyCardLines(invoice([
      line({ id: 1, line_type: 'device', username: 'user1', sim_number: '010' }),
      line({ id: 2, line_type: 'service', description: 'تركيب' }),
      line({ id: 3, line_type: 'accessory', description: 'شريط' }),
      line({ id: 4, line_type: 'package', description: 'باكدج' }),
    ], 'new_contract'))

    expect(lines.map((item) => item.id)).toEqual([1])
  })

  it('returns no cards for renewal, external device, transfer, or mixed contracts', () => {
    const device = line({ id: 1, line_type: 'device', username: 'user1', sim_number: '010' })
    const renewal = line({ id: 5, line_contract_kind: 'subscription_renewal', renewal_type: 'annual', username: 'user2' })
    const external = line({ id: 6, line_contract_kind: 'external_device', serial_number: 'SN1', sim_number: '011' })

    expect(warrantyCardLines(invoice([renewal], 'subscription_renewal'))).toEqual([])
    expect(warrantyCardLines(invoice([external], 'external_device'))).toEqual([])
    expect(warrantyCardLines(invoice([device], 'ownership_transfer'))).toEqual([])
    expect(warrantyCardLines(invoice([device, renewal], 'mixed'))).toEqual([])
  })
})

describe('warrantyCardsFromInvoices', () => {
  it('lists cards from new contracts only', () => {
    const device = line({ id: 1, line_type: 'device', username: 'user1', sim_number: '010' })
    const cards = warrantyCardsFromInvoices([
      invoice([device], 'new_contract'),
      { ...invoice([device], 'subscription_renewal'), id: 10 },
    ])

    expect(cards.map((card) => card.invoice.id)).toEqual([9])
  })
})

describe('warrantyCardFields', () => {
  it('maps the front of the card and prints a fixed password', () => {
    const device = line({
      id: 1,
      line_type: 'device',
      username: 'gpsuser',
      sim_number: '010111',
      subscription_renewal_date: '2027-03-15',
    })

    expect(warrantyCardFields(invoice([device]), device)).toEqual({
      name: 'أحمد علي',
      username: 'gpsuser',
      password: WARRANTY_CARD_PASSWORD,
      sim: '010111',
      customerNumber: '42',
      installedAt: '15/03/2026',
      renewalAt: '15/03/2027',
    })
    expect(WARRANTY_CARD_PASSWORD).toBe('#####')
  })

  it('falls back to the product unit identity', () => {
    const device = line({
      id: 1,
      line_type: 'device',
      product_unit: { id: 3, product_model_id: 1, imei: '1', state: 'sold', username: 'unit-user', sim_number: '012' },
    })

    const fields = warrantyCardFields(invoice([device]), device)
    expect(fields.username).toBe('unit-user')
    expect(fields.sim).toBe('012')
    expect(fields.renewalAt).toBe('')
  })
})

describe('warrantyCardPrintPath', () => {
  it('points at the card print page for one device line', () => {
    expect(warrantyCardPrintPath(9, 4)).toBe('/invoices/9/warranty-card?line=4')
  })
})
