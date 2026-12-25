import { useState } from 'react'
import {
  FloatingFocusManager,
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react'
import { Icon } from './Icon'

export interface FilterSelectOption {
  value: string
  label: string
}

interface FilterSelectProps {
  value: string
  onChange: (value: string) => void
  options: FilterSelectOption[]
  placeholder: string
  ariaLabel: string
  className?: string
}

function handleListboxKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
  const optionButtons = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'),
  )
  if (optionButtons.length === 0) return

  const currentIdx = optionButtons.findIndex((el) => el === document.activeElement)

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    optionButtons[(currentIdx + 1) % optionButtons.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    const nextIdx = currentIdx <= 0 ? optionButtons.length - 1 : currentIdx - 1
    optionButtons[nextIdx]?.focus()
  } else if (event.key === 'Home') {
    event.preventDefault()
    optionButtons[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    optionButtons[optionButtons.length - 1]?.focus()
  }
}

export function FilterSelect({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
  className = '',
}: FilterSelectProps) {
  const [open, setOpen] = useState(false)
  const [referenceEl, setReferenceEl] = useState<HTMLButtonElement | null>(null)
  const [floatingEl, setFloatingEl] = useState<HTMLDivElement | null>(null)

  const { floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    elements: {
      reference: referenceEl,
      floating: floatingEl,
    },
    placement: 'bottom-start',
    strategy: 'fixed',
    middleware: [
      offset(4),
      flip({ fallbackPlacements: ['top-start', 'bottom-end', 'top-end'], padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, availableHeight, elements }) {
          Object.assign(elements.floating.style, {
            minWidth: `${Math.max(rects.reference.width, 150)}px`,
            maxHeight: `${Math.min(Math.max(availableHeight, 140), 280)}px`,
          })
        },
      }),
    ],
    whileElementsMounted: autoUpdate,
  })

  const click = useClick(context)
  const dismiss = useDismiss(context)
  const role = useRole(context, { role: 'listbox' })
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role])

  const selectedOption = options.find((opt) => opt.value === value)
  const displayLabel = selectedOption ? selectedOption.label : placeholder
  const isFiltered = value !== ''
  const floatingProps = getFloatingProps()

  return (
    <>
      <button
        ref={setReferenceEl}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        {...getReferenceProps()}
        className={`inline-flex h-9 shrink-0 items-center justify-between gap-1.5 whitespace-nowrap rounded-lg border px-2 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
          isFiltered
            ? 'border-primary/50 bg-primary/5 font-semibold text-primary'
            : 'border-outline-variant bg-surface text-on-surface hover:bg-surface-container-low'
        } ${className}`}
      >
        <span className="truncate">{displayLabel}</span>
        <Icon
          name={open ? 'expand_less' : 'expand_more'}
          size={16}
          className={`no-flip shrink-0 ${isFiltered ? 'text-primary' : 'text-on-surface-variant'}`}
        />
      </button>

      {open ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} returnFocus>
            <div
              ref={setFloatingEl}
              style={floatingStyles}
              {...floatingProps}
              onKeyDown={(event) => {
                if (typeof floatingProps.onKeyDown === 'function') {
                  floatingProps.onKeyDown(event)
                }
                handleListboxKeyDown(event)
              }}
              className="z-[80] overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-lowest py-1 shadow-xl outline-none"
            >
              <button
                type="button"
                role="option"
                aria-selected={value === ''}
                onClick={() => {
                  onChange('')
                  setOpen(false)
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-start text-[13px] transition-colors focus-visible:outline-none ${
                  value === ''
                    ? 'bg-primary/10 font-semibold text-primary'
                    : 'text-on-surface hover:bg-surface-container-low focus-visible:bg-surface-container'
                }`}
              >
                <span className="whitespace-nowrap">{placeholder}</span>
                {value === '' ? <Icon name="check" size={15} className="no-flip shrink-0 text-primary" /> : null}
              </button>

              {options.map((opt) => {
                const selected = opt.value === value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-start text-[13px] transition-colors focus-visible:outline-none ${
                      selected
                        ? 'bg-primary/10 font-semibold text-primary'
                        : 'text-on-surface hover:bg-surface-container-low focus-visible:bg-surface-container'
                    }`}
                  >
                    <span className="whitespace-nowrap">{opt.label}</span>
                    {selected ? <Icon name="check" size={15} className="no-flip shrink-0 text-primary" /> : null}
                  </button>
                )
              })}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      ) : null}
    </>
  )
}
