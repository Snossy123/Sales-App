import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SidebarNavItem } from './SidebarNavItem'
import { SidebarNavGroup } from './SidebarNavGroup'
import { ProfileAvatar } from './ProfileAvatar'
import { BranchPageHeader } from './enterprise/BranchPageHeader'
import type { BranchViewModel } from '../lib/branchDashboard'
import type { NavItem } from '../lib/permissions'

describe('UI client fixes (2026-12-28)', () => {
  it('renders SidebarNavItem and SidebarNavGroup without hover title tooltips', () => {
    const item: NavItem = { to: '/inventory', label: 'المخزون', icon: 'inventory_2', roles: ['admin'] }
    const subHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(SidebarNavItem, { item, user: null, pathname: '/', variant: 'sub' }),
      ),
    )
    const collapsedHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(SidebarNavItem, {
          item,
          user: null,
          pathname: '/',
          variant: 'standalone',
          collapsed: true,
        }),
      ),
    )
    const groupHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(SidebarNavGroup, {
          group: { id: 'inventory', label: 'المخزون', icon: 'inventory_2', items: [item] },
          user: null,
          pathname: '/',
          isOpen: false,
          collapsed: true,
          onToggle: () => {},
        }),
      ),
    )

    expect(subHtml).not.toContain(' title=')
    expect(collapsedHtml).not.toContain(' title=')
    expect(groupHtml).not.toContain(' title=')
  })

  it('renders ProfileAvatar initials safely when photo is missing or unsafe', () => {
    const missingHtml = renderToStaticMarkup(
      createElement(ProfileAvatar, { name: 'QA User', photoUrl: null, variant: 'user' }),
    )
    const unsafeHtml = renderToStaticMarkup(
      createElement(ProfileAvatar, {
        name: 'QA User',
        photoUrl: 'javascript:alert(1)',
        variant: 'customer',
      }),
    )
    const validHtml = renderToStaticMarkup(
      createElement(ProfileAvatar, {
        name: 'QA User',
        photoUrl: 'https://example.test/avatar.png',
        variant: 'customer',
      }),
    )

    expect(missingHtml).toContain('QU')
    expect(missingHtml).not.toContain('<img')
    expect(unsafeHtml).toContain('QU')
    expect(unsafeHtml).not.toContain('javascript:')
    expect(validHtml).toContain('<img')
    expect(validHtml).toContain('https://example.test/avatar.png')
  })

  it('renders BranchPageHeader with branch identity and full details without loss', () => {
    const branch: BranchViewModel = {
      id: 1,
      code: 'BR-QA-01',
      name: 'QA Branch Cairo',
      status: 'قيد التشغيل',
      statusColor: 'bg-[#EAF6ED] text-[#34A853]',
      address: 'QA Address St 1',
      phone: '01000000000',
      administrationName: 'QA Administration',
      kpis: [],
      products: [],
    }
    const html = renderToStaticMarkup(createElement(BranchPageHeader, { branch }))

    expect(html).toContain('QA Branch Cairo')
    expect(html).toContain('BR-QA-01')
    expect(html).toContain('QA Administration')
    expect(html).toContain('QA Address St 1')
    expect(html).toContain('01000000000')
  })
})
