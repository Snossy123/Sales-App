// @vitest-environment jsdom
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { FilterSelect } from './FilterSelect'

function Harness() {
  const [val, setVal] = useState('')
  return createElement(FilterSelect, {
    value: val,
    onChange: setVal,
    placeholder: 'كل الحالات',
    ariaLabel: 'الحالة',
    options: [
      { value: 'open', label: 'مفتوحة' },
      { value: 'in_progress', label: 'قيد المعالجة' },
      { value: 'completed', label: 'مكتملة' },
    ],
  })
}

describe('FilterSelect', () => {
  it('renders a single custom trigger with no native select and opens an anchored portal listbox', async () => {
    ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)

    await act(async () => {
      root.render(createElement(Harness))
    })

    // Strictly zero native <select> elements
    expect(host.querySelectorAll('select').length).toBe(0)
    const trigger = host.querySelector('button[aria-haspopup="listbox"]') as HTMLButtonElement
    expect(trigger).not.toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    await act(async () => {
      trigger.click()
    })

    // Opens outside host via FloatingPortal with z-[80]
    expect(host.querySelector('[role="listbox"]')).toBeNull()
    const listbox = document.body.querySelector('[role="listbox"]') as HTMLElement
    expect(listbox).not.toBeNull()
    expect(listbox.className).toContain('z-[80]')

    const opts = Array.from(listbox.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    expect(opts.length).toBe(4)

    // Keyboard ArrowDown navigates
    await act(async () => {
      opts[0].focus()
      opts[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    expect(document.activeElement).toBe(opts[1])

    // Selecting updates trigger and closes listbox
    await act(async () => {
      opts[1].click()
    })
    expect(document.body.querySelector('[role="listbox"]')).toBeNull()
    expect(trigger.textContent).toContain('مفتوحة')

    act(() => root.unmount())
    host.remove()
  })
})
