import warrantyCardCss from '../styles/warranty-card.css?raw'

function absolutizeImageSources(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    if (img.src) img.src = new URL(img.src, window.location.href).href
  })
  return clone.outerHTML
}

function absolutizeCssUrls(css: string, origin: string): string {
  return css.replace(/url\(\s*(['"]?)(\/[^'")]+)\1\s*\)/g, (_match, quote: string, path: string) => {
    const q = quote || "'"
    return `url(${q}${origin}${path}${q})`
  })
}

function buildPrintDocument(cardHtml: string): string {
  const origin = window.location.origin
  const css = absolutizeCssUrls(warrantyCardCss, origin)
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>كارت الضمان</title>
  <style>${css}</style>
</head>
<body>${cardHtml}</body>
</html>`
}

async function waitForImages(doc: Document): Promise<void> {
  const images = Array.from(doc.querySelectorAll<HTMLImageElement>('img'))
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            void img.decode().then(resolve).catch(() => resolve())
            return
          }
          img.onload = () => resolve()
          img.onerror = () => resolve()
        }),
    ),
  )
}

export async function printWarrantyCardElement(cardEl: HTMLElement): Promise<void> {
  const cardHtml = absolutizeImageSources(cardEl)
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.setAttribute('title', 'طباعة كارت الضمان')
  iframe.style.cssText =
    'position:fixed;inset:0;width:85.6mm;height:54mm;border:0;margin:0;padding:0;opacity:0;pointer-events:none;z-index:-1;overflow:visible'
  document.body.appendChild(iframe)

  const doc = iframe.contentDocument
  const win = iframe.contentWindow
  if (!doc || !win) {
    iframe.remove()
    throw new Error('تعذر فتح نافذة الطباعة')
  }

  try {
    doc.open()
    doc.write(buildPrintDocument(cardHtml))
    doc.close()
    await waitForImages(doc)
    win.focus()
    win.print()
  } finally {
    window.setTimeout(() => iframe.remove(), 2000)
  }
}
