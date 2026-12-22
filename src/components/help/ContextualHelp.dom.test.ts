// @vitest-environment jsdom
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AuthUser } from '../../api/types'
import { useAuthStore } from '../../stores/authStore'
import { useContextStore } from '../../stores/contextStore'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { ContextualHelpProvider } from './ContextualHelpProvider'

function UnsavedFormFixture() {
  const [name, setName] = useState('')
  const [notes, setNotes] = useState('')
  return createElement(
    'div',
    null,
    createElement('input', {
      id: 'draft-name',
      value: name,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value),
    }),
    createElement('textarea', {
      id: 'draft-notes',
      value: notes,
      onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => setNotes(e.target.value),
    }),
  )
}

function setUser(user: AuthUser, contextualHelpEnabled = true, defaultLocale: 'ar' | 'en' = 'ar') {
  useAuthStore.setState({ token: 'test-token', user, departmentId: null, branchId: null, warehouseId: null })
  useContextStore.setState({ departments: [], branches: [], warehouses: [] })
  useOrgSettingsStore.setState({
    organization: { id: 1, name: 'Demo Org', enabled_modules: ['crm', 'hrm', 'accounting'] },
    general: { contextual_help_enabled: contextualHelpEnabled, default_locale: defaultLocale },
    loaded: true,
  })
}

const adminUser: AuthUser = {
  id: 1,
  name: 'Admin',
  email: 'admin@example.test',
  organization_id: 1,
  demo_role: 'super_admin',
  roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
  permissions: [],
}

const salesUser: AuthUser = {
  id: 2,
  name: 'Sales',
  email: 'sales@example.test',
  organization_id: 1,
  demo_role: 'sales',
  roles: [{ id: 2, name: 'Sales', name_ar: 'مبيعات' }],
  permissions: ['dashboard.view', 'sales.pos.new'],
}

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = element instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  setter?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('ContextualHelpProvider DOM behavior', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const renderAt = (path: string) => {
    act(() => {
      root.render(
        createElement(
          MemoryRouter,
          { initialEntries: [path] },
          createElement(ContextualHelpProvider, null, createElement(UnsavedFormFixture)),
        ),
      )
    })
  }

  it('opens and closes drawer without losing unsaved input, restores focus, and supports Escape', () => {
    setUser(salesUser, true, 'ar')
    renderAt('/pos')

    const input = container.querySelector('#draft-name') as HTMLInputElement
    const notes = container.querySelector('#draft-notes') as HTMLTextAreaElement
    act(() => {
      setNativeValue(input, 'عميل تجريبي')
      setNativeValue(notes, 'ملاحظة غير محفوظة')
    })

    const trigger = container.querySelector('[data-testid="contextual-help-trigger"]') as HTMLButtonElement
    expect(trigger).not.toBeNull()
    expect(trigger.className).toContain('print:hidden')
    expect(trigger.className).toContain('bottom-[5.25rem]')
    expect(trigger.className).toContain('md:bottom-5')

    trigger.focus()
    act(() => {
      trigger.click()
    })

    const drawer = container.querySelector('[data-testid="contextual-help-drawer"]') as HTMLElement
    expect(drawer).not.toBeNull()
    expect(drawer.getAttribute('dir')).toBe('rtl')
    expect(drawer.textContent).toContain('نقطة البيع')
    // Non-admin user must not see coverage toggle.
    expect(container.querySelector('[data-testid="help-coverage-toggle"]')).toBeNull()

    // Unsaved inputs stay intact while drawer is open.
    expect(input.value).toBe('عميل تجريبي')
    expect(notes.value).toBe('ملاحظة غير محفوظة')

    // Switch drawer language to EN -> LTR direction updates live.
    const enButton = container.querySelector('[data-testid="help-locale-en"]') as HTMLButtonElement
    act(() => {
      enButton.click()
    })
    expect(drawer.getAttribute('dir')).toBe('ltr')
    expect(drawer.textContent).toContain('POS & Contract Creation')

    // Close via Escape -> drawer closes, inputs preserved, focus restored to trigger.
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[data-testid="contextual-help-drawer"]')).toBeNull()
    expect(input.value).toBe('عميل تجريبي')
    expect(notes.value).toBe('ملاحظة غير محفوظة')
    expect(document.activeElement).toBe(trigger)
  })

  it('shows fallback UI and closest articles on unmapped routes, and coverage report for admins', () => {
    setUser(adminUser, true, 'ar')
    renderAt('/inventory/unknown-screen')

    const trigger = container.querySelector('[data-testid="contextual-help-trigger"]') as HTMLButtonElement
    act(() => {
      trigger.click()
    })

    expect(container.querySelector('[data-testid="contextual-help-empty"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="contextual-help-empty"]')?.textContent).toContain('المخزون')

    const coverageBtn = container.querySelector('[data-testid="help-coverage-toggle"]') as HTMLButtonElement
    expect(coverageBtn).not.toBeNull()
    act(() => {
      coverageBtn.click()
    })
    const coveragePanel = container.querySelector('[data-testid="contextual-help-coverage"]') as HTMLElement
    expect(coveragePanel).not.toBeNull()
    expect(coveragePanel.textContent).toContain('/portal')
  })

  it('hides trigger and drawer when contextual_help_enabled is false for the organization', () => {
    setUser(adminUser, false, 'ar')
    renderAt('/')

    expect(container.querySelector('#draft-name')).not.toBeNull()
    expect(container.querySelector('[data-testid="contextual-help-trigger"]')).toBeNull()
    expect(container.querySelector('[data-testid="contextual-help-drawer"]')).toBeNull()
  })

  it('filters instant search inside the drawer to permitted articles only', () => {
    setUser(salesUser, true, 'ar')
    renderAt('/pos')

    const trigger = container.querySelector('[data-testid="contextual-help-trigger"]') as HTMLButtonElement
    act(() => {
      trigger.click()
    })

    const searchInput = container.querySelector('[data-testid="contextual-help-search"]') as HTMLInputElement
    act(() => {
      setNativeValue(searchInput, 'سجل التدقيق')
    })

    const results = container.querySelector('[data-testid="contextual-help-search-results"]') as HTMLElement
    expect(results).not.toBeNull()
    expect(results.textContent).not.toContain('سلة المهملات')
  })
})
