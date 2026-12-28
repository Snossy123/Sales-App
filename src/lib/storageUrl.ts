function getApiOrigin(): string | undefined {
  const apiUrl = import.meta.env.VITE_API_URL?.trim()
  if (!apiUrl) return undefined
  return apiUrl.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '')
}

function ensureAbsoluteUrl(url: string): string | undefined {
  const trimmed = url.trim()
  if (!trimmed) return undefined

  const lower = trimmed.toLowerCase()
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) {
    return undefined
  }

  if (lower.startsWith('data:')) {
    return lower.startsWith('data:image/') ? trimmed : undefined
  }

  if (
    lower.startsWith('blob:')
    || lower.startsWith('http://')
    || lower.startsWith('https://')
  ) {
    return trimmed
  }

  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`
  }

  if (trimmed.startsWith('/')) {
    const origin = getApiOrigin() ?? (typeof window !== 'undefined' ? window.location.origin : '')
    return `${origin}${trimmed}`
  }

  // API sometimes returns "domain.com/path" without a scheme — treat as absolute HTTPS.
  return `https://${trimmed.replace(/^\/+/, '')}`
}

/**
 * Normalize public storage URLs when the API is served from the project root
 * (e.g. …/public/storage instead of …/storage).
 */
export function resolvePublicStorageUrl(url?: string | null): string | undefined {
  if (!url) return undefined

  const resolved = ensureAbsoluteUrl(url)
  if (!resolved) return undefined

  if (import.meta.env.VITE_STORAGE_USE_PUBLIC_PREFIX === 'true') {
    if (resolved.includes('/public/storage/')) return resolved
    if (resolved.includes('/storage/')) return resolved.replace('/storage/', '/public/storage/')
  }

  return resolved
}

export function resolveMediaUrl(url?: string | null): string | undefined {
  return resolvePublicStorageUrl(url)
}

export function isImageMimeType(mimeType?: string | null): boolean {
  return mimeType?.startsWith('image/') ?? false
}

export function isPdfMimeType(mimeType?: string | null): boolean {
  return mimeType === 'application/pdf'
}
