// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { RowActionsMenu, type RowActionItem } from './RowActionsMenu'

function mount(items: RowActionItem[]) {
  const wrapper = document.createElement('div')
  wrapper.style.overflow = 'hidden'
  document.body.appendChild(wrapper)
  const root = createRoot(wrapper)
  act(() => {
    root.render(createElement(RowActionsMenu, { ariaLabel: 'المزيد من إجراءات الحالة #60', items }))
  })
  return {
    wrapper,
    root,
    cleanup: () => {
      act(() => root.unmount())
      wrapper.remove()
    },
  }
}

describe('RowActionsMenu', () => {
  it('renders menu in a portal outside overflow-hidden containers and supports keyboard/escape/selection', async () => {
    ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const onCalls = vi.fn()
    const onRevert = vi.fn()
    const { wrapper, cleanup } = mount([
      { id: 'calls', label: 'المكالمات', icon: 'call', onSelect: onCalls },
      { id: 'revert', label: 'إرجاع الحالة', icon: 'undo', danger: true, dividerBefore: true, onSelect: onRevert },
    ])

    const trigger = wrapper.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement
    expect(trigger).not.toBeNull()
    expect(trigger.getAttribute('aria-label')).toBe('المزيد من إجراءات الحالة #60')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    await act(async () => {
      trigger.click()
    })

    // Menu is rendered via FloatingPortal outside the overflow-hidden wrapper!
    expect(wrapper.querySelector('[role="menu"]')).toBeNull()
    const menu = document.body.querySelector('[role="menu"]') as HTMLElement
    expect(menu).not.toBeNull()
    expect(menu.className).toContain('z-[80]')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')

    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
    expect(items.map((el) => el.querySelector('span.whitespace-nowrap')?.textContent?.trim())).toEqual(['المكالمات', 'إرجاع الحالة'])

    // Keyboard ArrowDown moves focus
    await act(async () => {
      items[0].focus()
      items[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    expect(document.activeElement).toBe(items[1])

    // Escape closes menu
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(document.body.querySelector('[role="menu"]')).toBeNull()

    // Re-open and select item
    await act(async () => {
      trigger.click()
    })
    const revertBtn = Array.from(document.body.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))[1]
    await act(async () => {
      revertBtn.click()
    })
    expect(onRevert).toHaveBeenCalledTimes(1)
    expect(document.body.querySelector('[role="menu"]')).toBeNull()

    cleanup()
  })
})
