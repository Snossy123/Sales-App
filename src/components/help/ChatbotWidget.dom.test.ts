// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUser } from '../../api/types'
import { clearHelpAnalyticsEvents, getUnknownIntentsSummary } from '../../help/intentAnalytics'
import { getHelpArticleById } from '../../help/registry'
import { KNOWN_PERMISSIONS } from '../../help/knownPermissions'
import { useAuthStore } from '../../stores/authStore'
import { useContextStore } from '../../stores/contextStore'
import { useOrgSettingsStore } from '../../stores/orgSettingsStore'
import { ChatbotWidget } from './ChatbotWidget'
import { ContextualHelpContext } from './contextualHelpContext'

const salesUser: AuthUser = {
  id: 2,
  name: 'Sales',
  email: 'sales@example.test',
  organization_id: 1,
  demo_role: 'sales',
  roles: [{ id: 2, name: 'Sales', name_ar: 'مبيعات' }],
  permissions: ['dashboard.view', 'sales.pos.new', 'customers.add', 'customers.view'],
}

const fullAdmin: AuthUser = {
  id: 1,
  name: 'Admin',
  email: 'admin@example.test',
  organization_id: 1,
  demo_role: 'super_admin',
  roles: [{ id: 1, name: 'Admin', name_ar: 'مدير النظام' }],
  permissions: Array.from(KNOWN_PERMISSIONS),
}

function setNativeInput(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

function LocationProbe() {
  const loc = useLocation()
  return createElement('div', { 'data-testid': 'location-probe' }, `${loc.pathname}${loc.search}`)
}

describe('ChatbotWidget DOM integration', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    clearHelpAnalyticsEvents()
    // jsdom does not implement scrollIntoView
    Element.prototype.scrollIntoView = vi.fn()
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

  function mountWidget(user: AuthUser, openArticle = vi.fn(), openSearch = vi.fn()) {
    act(() => {
      useAuthStore.setState({ token: 't', user, branchId: 3, departmentId: null, warehouseId: null })
      useContextStore.setState({ departments: [], branches: [], warehouses: [] })
      useOrgSettingsStore.setState({
        organization: { id: 1, name: 'GPS', enabled_modules: ['crm', 'hrm', 'accounting'] },
        general: { contextual_help_enabled: true, default_locale: 'ar' },
        loaded: true,
      })
      root.render(
        createElement(
          MemoryRouter,
          { initialEntries: ['/'] },
          createElement(
            ContextualHelpContext.Provider,
            { value: { openArticle, openSearch, close: vi.fn() } },
            createElement(ChatbotWidget, { placement: 'header' }),
            createElement(LocationProbe),
          ),
        ),
      )
    })
    return { openArticle, openSearch }
  }

  async function askQuestion(text: string) {
    const trigger = container.querySelector('[data-testid="chatbot-trigger"]') as HTMLButtonElement
    if (!container.querySelector('[data-testid="chatbot-dialog"]')) {
      act(() => trigger.click())
    }
    const input = container.querySelector('[data-testid="chatbot-input"]') as HTMLInputElement
    const sendBtn = container.querySelector('[data-testid="chatbot-send"]') as HTMLButtonElement
    await act(async () => {
      setNativeInput(input, text)
    })
    await act(async () => {
      sendBtn.click()
      await Promise.resolve()
    })
  }

  it('matches contract creation, renders exact guide summary, opens deep link + tour, and opens guide drawer', async () => {
    const openArticle = vi.fn()
    mountWidget(fullAdmin, openArticle)

    await askQuestion('أعمل تعاقد إزاي؟')

    const expectedSummary = getHelpArticleById('pos-contract', 'ar')!.summary
    expect(container.textContent).toContain(expectedSummary)

    const guideBtn = container.querySelector('[data-testid="chat-open-guide-contract-create"]') as HTMLButtonElement
    expect(guideBtn).not.toBeNull()
    act(() => guideBtn.click())
    expect(openArticle).toHaveBeenCalledWith('pos-contract')

    // Re-open and click "افتح وابدأ معايا"
    act(() => (container.querySelector('[data-testid="chatbot-trigger"]') as HTMLButtonElement).click())
    const openTourBtn = container.querySelector('[data-testid="chat-open-tour-contract-create"]') as HTMLButtonElement
    expect(openTourBtn).not.toBeNull()
    expect(openTourBtn.textContent).toContain('افتح وابدأ معايا')
    act(() => openTourBtn.click())

    const loc = container.querySelector('[data-testid="location-probe"]')?.textContent
    expect(loc).toBe('/pos?contract_kind=new_contract&tour=contract-create')
  })

  it('blocks unauthorized tasks in chat without showing deep link or tour button', async () => {
    mountWidget(salesUser)

    await askQuestion('أحسب رواتب الشهر إزاي؟')

    expect(container.querySelector('[data-testid="chat-forbidden-block"]')).not.toBeNull()
    expect(container.querySelector('[data-testid="chat-open-tour-payroll-monthly"]')).toBeNull()
    expect(container.textContent).not.toContain('/hrm/reports')
  })

  it('logs unknown query with PII redacted and never invents a route', async () => {
    mountWidget(fullAdmin)

    await askQuestion('عايز وصفة بيتزا سريعة 01055443322')

    expect(container.querySelector('[data-testid="chat-unknown-block"]')).not.toBeNull()
    const unknowns = getUnknownIntentsSummary()
    expect(unknowns).toHaveLength(1)
    expect(unknowns[0].query).not.toContain('01055443322')
  })
})
