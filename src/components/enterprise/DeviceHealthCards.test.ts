import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { DepartmentHealthCard } from '../../lib/departmentDashboard'
import { DeviceHealthCards } from './DeviceHealthCards'

function makeCards(count: number): DepartmentHealthCard[] {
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
  }))
}

describe('DeviceHealthCards', () => {
  it('renders a 4-column responsive CSS grid when given 4 cards', () => {
    const html = renderToStaticMarkup(
      createElement(DeviceHealthCards, { cards: makeCards(4), totalDistributed: 100 }),
    )

    expect(html).toContain('class="grid grid-cols-1 gap-lg md:grid-cols-2 lg:grid-cols-4"')
    expect(html).toContain('الإجمالي: 100 جهاز')
    expect(html).toContain('حالة 4')
  })

  it('renders a 5-column responsive CSS grid when given 5 cards', () => {
    const html = renderToStaticMarkup(
      createElement(DeviceHealthCards, { cards: makeCards(5), totalDistributed: 203 }),
    )

    expect(html).toContain('class="grid grid-cols-1 gap-md md:grid-cols-2 lg:grid-cols-5"')
    expect(html).toContain('الإجمالي: 203 جهاز')
    expect(html).toContain('حالة 5')
  })
})
