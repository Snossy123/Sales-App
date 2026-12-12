import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../Icon'
import type { DepartmentBranchRow } from '../../lib/departmentDashboard'
import { formatNumber } from '../../lib/format'

export type GpsDeviceTableRow = DepartmentBranchRow

type StatusFilter = 'all' | 'active' | 'inactive'

interface GpsDeviceTableProps {
  rows?: GpsDeviceTableRow[]
  totalCount?: number
  emptyMessage?: string
  onAddBranch?: () => void
  administrationName?: string
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ')
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

function exportBranchesCsv(rows: GpsDeviceTableRow[], administrationName?: string): void {
  const headers = ['رمز الفرع', 'اسم الفرع', 'العنوان', 'الهاتف', 'الحالة']
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) =>
      [
        row.code,
        row.name,
        row.address,
        row.phone || '—',
        row.isActive ? 'نشط' : 'موقوف',
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ]

  const bom = '\uFEFF'
  const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const suffix = administrationName ? `-${administrationName}` : ''
  link.href = url
  link.download = `branches${suffix}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function GpsDeviceTable({
  rows = [],
  totalCount,
  emptyMessage = 'لا توجد فروع مسجّلة في هذه الإدارة',
  onAddBranch,
  administrationName,
}: GpsDeviceTableProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const total = totalCount ?? rows.length

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (statusFilter === 'active' && !row.isActive) return false
      if (statusFilter === 'inactive' && row.isActive) return false
      if (!query) return true
      return (
        row.code.toLowerCase().includes(query) ||
        row.name.toLowerCase().includes(query) ||
        row.address.toLowerCase().includes(query)
      )
    })
  }, [rows, search, statusFilter])

  const hasFilter = search.trim() !== '' || statusFilter !== 'all'

  return (
    <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-md border-b border-outline-variant px-lg py-md">
        <div className="flex flex-wrap items-center gap-sm">
          <div className="relative w-full sm:w-72">
            <Icon
              name="search"
              size={18}
              className="pointer-events-none absolute top-1/2 right-md -translate-y-1/2 text-on-surface-variant no-flip"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low py-sm pr-10 pl-md font-body-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              placeholder="ابحث برمز الفرع، الاسم، أو العنوان..."
              aria-label="بحث في الفروع"
            />
          </div>

          <div
            role="group"
            aria-label="تصفية حسب الحالة"
            className="inline-flex rounded-lg border border-outline-variant bg-surface-container-low p-0.5"
          >
            {(
              [
                { value: 'all', label: 'الكل' },
                { value: 'active', label: 'نشط' },
                { value: 'inactive', label: 'موقوف' },
              ] as const
            ).map((option) => {
              const selected = statusFilter === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatusFilter(option.value)}
                  className={`rounded-md px-sm py-1 font-label-sm transition-colors ${
                    selected
                      ? 'bg-surface-container-lowest font-bold text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          <button
            type="button"
            onClick={() => exportBranchesCsv(filtered, administrationName)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-xs rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-sm font-label-md text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="download" size={18} className="no-flip" />
            <span>تصدير CSV</span>
          </button>

          {onAddBranch && (
            <button
              type="button"
              onClick={onAddBranch}
              className="inline-flex items-center gap-xs rounded-lg bg-primary px-md py-sm font-label-md font-bold text-on-primary transition-opacity hover:opacity-90"
            >
              <Icon name="add" size={18} className="no-flip" />
              <span>إضافة فرع</span>
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-right">
          <thead>
            <tr className="border-b border-outline-variant bg-surface-container-low text-right">
              <th className="w-32 px-lg py-md text-right font-label-md text-on-surface-variant">
                رمز الفرع
              </th>
              <th className="w-[22%] px-lg py-md text-right font-label-md text-on-surface-variant">
                الفرع
              </th>
              <th className="px-lg py-md text-right font-label-md text-on-surface-variant">
                العنوان
              </th>
              <th className="w-28 px-lg py-md text-right font-label-md text-on-surface-variant">
                الحالة
              </th>
              <th className="w-36 px-lg py-md text-left font-label-md text-on-surface-variant">
                الإجراءات
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-xl text-center font-body-md text-on-surface-variant">
                  {hasFilter ? 'لا توجد نتائج مطابقة للبحث' : emptyMessage}
                </td>
              </tr>
            ) : (
              filtered.map((row) => (
                <tr
                  key={row.branchId}
                  className="group border-r-4 border-transparent transition-colors hover:border-primary hover:bg-surface-container"
                >
                  <td className="w-32 px-lg py-md text-right font-body-md font-semibold text-primary">
                    <Link to={`/branches/${row.branchId}`} className="hover:underline">
                      {row.code}
                    </Link>
                  </td>
                  <td className="w-[22%] px-lg py-md text-right font-body-md font-medium text-on-surface">
                    {row.name}
                  </td>
                  <td className="px-lg py-md text-right font-body-md text-on-surface-variant">
                    {row.address}
                  </td>
                  <td className="w-28 px-lg py-md text-right">
                    <span
                      className={`inline-flex rounded-full px-sm py-0.5 font-label-sm ${
                        row.isActive
                          ? 'bg-[#EAF6ED] text-[#34A853]'
                          : 'bg-error-container text-error'
                      }`}
                    >
                      {row.isActive ? 'نشط' : 'موقوف'}
                    </span>
                  </td>
                  <td className="w-36 px-lg py-md text-left">
                    <Link
                      to={`/branches/${row.branchId}`}
                      className="inline-flex items-center gap-xs rounded-lg px-sm py-1 font-label-md text-primary transition-colors hover:bg-primary/10"
                    >
                      <span>عرض التفاصيل</span>
                      <Icon name="chevron_left" size={16} className="no-flip" />
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-sm border-t border-outline-variant bg-surface-container-low px-lg py-md">
          <p className="font-body-sm text-on-surface-variant">
            عرض {formatNumber(filtered.length)} من أصل {formatNumber(total)} فرع
            {hasFilter ? ' (بعد التصفية)' : ''}
          </p>
          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setStatusFilter('all')
              }}
              className="font-label-sm text-primary hover:underline"
            >
              إعادة ضبط التصفية
            </button>
          )}
        </div>
      )}
    </section>
  )
}
