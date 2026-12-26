import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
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
} from '@floating-ui/react'
import { api } from '../../../api/client'
import type { Employee } from '../../../api/types'
import { Icon } from '../../../components/Icon'
import { filterEmployeesByQuery } from '../lib/employeeSearch'

interface EmployeeSearchSelectProps {
  employees?: Employee[]
  apiEndpoint?: string
  value: number | ''
  onChange: (employeeId: number | '', employee?: Employee) => void
  placeholder?: string
  ariaLabel?: string
  required?: boolean
  disabled?: boolean
  className?: string
  selectedLabelOverride?: string
}

export function EmployeeSearchSelect({
  employees = [],
  apiEndpoint,
  value,
  onChange,
  placeholder = 'ابحث باسم الموظف أو الكود أو الهاتف أو البصمة...',
  ariaLabel = 'اختيار الموظف',
  required,
  disabled,
  className = '',
  selectedLabelOverride,
}: EmployeeSearchSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [cachedSelected, setCachedSelected] = useState<Employee | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!apiEndpoint) return
    const timer = setTimeout(() => setDebouncedQuery(query), 180)
    return () => clearTimeout(timer)
  }, [query, apiEndpoint])

  const remoteQuery = useQuery({
    queryKey: ['employee-search-select', apiEndpoint, debouncedQuery],
    enabled: Boolean(apiEndpoint) && open,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<{ data: Employee[] }>(apiEndpoint!, {
        params: { q: debouncedQuery || undefined },
        signal,
      })
      return data.data
    },
    staleTime: 10000,
  })

  const selected = useMemo(() => {
    if (!value) return null
    const fromStatic = employees.find((e) => e.id === Number(value))
    if (fromStatic) return fromStatic
    const fromRemote = (remoteQuery.data ?? []).find((e) => e.id === Number(value))
    if (fromRemote) return fromRemote
    if (cachedSelected && cachedSelected.id === Number(value)) return cachedSelected
    return null
  }, [employees, remoteQuery.data, cachedSelected, value])

  const filtered = useMemo(
    () => (apiEndpoint ? (remoteQuery.data ?? []) : filterEmployeesByQuery(employees, query)),
    [apiEndpoint, remoteQuery.data, employees, query],
  )

  const [refEl, setRefEl] = useState<HTMLButtonElement | null>(null)
  const [floatEl, setFloatEl] = useState<HTMLDivElement | null>(null)

  const { floatingStyles, context } = useFloating({
    open,
    onOpenChange: (next) => {
      setOpen(next)
      if (next) {
        setQuery('')
        setActiveIndex(0)
        requestAnimationFrame(() => searchRef.current?.focus())
      }
    },
    elements: { reference: refEl, floating: floatEl },
    placement: 'bottom-start',
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        apply({ rects, elements }) {
          elements.floating.style.minWidth = `${Math.max(rects.reference.width, 260)}px`
        },
      }),
    ],
  })

  const click = useClick(context)
  const dismiss = useDismiss(context)
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss])

  const selectEmployee = (emp: Employee) => {
    setCachedSelected(emp)
    onChange(emp.id, emp)
    setOpen(false)
    setQuery('')
  }

  const branchName = (emp: Employee) => {
    const b = (emp as Employee & { branch?: { name?: string | null; name_ar?: string | null } }).branch
    return b?.name_ar ?? b?.name ?? ''
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(filtered.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault()
      selectEmployee(filtered[activeIndex])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div className={`relative w-full ${className}`} dir="rtl">
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value ? String(value) : ''}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 opacity-0"
        />
      )}
      <button
        ref={setRefEl}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        {...getReferenceProps()}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-2 text-right text-sm disabled:opacity-50"
      >
        <span className={`truncate ${selected || selectedLabelOverride ? 'text-on-surface' : 'text-on-surface-variant'}`}>
          {selected
            ? `${selected.name} (${selected.employee_code})${branchName(selected) ? ` — ${branchName(selected)}` : ''}`
            : selectedLabelOverride || placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {selected && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="مسح اختيار الموظف"
              onClick={(e) => {
                e.stopPropagation()
                onChange('', undefined)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation()
                  e.preventDefault()
                  onChange('', undefined)
                }
              }}
              className="rounded p-0.5 text-on-surface-variant hover:bg-surface-container-high hover:text-error"
            >
              <Icon name="close" size={14} />
            </span>
          )}
          <Icon name={open ? 'expand_less' : 'expand_more'} size={18} className="text-on-surface-variant" />
        </span>
      </button>

      {open && (
        <FloatingPortal>
          <div
            ref={setFloatEl}
            style={floatingStyles}
            dir="rtl"
            {...getFloatingProps({
              onKeyDown: handleKeyDown,
            })}
            className="z-[90] max-h-72 overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-xl"
          >
            <div className="border-b border-outline-variant p-2">
              <div className="relative">
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setActiveIndex(0)
                  }}
                  placeholder="ابحث بالاسم، الكود، الهاتف، أو الفرع..."
                  className="w-full rounded-lg border border-outline-variant bg-surface-container-low py-1.5 pe-3 ps-8 text-sm focus:border-primary focus:outline-none"
                />
                <Icon
                  name="search"
                  size={15}
                  className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant"
                />
              </div>
            </div>

            <ul className="max-h-56 overflow-y-auto py-1" role="listbox">
              {apiEndpoint && remoteQuery.isFetching ? (
                <li className="px-3 py-4 text-center text-xs text-on-surface-variant">
                  جاري البحث...
                </li>
              ) : filtered.length === 0 ? (
                <li className="px-3 py-4 text-center text-xs text-on-surface-variant">
                  لا توجد نتائج مطابقة
                </li>
              ) : (
                filtered.map((emp, idx) => {
                  const isActive = idx === activeIndex
                  const isSelected = emp.id === Number(value)
                  const bName = branchName(emp)
                  return (
                    <li
                      key={emp.id}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectEmployee(emp)}
                      className={`flex cursor-pointer flex-col gap-0.5 px-3 py-2 text-right text-sm transition ${
                        isActive
                          ? 'bg-primary/10 text-on-surface'
                          : isSelected
                            ? 'bg-surface-container-low font-bold'
                            : 'hover:bg-surface-container-low'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{emp.name}</span>
                        <span dir="ltr" className="font-mono text-xs text-on-surface-variant">
                          {emp.employee_code}
                        </span>
                      </div>
                      {(bName || emp.phone || emp.zk_pin) && (
                        <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-on-surface-variant">
                          {bName && <span>{bName}</span>}
                          {emp.phone && <span dir="ltr" className="font-mono">{emp.phone}</span>}
                          {emp.zk_pin && <span className="font-mono">بصمة: {emp.zk_pin}</span>}
                        </div>
                      )}
                    </li>
                  )
                })
              )}
            </ul>
          </div>
        </FloatingPortal>
      )}
    </div>
  )
}
