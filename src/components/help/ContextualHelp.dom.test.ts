// @vitest-environment jsdom
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AuthUser } from '../../api/types'
import { KNOWN_PERMISSIONS } from '../../help/knownPermissions'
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

function setUser(
  user: AuthUser,
  contextualHelpEnabled: boolean | undefined,
  defaultLocale: 'ar' | 'en' = 'ar',
) {
  act(() => {
    useAuthStore.setState({ token: 'test-token', user, departmentId: null, branchId: null, warehouseId: null })
    useContextStore.setState({ departments: [], branches: [], warehouses: [] })
    useOrgSettingsStore.setState({
      organization: { id: 1, name: 'Demo Org', enabled_modules: ['crm', 'hrm', 'accounting'] },
      general: { contextual_help_enabled: contextualHelpEnabled, default_locale: defaultLocale },
      loaded: true,
    })
  })
}

const fullAdminUser: AuthUser = {
  id: 1,
  name: 'Admin',
  email: 'admin@example.test',
  organization_id: 1,
  demo_role: 'super_admin',
  roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
  permissions: Array.from(KNOWN_PERMISSIONS),
}

const zeroPermAdmin: AuthUser = {
  id: 9,
  name: 'Zero Perm',
  email: 'zero@example.test',
  organization_id: 1,
  demo_role: 'super_admin',
  roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
  permissions: [],
}

const collectorBasic: AuthUser = {
  id: 3,
  name: 'Collector',
  email: 'collector@example.test',
  organization_id: 1,
  demo_role: 'collector',
  roles: [{ id: 3, name: 'Collector', name_ar: 'محصل' }],
  permissions: ['dashboard.view', 'installments.view', 'payments.view'],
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
  const proto =
    element instanceof HTMLTextAreaElement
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

  it('renders all 6 article sections, preserves unsaved inputs, traps focus, switches RTL/LTR, and restores focus on Escape', () => {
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
    expect(trigger.className).toContain('min-h-[44px]')
    expect(trigger.className).toContain('min-w-[44px]')
    expect(trigger.className).toContain('bottom-[5.25rem]')
    expect(trigger.className).toContain('md:bottom-5')
    expect(trigger.style.marginBottom).toContain('safe-area-inset-bottom')

    trigger.focus()
    act(() => {
      trigger.click()
    })

    const drawer = container.querySelector('[data-testid="contextual-help-drawer"]') as HTMLElement
    expect(drawer).not.toBeNull()
    expect(drawer.getAttribute('dir')).toBe('rtl')
    expect(container.querySelector('[data-testid="help-section-goal"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="help-section-before"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="help-section-steps"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="help-section-verify"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="help-section-impact"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="help-section-errors"]')).not.toBeNull()

    // Non-admin user must not see coverage toggle.
    expect(container.querySelector('[data-testid="help-coverage-toggle"]')).toBeNull()

    // Background scroll locked while open.
    expect(document.body.style.overflow).toBe('hidden')

    // Focus trap cycles Tab/Shift+Tab strictly inside drawer.
    const focusables = Array.from(
      drawer.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'),
    )
    const firstFocusable = focusables[0]
    const lastFocusable = focusables[focusables.length - 1]
    lastFocusable.focus()
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
    })
    expect(document.activeElement).toBe(firstFocusable)

    firstFocusable.focus()
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }),
      )
    })
    expect(document.activeElement).toBe(lastFocusable)

    // Switch drawer language to EN -> LTR direction updates live.
    const enButton = container.querySelector('[data-testid="help-locale-en"]') as HTMLButtonElement
    act(() => {
      enButton.click()
    })
    expect(drawer.getAttribute('dir')).toBe('ltr')
    expect(drawer.textContent).toContain('POS — New GPS Contract')

    // Close via Escape -> inputs intact, body scroll restored, focus returned to trigger.
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[data-testid="contextual-help-drawer"]')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    expect(input.value).toBe('عميل تجريبي')
    expect(notes.value).toBe('ملاحظة غير محفوظة')
    expect(document.activeElement).toBe(trigger)
  })

  it('hides gated conditional reversal content from collectors without payments.refund', () => {
    setUser(collectorBasic, true, 'ar')
    renderAt('/payments')

    const trigger = container.querySelector('[data-testid="contextual-help-trigger"]') as HTMLButtonElement
    act(() => {
      trigger.click()
    })
    const stepsSection = container.querySelector('[data-testid="help-section-steps"]') as HTMLElement
    expect(stepsSection.textContent).not.toContain('سبب العكس')
  })

  it('shows fallback UI and coverage report (for explicit system.settings.manage only)', () => {
    setUser(fullAdminUser, true, 'ar')
    renderAt('/inventory/unknown-screen')

    act(() => {
      ;(container.querySelector('[data-testid="contextual-help-trigger"]') as HTMLButtonElement).click()
    })
    expect(container.querySelector('[data-testid="contextual-help-empty"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="contextual-help-empty"]')?.textContent).toContain('المخزون')

    act(() => {
      ;(container.querySelector('[data-testid="help-coverage-toggle"]') as HTMLButtonElement).click()
    })
    const coveragePanel = container.querySelector('[data-testid="contextual-help-coverage"]') as HTMLElement
    expect(coveragePanel).not.toBeNull()
    expect(coveragePanel.textContent).toContain('/portal')
    expect(coveragePanel.textContent).toContain('جميع المسارات والتبويبات النشطة مغطاة حاليًا.')
  })

  it('fails closed when contextual_help_enabled is undefined or false, and blocks coverage for zero-perm users', () => {
    setUser(fullAdminUser, false, 'ar')
    renderAt('/')
    expect(container.querySelector('[data-testid="contextual-help-trigger"]')).toBeNull()

    setUser(fullAdminUser, undefined, 'ar')
    renderAt('/')
    expect(container.querySelector('[data-testid="contextual-help-trigger"]')).toBeNull()

    setUser(zeroPermAdmin, true, 'ar')
    renderAt('/search')
    act(() => {
      ;(container.querySelector('[data-testid="contextual-help-trigger"]') as HTMLButtonElement).click()
    })
    expect(container.querySelector('[data-testid="help-coverage-toggle"]')).toBeNull()
    const searchInput = container.querySelector('[data-testid="contextual-help-search"]') as HTMLInputElement
    act(() => {
      setNativeValue(searchInput, 'عايز احصل')
    })
    expect(container.querySelector('[data-testid="contextual-help-search-results"]')?.textContent).not.toContain('تحصيل الأقساط')
  })
})
