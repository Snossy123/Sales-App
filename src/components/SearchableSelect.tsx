import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import { posInputClass, posLabelClass } from './pos/posFormStyles'

const inputClass = posInputClass

export interface SearchableSelectProps<T> {
  options: T[]
  value: T | null
  onChange: (value: T | null) => void
  onSearchChange: (query: string) => void
  getOptionValue: (option: T) => string | number
  getOptionLabel: (option: T) => string
  placeholder?: string
  loading?: boolean
  required?: boolean
  'aria-label'?: string
  disabled?: boolean
  emptyMessage?: string
  label?: string
  hasError?: boolean
  'data-tour'?: string
}

interface DropdownRect {
  top: number
  left: number
  width: number
  maxHeight: number
}

export function SearchableSelect<T>({
  options,
  value,
  onChange,
  onSearchChange,
  getOptionValue,
  getOptionLabel,
  placeholder = 'ابحث...',
  loading = false,
  disabled = false,
  required = false,
  'aria-label': ariaLabel,
  emptyMessage = 'لا توجد نتائج',
  label,
  hasError = false,
  'data-tour': dataTour,
}: SearchableSelectProps<T>) {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputWrapRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [rect, setRect] = useState<DropdownRect | null>(null)

  useEffect(() => {
    if (value) {
      setQuery(getOptionLabel(value))
    }
  }, [value])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        !(dropdownRef.current && dropdownRef.current.contains(target))
      ) {
        setOpen(false)
        if (value) {
          setQuery(getOptionLabel(value))
        } else {
          setQuery('')
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [value, open])

  const handleInputChange = (text: string) => {
    setQuery(text)
    onSearchChange(text)
    if (value) {
      onChange(null)
    }
    setOpen(true)
  }

  const handleSelect = (option: T) => {
    onChange(option)
    setQuery(getOptionLabel(option))
    setOpen(false)
  }

  const handleClear = () => {
    onChange(null)
    setQuery('')
    onSearchChange('')
    setOpen(false)
  }

  const showDropdown = open && !disabled && (loading || options.length > 0 || query.trim().length > 0)

  useLayoutEffect(() => {
    if (!showDropdown || typeof window === 'undefined') {
      setRect(null)
      return
    }

    const updatePosition = () => {
      const el = inputWrapRef.current
      if (!el) return
      const box = el.getBoundingClientRect()
      const spaceBelow = window.innerHeight - box.bottom - 12
      const maxHeight = Math.max(120, Math.min(224, spaceBelow > 120 ? spaceBelow : 224))
      setRect({
        top: box.bottom + 4,
        left: box.left,
        width: box.width,
        maxHeight,
      })
    }

    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [showDropdown, options.length, loading])

  const dropdownEl =
    showDropdown && rect ? (
      <ul
        ref={dropdownRef}
        id={listId}
        role="listbox"
        dir="rtl"
        style={{
          position: 'fixed',
          top: rect.top,
          left: rect.left,
          width: rect.width,
          maxHeight: rect.maxHeight,
          zIndex: 10050,
          pointerEvents: 'auto',
        }}
        className="overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest shadow-lg"
      >
        {loading ? (
          <li className="px-sm py-2 text-sm text-on-surface-variant">جاري البحث...</li>
        ) : options.length === 0 ? (
          <li className="px-sm py-2 text-sm text-on-surface-variant">{emptyMessage}</li>
        ) : (
          options.map((option) => {
            const id = getOptionValue(option)
            const selected = value ? getOptionValue(value) === id : false
            return (
              <li key={String(id)}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(option)}
                  className={`w-full px-sm py-2 text-start text-sm transition-colors hover:bg-surface-container-high ${
                    selected ? 'bg-primary/10 font-medium text-primary' : 'text-on-surface'
                  }`}
                >
                  {getOptionLabel(option)}
                </button>
              </li>
            )
          })
        )}
      </ul>
    ) : null

  return (
    <div ref={rootRef} className="relative" data-tour={dataTour}>
      {label ? (
        <label className={posLabelClass}>{label}</label>
      ) : null}
      <div ref={inputWrapRef} className="relative">
        <input
          ref={(input) => {
            input?.setCustomValidity(required && !value ? 'يرجى اختيار عنصر من القائمة' : '')
          }}
          type="text"
          required={required}
          aria-label={ariaLabel}
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listId}
          value={query}
          onChange={(e) => handleInputChange(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              if (showDropdown && options.length === 1) {
                handleSelect(options[0])
              } else {
                setOpen(false)
              }
            } else if (e.key === 'Escape') {
              setOpen(false)
            }
          }}
          placeholder={placeholder}
          disabled={disabled}
          className={`${inputClass}${hasError ? ' border-error' : ''}`}
          autoComplete="off"
        />
        {value ? (
          <button
            type="button"
            onClick={handleClear}
            disabled={disabled}
            className="absolute end-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
            aria-label="مسح"
          >
            <Icon name="close" size={18} />
          </button>
        ) : (
          <span className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 text-on-surface-variant">
            <Icon name="search" size={18} />
          </span>
        )}
      </div>
      {dropdownEl && typeof document !== 'undefined' ? createPortal(dropdownEl, document.body) : null}
    </div>
  )
}
