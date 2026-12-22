import type { HelpTelemetryEvent } from './types'

export type HelpTelemetryListener = (event: HelpTelemetryEvent) => void

let listener: HelpTelemetryListener | null = null

/** Optional lightweight hook — never receives form values, raw search text, or PII. */
export function setHelpTelemetryListener(next: HelpTelemetryListener | null): void {
  listener = next
}

export function emitHelpTelemetry(event: HelpTelemetryEvent): void {
  if (!listener) return
  try {
    listener(event)
  } catch {
    // Help telemetry must never interrupt user workflows.
  }
}
