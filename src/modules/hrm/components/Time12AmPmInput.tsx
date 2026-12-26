import { useMemo } from 'react'
import { toTime24 } from '../lib/shiftTime'

interface Time12AmPmInputProps {
  id?: string
  value: string // 24h HH:mm (or any parseable H:i / H:i:s / AM/PM)
  onChange: (next24: string) => void // always emits strict 24h HH:mm
  disabled?: boolean
  className?: string
}

const HOURS_12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12']

/**
 * Clean 12-hour AM/PM picker that ALWAYS emits strict 24-hour HH:mm internally for API payloads.
 * Example: 01:00 PM -> "13:00", 11:00 PM -> "23:00", 12:00 AM -> "00:00", 12:00 PM -> "12:00".
 */
export function Time12AmPmInput({
  id,
  value,
  onChange,
  disabled,
  className = '',
}: Time12AmPmInputProps) {
  const parts = useMemo(() => {
    const hm = toTime24(value)
    const match = hm.match(/^(\d{2}):(\d{2})$/)
    if (!match) return { hour12: '01', minute: '00', period: 'PM' as 'AM' | 'PM' }
    const h24 = Number(match[1])
    const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM'
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12
    return {
      hour12: String(h12).padStart(2, '0'),
      minute: match[2],
      period,
    }
  }, [value])

  const emit = (hour12: string, minute: string, period: 'AM' | 'PM') => {
    const clampedMin = Math.max(0, Math.min(59, Number(minute) || 0))
    let h24 = Number(hour12)
    if (period === 'PM' && h24 < 12) h24 += 12
    else if (period === 'AM' && h24 === 12) h24 = 0
    onChange(`${String(h24).padStart(2, '0')}:${String(clampedMin).padStart(2, '0')}`)
  }

  return (
    <div dir="ltr" className={`inline-flex w-full items-center gap-1 ${className}`}>
      <select
        id={id}
        aria-label="Hour"
        disabled={disabled}
        value={parts.hour12}
        onChange={(e) => emit(e.target.value, parts.minute, parts.period)}
        className="w-16 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 py-2 text-center font-mono text-sm tabular-nums"
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
      <span className="font-mono text-sm font-bold text-on-surface-variant">:</span>
      <input
        type="number"
        aria-label="Minute"
        min={0}
        max={59}
        disabled={disabled}
        value={parts.minute}
        onChange={(e) => {
          const raw = e.target.value.slice(0, 2)
          emit(parts.hour12, raw, parts.period)
        }}
        className="w-16 rounded-lg border border-outline-variant bg-surface-container-lowest px-1.5 py-2 text-center font-mono text-sm tabular-nums"
      />
      <div className="flex shrink-0 overflow-hidden rounded-lg border border-outline-variant">
        <button
          type="button"
          disabled={disabled}
          onClick={() => emit(parts.hour12, parts.minute, 'AM')}
          className={`px-2 py-2 text-xs font-bold transition ${
            parts.period === 'AM'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
          }`}
        >
          AM
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => emit(parts.hour12, parts.minute, 'PM')}
          className={`px-2 py-2 text-xs font-bold transition ${
            parts.period === 'PM'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
          }`}
        >
          PM
        </button>
      </div>
    </div>
  )
}
