import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { DepartmentHealthCard } from '../../lib/departmentDashboard'
import { DeviceHealthCards } from './DeviceHealthCards'

function makeCards(count: number, withLinks = false): DepartmentHealthCard[] {
  return Array.from({ length: count }, (_, idx) => ({
    label: `حالة ${idx + 1}`,
    value: String((idx + 1) * 10),
    subtitle: 'تفاصيل فرعية',
    bg: 'bg-[#E3F2FD]',
    border: 'border-[#1976D220]',
    labelColor: 'text-[#1976D2]',
    valueColor: 'text-[#0D47A1]',
    icon: 'storefront',
    iconColor: 'text-[#1976D2]',
    to: withLinks ? `/inventory?state=${idx + 1}` : undefined,
  }))
}

describe('DeviceHealthCards', () => {
  it('renders a 4-column responsive CSS grid when given 4 cards', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(DeviceHealthCards, { cards: makeCards(4), totalDistributed: 100 }),
      ),
    )

    expect(html).toContain('class="grid grid-cols-1 gap-lg md:grid-cols-2 lg:grid-cols-4"')
    expect(html).toContain('الإجمالي: 100 جهاز')
    expect(html).toContain('حالة 4')
  })

  it('renders a 5-column responsive CSS grid when given 5 cards', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(DeviceHealthCards, { cards: makeCards(5), totalDistributed: 203 }),
      ),
    )

    expect(html).toContain('class="grid grid-cols-1 gap-md md:grid-cols-2 lg:grid-cols-5"')
    expect(html).toContain('الإجمالي: 203 جهاز')
    expect(html).toContain('حالة 5')
  })

  it('renders clickable links when card routes are allowed and omits links otherwise', () => {
    const linkedHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(DeviceHealthCards, { cards: makeCards(2, true), totalDistributed: 30 }),
      ),
    )
    const unlinkedHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(DeviceHealthCards, { cards: makeCards(2, false), totalDistributed: 30 }),
      ),
    )

    expect(linkedHtml).toContain('href="/inventory?state=1"')
    expect(unlinkedHtml).not.toContain('href=')
  })
})
