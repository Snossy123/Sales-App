/**
 * Canonical URL multi-select query parameter utilities.
 * Uses comma-separated values (e.g. `state=sellable,sold,custody`) so deep links
 * stay short, deterministic, shareable, and refresh/back-button safe.
 */

export function parseMultiParam(
  params: URLSearchParams,
  key: string,
  aliases: string[] = [],
): string[] {
  const keys = [key, ...aliases]
  const raw: string[] = []
  for (const k of keys) {
    for (const val of params.getAll(k)) {
      if (val) raw.push(...val.split(','))
    }
  }
  const seen = new Set<string>()
  const result: string[] = []
  for (const piece of raw) {
    const clean = piece.trim()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    result.push(clean)
  }
  return result
}

export function parseMultiIntParam(
  params: URLSearchParams,
  key: string,
  aliases: string[] = [],
): number[] {
  return parseMultiParam(params, key, aliases)
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0)
    .map((n) => Math.trunc(n))
}

export function serializeMultiParam(values: Array<string | number>): string {
  const seen = new Set<string>()
  const clean: string[] = []
  for (const v of values) {
    const s = String(v).trim()
    if (!s || seen.has(s)) continue
    seen.add(s)
    clean.push(s)
  }
  return clean.join(',')
}

export function setMultiParam(
  params: URLSearchParams,
  key: string,
  values: Array<string | number>,
  removeAliases: string[] = [],
): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const alias of removeAliases) {
    next.delete(alias)
  }
  const serialized = serializeMultiParam(values)
  if (serialized) {
    next.set(key, serialized)
  } else {
    next.delete(key)
  }
  return next
}

export function toggleMultiValue(current: string[], value: string): string[] {
  return current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value]
}

export function buildQueryUrl(
  pathname: string,
  entries: Record<string, string | number | boolean | Array<string | number> | null | undefined>,
): string {
  const params = new URLSearchParams()
  for (const [key, raw] of Object.entries(entries)) {
    if (raw === null || raw === undefined || raw === false || raw === '') continue
    if (Array.isArray(raw)) {
      const serialized = serializeMultiParam(raw)
      if (serialized) params.set(key, serialized)
    } else if (raw === true) {
      params.set(key, '1')
    } else {
      params.set(key, String(raw))
    }
  }
  const qs = params.toString()
  return qs ? `${pathname}?${qs}` : pathname
}
