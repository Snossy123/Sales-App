import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { api } from '../api/client'
import type { PaymentTransactionReceipt } from '../api/types'
import { PaymentReceiptDocument } from '../components/payments/PaymentReceiptDocument'
import { consolidatePaymentReceipts } from './paymentReceiptConsolidation'
import { useOrgSettingsStore } from '../stores/orgSettingsStore'
import { PAYMENT_RECEIPT_PRINT_CSS } from './paymentReceiptPrintStyles'

const FONT_LINK =
  'https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;500;600;700;800;900&display=swap'

function absolutizeImageSources(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const rawSrc = img.getAttribute('src')
    if (rawSrc) {
      img.src = new URL(rawSrc, window.location.href).href
    }
  })
  return clone.outerHTML
}

function absolutizeHtmlImages(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  parsed.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const rawSrc = img.getAttribute('src')
    if (rawSrc) {
      img.src = new URL(rawSrc, window.location.href).href
    }
  })
  return parsed.body.innerHTML
}

async function waitForIframeReady(iframe: HTMLIFrameElement): Promise<void> {
  const doc = iframe.contentDocument
  const win = iframe.contentWindow
  if (!doc || !win) return

  await new Promise<void>((resolve) => {
    if (doc.readyState === 'complete') {
      resolve()
      return
    }
    iframe.onload = () => resolve()
  })

  const fontLink = doc.querySelector<HTMLLinkElement>('link[rel="stylesheet"]')
  if (fontLink) {
    await new Promise<void>((resolve) => {
      if (fontLink.sheet) {
        resolve()
        return
      }
      let settled = false
      const done = () => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        resolve()
      }
      const timer = window.setTimeout(done, 1500)
      fontLink.onload = done
      fontLink.onerror = done
    })
  }

  if (win.document.fonts?.ready) {
    await Promise.race([
      win.document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 1000)),
    ])
  }

  const images = Array.from(doc.querySelectorAll<HTMLImageElement>('img'))
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            void img.decode().then(resolve).catch(resolve)
            return
          }
          img.onload = () => resolve()
          img.onerror = () => resolve()
        }),
    ),
  )

  await new Promise<void>((resolve) => {
    win.requestAnimationFrame(() => win.requestAnimationFrame(() => resolve()))
  })

  await new Promise<void>((resolve) => window.setTimeout(resolve, 120))
}

function buildPrintDocument(receiptHtml: string): string {
  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8" />
  <title>إيصال تحصيل</title>
  <link rel="stylesheet" href="${FONT_LINK}" />
  <style>${PAYMENT_RECEIPT_PRINT_CSS}</style>
</head>
<body>${receiptHtml}</body>
</html>`
}

export async function printPaymentReceiptHtml(receiptHtml: string): Promise<void> {
  const safeHtml = absolutizeHtmlImages(receiptHtml)

  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.setAttribute('title', 'طباعة الإيصال')
  iframe.style.cssText =
    'position:fixed;top:0;left:0;width:72mm;height:297mm;border:0;margin:0;padding:0;opacity:0;pointer-events:none;z-index:-1;overflow:visible'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument
  const win = iframe.contentWindow
  if (!doc || !win) {
    iframe.remove()
    throw new Error('تعذر فتح نافذة الطباعة')
  }

  let removed = false
  let fallbackTimer = 0
  const cleanup = () => {
    if (removed) return
    removed = true
    window.clearTimeout(fallbackTimer)
    iframe.remove()
  }

  win.addEventListener('afterprint', cleanup, { once: true })
  fallbackTimer = window.setTimeout(cleanup, 60_000)

  try {
    doc.open()
    doc.write(buildPrintDocument(safeHtml))
    doc.close()

    await waitForIframeReady(iframe)
    win.focus()
    win.print()
  } catch (error) {
    cleanup()
    throw error
  }
}

export async function printPaymentReceiptElement(receiptEl: HTMLElement): Promise<void> {
  const receiptHtml = absolutizeImageSources(receiptEl)
  await printPaymentReceiptHtml(receiptHtml)
}

export async function printPaymentReceiptsByIds(
  paymentIds: number[],
  options?: { reprint?: boolean },
): Promise<void> {
  const ids = [...new Set(paymentIds.filter((id) => typeof id === 'number' && id > 0))].sort(
    (a, b) => a - b,
  )
  if (ids.length === 0) return

  const responses = await Promise.all(
    ids.map((paymentId) =>
      api.get<PaymentTransactionReceipt>(`/payment-transactions/${paymentId}`, {
        params: { for_print: 1 },
      }),
    ),
  )

  const consolidated = consolidatePaymentReceipts(responses.map((res) => res.data))
  if (!consolidated) return

  const { organization, general } = useOrgSettingsStore.getState()
  const html = renderToStaticMarkup(
    createElement(PaymentReceiptDocument, {
      payment: consolidated,
      organization,
      general,
      reprint: Boolean(options?.reprint),
    }),
  )

  await printPaymentReceiptHtml(html)
}

export async function printPaymentReceiptById(
  paymentId: number,
  options?: { reprint?: boolean },
): Promise<void> {
  await printPaymentReceiptsByIds([paymentId], options)
}
