// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AuthUser, SalesInvoice } from '../../api/types'
import { useAuthStore } from '../../stores/authStore'
import { ContractReviewDecisionPanel } from './ContractReviewDecisionPanel'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

const reviewerUser: AuthUser = {
  id: 1,
  organization_id: 1,
  name: 'Reviewer',
  email: 'review@example.com',
  demo_role: 'reviewer',
  data_scope: 'organization',
  permissions: ['review.view_detail', 'review.approve'],
}

const baseInvoice: SalesInvoice = {
  id: 134,
  branch_id: 1,
  action_branch_id: 1,
  customer_id: 1,
  invoice_number: 'INV-000134',
  invoice_date: '2026-11-27',
  review_status: 'approved',
  contract_status: 'active',
  payment_term: 'installment',
  payment_status: 'partial',
  total: 9900,
  paid_amount: 0,
  balance_due: 9900,
  customer: { id: 1, name: 'محمد صلاح الدين مصيلحي', phone: '01000000000', status: 'active' },
}

beforeEach(() => {
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  useAuthStore.setState({ user: reviewerUser })
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  useAuthStore.setState({ user: null })
})

describe('ContractReviewDecisionPanel review checklist summary', () => {
  it('shows completed checklist labels when both checks are true', () => {
    act(() =>
      root.render(
        createElement(ContractReviewDecisionPanel, {
          invoice: {
            ...baseInvoice,
            customer_data_reviewed: true,
            customer_app_password_updated: true,
          },
        }),
      ),
    )

    expect(container.textContent).toContain('تم مراجعة بيانات العميل')
    expect(container.textContent).toContain('تم تغيير باسورد العميل على التطبيق')
  })

  it('shows uncompleted checklist labels when checks are false or missing', () => {
    act(() =>
      root.render(
        createElement(ContractReviewDecisionPanel, {
          invoice: {
            ...baseInvoice,
            customer_data_reviewed: false,
            customer_app_password_updated: false,
          },
        }),
      ),
    )

    expect(container.textContent).toContain('لم تتم مراجعة بيانات العميل')
    expect(container.textContent).toContain('لم يتم تحديث باسورد العميل على التطبيق')
  })

  it('hides the read-only checklist summary when hideChecklistSummary is true', () => {
    act(() =>
      root.render(
        createElement(ContractReviewDecisionPanel, {
          invoice: {
            ...baseInvoice,
            customer_data_reviewed: true,
            customer_app_password_updated: true,
          },
          hideChecklistSummary: true,
        }),
      ),
    )

    expect(container.textContent).not.toContain('تم مراجعة بيانات العميل')
    expect(container.textContent).not.toContain('تم تغيير باسورد العميل على التطبيق')
  })
})
