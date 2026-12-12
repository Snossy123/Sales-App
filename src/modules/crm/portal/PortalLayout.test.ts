import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { PortalLayout } from './PortalLayout'

describe('PortalLayout', () => {
  it('links to order requests and marks the current page', () => {
    const html = renderToStaticMarkup(createElement(
      MemoryRouter,
      { initialEntries: ['/portal/order-requests'] },
      createElement(PortalLayout),
    ))

    expect(html).toMatch(/<a\b(?=[^>]*href="\/portal\/order-requests")(?=[^>]*aria-current="page")/)
    expect(html).toContain('طلبات الشراء')
  })
})
