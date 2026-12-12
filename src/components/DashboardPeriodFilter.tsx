export type DashboardPeriod = 'day' | 'week' | 'month' | 'year' | 'all'

const options: { id: DashboardPeriod; label: string }[] = [
  { id: 'day', label: 'يوم' },
  { id: 'week', label: 'أسبوع' },
  { id: 'month', label: 'شهر' },
  { id: 'year', label: 'سنة' },
  { id: 'all', label: 'الكل' },
]

export interface DashboardBranchOption {
  id: number
  name: string
  name_ar?: string | null
}

interface DashboardPeriodFilterProps {
  value: DashboardPeriod
  onChange: (period: DashboardPeriod) => void
  administrationValue?: number | ''
  onAdministrationChange?: (administrationId: number | '') => void
  administrations?: DashboardBranchOption[]
  showAdministrationFilter?: boolean
  branchValue?: number | ''
  onBranchChange?: (branchId: number | '') => void
  branches?: DashboardBranchOption[]
  showBranchFilter?: boolean
}

export function DashboardPeriodFilter({
  value,
  onChange,
  administrationValue = '',
  onAdministrationChange,
  administrations = [],
  showAdministrationFilter = false,
  branchValue = '',
  onBranchChange,
  branches = [],
  showBranchFilter = false,
}: DashboardPeriodFilterProps) {
  const selectedAdmin = administrations.find((a) => a.id === administrationValue)
  const adminName =
    selectedAdmin?.name_ar ||
    selectedAdmin?.name ||
    (administrationValue !== '' ? `#${administrationValue}` : '')

  const selectedBranch = branches.find((b) => b.id === branchValue)
  const branchName =
    selectedBranch?.name_ar ||
    selectedBranch?.name ||
    (branchValue !== '' ? `#${branchValue}` : '')

  const scopeLabel =
    administrationValue === '' && branchValue === ''
      ? showAdministrationFilter
        ? 'عرض: كل الشركة'
        : 'عرض: كل الفروع'
      : administrationValue !== '' && branchValue === ''
        ? `عرض: ${adminName} — كل الفروع`
        : administrationValue !== '' && branchValue !== ''
          ? `عرض: ${adminName} — ${branchName}`
          : `عرض: ${branchName}`

  const hasAdminSelect = Boolean(showAdministrationFilter && onAdministrationChange && administrations.length > 0)
  const hasBranchSelect = Boolean(showBranchFilter && onBranchChange)

  return (
    <div
      data-tour="dashboard-period-filter"
      className="mb-md flex flex-wrap items-center gap-md"
    >
      <div className="flex flex-wrap items-center gap-sm">
        <span className="text-xs font-medium text-on-surface-variant">الفترة:</span>
        <div className="flex flex-wrap gap-1 rounded-lg border border-outline-variant bg-surface-container-low p-0.5">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                value === opt.id
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {hasAdminSelect || hasBranchSelect ? (
        <div className="flex flex-wrap items-center gap-sm">
          <span className="text-xs font-medium text-on-surface-variant">نطاق العرض:</span>
          {hasAdminSelect && onAdministrationChange ? (
            <select
              id="dashboard-administration-filter"
              aria-label="الإدارة"
              value={administrationValue === '' ? '' : String(administrationValue)}
              onChange={(e) => onAdministrationChange(e.target.value ? Number(e.target.value) : '')}
              title="يصفّي إحصائيات لوحة التحكم حسب الإدارة بشكل مستقل عن الإدارة النشطة في الشريط العلوي"
              className="min-w-[9.5rem] rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs font-medium text-on-surface"
            >
              <option value="">كل الإدارات</option>
              {administrations.map((admin) => (
                <option key={admin.id} value={admin.id}>
                  {admin.name_ar || admin.name}
                </option>
              ))}
            </select>
          ) : null}

          {hasBranchSelect && onBranchChange ? (
            <select
              id="dashboard-branch-filter"
              aria-label="الفرع"
              value={branchValue === '' ? '' : String(branchValue)}
              onChange={(e) => onBranchChange(e.target.value ? Number(e.target.value) : '')}
              title="يصفّي إحصائيات لوحة التحكم فقط بشكل مستقل عن فرع العمل النشط في الشريط العلوي"
              className="min-w-[10rem] rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-1.5 text-xs font-medium text-on-surface"
            >
              <option value="">{administrationValue !== '' ? 'كل فروع الإدارة' : 'كل الفروع'}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name_ar || branch.name}
                </option>
              ))}
            </select>
          ) : null}

          <span
            title="نطاق عرض إحصائيات لوحة التحكم — يصفّي بيانات اللوحة بشكل مستقل عن فرع العمل النشط في الشريط العلوي"
            className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant"
          >
            {scopeLabel}
          </span>
        </div>
      ) : null}
    </div>
  )
}

export function salesLabelForPeriod(period: DashboardPeriod): string {
  switch (period) {
    case 'day':
      return 'مبيعات اليوم'
    case 'week':
      return 'مبيعات الأسبوع'
    case 'month':
      return 'مبيعات الشهر'
    case 'year':
      return 'مبيعات السنة'
    case 'all':
      return 'إجمالي المبيعات'
  }
}

export function invoicesLabelForPeriod(period: DashboardPeriod): string {
  switch (period) {
    case 'day':
      return 'عقود اليوم'
    case 'week':
      return 'عقود الأسبوع'
    case 'month':
      return 'عقود الشهر'
    case 'year':
      return 'عقود السنة'
    case 'all':
      return 'إجمالي العقود'
  }
}

export function recentInvoicesTitleForPeriod(period: DashboardPeriod): string {
  switch (period) {
    case 'day':
      return 'آخر عقود اليوم'
    case 'week':
      return 'آخر عقود الأسبوع'
    case 'month':
      return 'آخر عقود الشهر'
    case 'year':
      return 'آخر عقود السنة'
    case 'all':
      return 'آخر العقود'
  }
}

export function recentInvoicesEmptyForPeriod(period: DashboardPeriod): string {
  return period === 'all' ? 'لا توجد عقود' : 'لا توجد عقود خلال هذه الفترة'
}
