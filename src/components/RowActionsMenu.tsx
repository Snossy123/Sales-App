import { useRef, useState } from 'react'
import {
  FloatingFocusManager,
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react'
import { Icon } from './Icon'

export interface RowActionItem {
  id: string
  label: string
  icon?: string
  danger?: boolean
  dividerBefore?: boolean
  disabled?: boolean
  onSelect: () => void
}

interface RowActionsMenuProps {
  ariaLabel?: string
  items: RowActionItem[]
}

export function RowActionsMenu({
  ariaLabel = 'المزيد من الإجراءات',
  items,
}: RowActionsMenuProps) {
  const [open, setOpen] = useState(false)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'bottom-end',
    strategy: 'fixed',
    middleware: [
      offset(6),
      flip({ fallbackPlacements: ['top-end', 'bottom-start', 'top-start'], padding: 8 }),
      shift({ padding: 8 }),
    ],
    whileElementsMounted: autoUpdate,
  })

  const click = useClick(context)
  const dismiss = useDismiss(context)
  const role = useRole(context, { role: 'menu' })
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role])

  const focusItem = (index: number) => {
    const enabledIndexes = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx >= 0)
    if (enabledIndexes.length === 0) return
    const clamped = ((index % enabledIndexes.length) + enabledIndexes.length) % enabledIndexes.length
    itemRefs.current[enabledIndexes[clamped]]?.focus()
  }

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const enabledIndexes = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx >= 0)
    if (enabledIndexes.length === 0) return

    const activeIdx = itemRefs.current.findIndex((el) => el === document.activeElement)
    const pos = enabledIndexes.indexOf(activeIdx)

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusItem(pos + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusItem(pos < 0 ? enabledIndexes.length - 1 : pos - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusItem(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusItem(enabledIndexes.length - 1)
    }
  }

  return (
    <>
      <button
        ref={refs.setReference}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        {...getReferenceProps()}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
      >
        <Icon name="more_horiz" size={16} />
      </button>

      {open ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} returnFocus>
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              {...getFloatingProps({
                onKeyDown: handleMenuKeyDown,
              })}
              className="z-[80] min-w-[205px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest py-1 shadow-xl outline-none"
            >
              {items.map((item, idx) => (
                <button
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[idx] = el
                  }}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false)
                    item.onSelect()
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] transition-colors focus-visible:outline-none disabled:opacity-50 ${
                    item.dividerBefore ? 'border-t border-outline-variant/60' : ''
                  } ${
                    item.danger
                      ? 'font-medium text-error hover:bg-error/5 focus-visible:bg-error/10'
                      : 'text-on-surface hover:bg-surface-container-low focus-visible:bg-surface-container'
                  }`}
                >
                  {item.icon ? (
                    <Icon
                      name={item.icon}
                      size={16}
                      className={item.danger ? 'shrink-0 text-error' : 'shrink-0 text-on-surface-variant'}
                    />
                  ) : null}
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              ))}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      ) : null}
    </>
  )
}
