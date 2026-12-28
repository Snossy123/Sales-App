import { useState, type KeyboardEvent, type RefObject } from 'react'
import {
  formatGpsUsername,
  GPS_USERNAME_PREFIX,
  parseGpsUsername,
} from '../../lib/gpsUsername'
import { normalizeDigits } from '../../lib/normalizeDigits'
import { normalizeScannedInput } from '../../lib/scanner'
import { posInputClass, posStaticFieldClass } from './posFormStyles'

function digitsOnly(value: string): string {
  return normalizeDigits(value).replace(/\D/g, '')
}

interface GpsUsernameInputProps {
  value: string
  onChange: (value: string) => void
  hasError?: boolean
  disabled?: boolean
  inputRef?: RefObject<HTMLInputElement | null>
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
}

export function GpsUsernameInput({
  value,
  onChange,
  hasError = false,
  disabled = false,
  inputRef,
  onKeyDown,
}: GpsUsernameInputProps) {
  const parsed = parseGpsUsername(value)
  const [forceCustom, setForceCustom] = useState(false)
  const usePrefixed = !forceCustom && parsed.prefixed

  if (!usePrefixed) {
    return (
      <div className="space-y-1">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(normalizeScannedInput(e.target.value))}
          onKeyDown={onKeyDown}
          placeholder="اسم المستخدم"
          className={hasError ? `${posInputClass} border-error` : posInputClass}
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
        />
        {!disabled ? (
          <button
            type="button"
            onClick={() => {
              setForceCustom(false)
              onChange('')
            }}
            className="text-[11px] font-medium text-primary hover:underline"
          >
            استخدام بادئة {GPS_USERNAME_PREFIX}
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <div
        dir="ltr"
        className={`${posStaticFieldClass} flex items-center gap-0.5 px-3 focus-within:border-primary ${hasError ? 'border-error' : ''} ${
          disabled ? 'opacity-50' : ''
        }`}
      >
        <span className="shrink-0 select-none font-semibold text-on-surface-variant">
          {GPS_USERNAME_PREFIX}
        </span>
        <input
          ref={inputRef}
          value={parsed.suffix}
          onChange={(e) => onChange(formatGpsUsername(digitsOnly(e.target.value)))}
          onKeyDown={onKeyDown}
          placeholder="رقم الحساب"
          className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] leading-5 outline-none"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          inputMode="numeric"
          disabled={disabled}
        />
      </div>
      {!disabled ? (
        <button
          type="button"
          onClick={() => {
            setForceCustom(true)
            onChange(value)
          }}
          className="text-[11px] font-medium text-on-surface-variant hover:text-primary hover:underline"
        >
          اسم مستخدم مخصص بدون بادئة
        </button>
      ) : null}
    </div>
  )
}
