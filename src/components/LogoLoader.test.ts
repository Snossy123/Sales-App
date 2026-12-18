// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ContentLoader } from './ContentLoader'
import { LogoLoader } from './LogoLoader'
import { useLoadingStore } from '../stores/loadingStore'

describe('LogoLoader', () => {
  it('renders the company logo at the default 160px width', () => {
    const html = renderToStaticMarkup(createElement(LogoLoader))

    expect(html).toContain('/contract/logo.png')
    expect(html).toContain('width="160"')
    expect(html).toContain('aria-hidden="true"')
  })
})

describe('ContentLoader', () => {
  let root: Root
  let host: HTMLDivElement

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    useLoadingStore.getState().reset()
  })

  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    useLoadingStore.getState().reset()
  })

  it('shows the logo loader while the global loading overlay is visible', () => {
    useLoadingStore.setState({ isLoading: true })

    act(() => {
      root.render(createElement(ContentLoader))
    })

    const overlay = host.querySelector('[role="status"]')
    expect(overlay).not.toBeNull()
    expect(overlay?.getAttribute('aria-label')).toBe('جاري التحميل')
    expect(host.innerHTML).toContain('/contract/logo.png')
    expect(host.querySelector('.logo-loader')?.getAttribute('width')).toBe('160')
    expect(host.innerHTML).not.toContain('loader-ring')
  })
})
