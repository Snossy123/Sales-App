import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { KpiCard } from './KpiCard'

describe('KpiCard', () => {
  it('renders hint inline by default', () => {
    const html = renderToStaticMarkup(
      createElement(KpiCard, {
        label: 'إحالات جديدة',
        value: 12,
        icon: 'group',
        hint: 'هذا الشهر',
      }),
    )

    expect(html).toContain('هذا الشهر')
    expect(html).not.toContain('role="tooltip"')
    expect(html).not.toContain('aria-describedby=')
  })

  it('moves hint into a question-mark tooltip when hintAsTooltip is enabled', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(KpiCard, {
          to: '/sales/invoices',
          label: 'مبيعات الشهر',
          value: 54,
          icon: 'payments',
          hint: 'تعاقدات أجهزة جديدة مؤكدة',
          hintAsTooltip: true,
          trend: '+50% عن الفترة السابقة',
          trendUp: true,
        }),
      ),
    )

    expect(html).toContain('role="tooltip"')
    expect(html).toContain('aria-describedby=')
    expect(html).toContain('aria-label="شرح مبيعات الشهر"')
    expect(html).toContain('help')
    expect(html).toContain('تعاقدات أجهزة جديدة مؤكدة')
    expect(html).toContain('+50% عن الفترة السابقة')
  })
})
