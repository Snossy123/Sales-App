// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUser, SalesInvoice } from '../../api/types'
import { reviewOnlyContractListActions } from './contractListTable'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const reviewerUser: AuthUser = {
  id: 1,
  organization_id: 1,
  name: 'Reviewer',
  email: 'review@example.com',
  demo_role: 'super_admin',
  data_scope: 'organization',
  permissions: ['review.reject', 'sales.invoices.edit'],
}

const pendingInvoice: SalesInvoice = {
  id: 134,
  branch_id: 1,
  action_branch_id: 1,
  customer_id: 1,
  invoice_number: 'INV-000134',
  invoice_date: '2026-11-27',
  review_status: 'pending',
  contract_status: 'active',
  payment_term: 'cash',
  payment_status: 'partial',
  status: 'confirmed',
  total: 9900,
  paid_amount: 150,
  balance_due: 9750,
}

describe('reviewOnlyContractListActions', () => {
  it('shows edit for an approved contract to an administration manager', () => {
    const manager: AuthUser = {
      ...reviewerUser,
      roles: [{ id: 2, name: 'AdministrationManager' }],
      permissions: [],
      data_scope: 'administration',
    }
    const approvedInvoice: SalesInvoice = { ...pendingInvoice, review_status: 'approved' }

    act(() => root.render(createElement(
      MemoryRouter,
      {},
      reviewOnlyContractListActions(approvedInvoice, manager, vi.fn(), vi.fn()),
    )))

    const trigger = container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    act(() => trigger!.click())
    const menu = document.querySelector<HTMLDivElement>('div[dir="rtl"][aria-label="إجراءات التعاقد"]')
    expect(menu?.textContent).toContain('تعديل')
  })

  it('hides actions behind the three-dots menu until clicked', () => {
    const onOpenProblems = vi.fn()
    const onConvertCash = vi.fn()

    act(() =>
      root.render(
        createElement(
          MemoryRouter,
          {},
          reviewOnlyContractListActions(pendingInvoice, reviewerUser, onOpenProblems, onConvertCash),
        ),
      ),
    )

    const trigger = container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    expect(trigger).not.toBeNull()
    expect(trigger?.textContent).toBe('⋮')
    expect(trigger?.getAttribute('aria-label')).toBe('إجراءات التعاقد INV-000134')
    expect(trigger?.getAttribute('aria-expanded')).toBe('false')
    expect(document.body.textContent).not.toContain('مراجعة')
    expect(document.body.textContent).not.toContain('استبدال')

    act(() => trigger!.click())
    expect(trigger?.getAttribute('aria-expanded')).toBe('true')

    const menu = document.querySelector<HTMLDivElement>('div[dir="rtl"][aria-label="إجراءات التعاقد"]')
    expect(menu).not.toBeNull()
    expect(menu?.textContent).toContain('مراجعة')
    expect(menu?.textContent).toContain('رفض')
    expect(menu?.textContent).toContain('استبدال')
    expect(menu?.textContent).toContain('تعديل')
    expect(menu?.textContent).toContain('تحويل من كاش لقسط')

    const exchangeButton = Array.from(menu!.querySelectorAll('button')).find(
      (btn) => btn.textContent === 'استبدال',
    )
    expect(exchangeButton).toBeDefined()

    act(() => exchangeButton!.click())
    expect(onOpenProblems).toHaveBeenCalledWith(pendingInvoice, 'exchange')
    expect(trigger?.getAttribute('aria-expanded')).toBe('false')
  })
})
