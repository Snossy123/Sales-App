import { useState } from 'react'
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

function handleMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
  const menuItems = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
  )
  if (menuItems.length === 0) return

  const currentIdx = menuItems.findIndex((el) => el === document.activeElement)

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    menuItems[(currentIdx + 1) % menuItems.length]?.focus()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    const nextIdx = currentIdx <= 0 ? menuItems.length - 1 : currentIdx - 1
    menuItems[nextIdx]?.focus()
  } else if (event.key === 'Home') {
    event.preventDefault()
    menuItems[0]?.focus()
  } else if (event.key === 'End') {
    event.preventDefault()
    menuItems[menuItems.length - 1]?.focus()
  }
}

export function RowActionsMenu({
  ariaLabel = 'المزيد من الإجراءات',
  items,
}: RowActionsMenuProps) {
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

  const floatingProps = getFloatingProps()

  return (
    <>
      <button
        ref={setReferenceEl}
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
              ref={setFloatingEl}
              style={floatingStyles}
              {...floatingProps}
              onKeyDown={(event) => {
                if (typeof floatingProps.onKeyDown === 'function') {
                  floatingProps.onKeyDown(event)
                }
                handleMenuKeyDown(event)
              }}
              className="z-[80] min-w-[205px] max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest py-1 shadow-xl outline-none"
            >
              {items.map((item) => (
                <button
                  key={item.id}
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
