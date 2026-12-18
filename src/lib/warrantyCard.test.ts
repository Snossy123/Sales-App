import { describe, expect, it } from 'vitest'
import type { SalesInvoice, SalesInvoiceLine } from '../api/types'
import { WARRANTY_CARD_PASSWORD, warrantyCardFields, warrantyCardLines, warrantyCardPrintPath } from './warrantyCard'

function line(partial: Partial<SalesInvoiceLine> & Pick<SalesInvoiceLine, 'id'>): SalesInvoiceLine {
  return { unit_price: 0, ...partial }
}

function invoice(lines: SalesInvoiceLine[]): SalesInvoice {
  return {
    id: 9,
    invoice_number: 'INV-9',
    invoice_date: '2026-03-15',
    customer_id: 42,
    customer: { id: 42, name: 'أحمد علي', phone: '0100' },
    lines,
  } as SalesInvoice
}

describe('warrantyCardLines', () => {
  it('keeps device, external, and renewal lines and drops services and accessories', () => {
    const lines = warrantyCardLines(invoice([
      line({ id: 1, line_type: 'device', username: 'user1', sim_number: '010' }),
      line({ id: 2, line_type: 'service', description: 'تركيب' }),
      line({ id: 3, line_type: 'accessory', description: 'شريط' }),
      line({ id: 4, line_type: 'package', description: 'باكدج' }),
      line({ id: 5, line_contract_kind: 'subscription_renewal', renewal_type: 'annual', username: 'user2' }),
      line({ id: 6, line_contract_kind: 'external_device', serial_number: 'SN1', sim_number: '011' }),
    ]))

    expect(lines.map((item) => item.id)).toEqual([1, 5, 6])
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
