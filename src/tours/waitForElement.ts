export function isElementVisible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return true
  if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false
  const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null
  if (style && (style.display === 'none' || style.visibility === 'hidden')) return false
  return true
}

function findMatchingElement(selector: string, requireVisible: boolean): Element | null {
  try {
    const nodes = document.querySelectorAll(selector)
    for (const node of nodes) {
      if (!requireVisible || isElementVisible(node)) return node
    }
    return null
  } catch {
    return null
  }
}

/**
 * Waits for a matching (and optionally visible) element using both MutationObserver
 * and polling fallback so delayed fetches and modal portals are handled reliably.
 */
export function waitForElement(
  selector: string,
  timeoutMs = 2000,
  intervalMs = 100,
  requireVisible = true,
): Promise<Element | null> {
  return new Promise((resolve) => {
    const immediate = findMatchingElement(selector, requireVisible)
    if (immediate) {
      resolve(immediate)
      return
    }

    let settled = false
    let observer: MutationObserver | null = null
    let timerId: number | null = null

    const finish = (result: Element | null) => {
      if (settled) return
      settled = true
      if (observer) observer.disconnect()
      if (timerId !== null) window.clearTimeout(timerId)
      resolve(result)
    }

    const start = Date.now()
    const check = () => {
      const el = findMatchingElement(selector, requireVisible)
      if (el) {
        finish(el)
        return
      }
      if (Date.now() - start >= timeoutMs) {
        finish(null)
        return
      }
      timerId = window.setTimeout(check, intervalMs)
    }

    if (typeof MutationObserver !== 'undefined' && document.body) {
      observer = new MutationObserver(() => {
        const el = findMatchingElement(selector, requireVisible)
        if (el) finish(el)
      })
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'],
      })
    }

    timerId = window.setTimeout(check, intervalMs)
  })
}
