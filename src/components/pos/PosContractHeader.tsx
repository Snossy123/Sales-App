import { AppDatePicker } from '../AppDatePicker'
import { cairoTodayYmd } from '../../lib/format'
import type { Branch, Customer, Distributor, SalesRep } from '../../api/types'
import { getMissingCustomerFields, isReferralCustomer } from '../../lib/customerForm'
import { distributorLabel } from '../../lib/sales'
import { Icon } from '../Icon'
import { SearchableSelect } from '../SearchableSelect'
import { PosSectionCard } from './PosSectionCard'
import { posInputClass, posLabelClass, posRequiredWrap, posSourceToggle } from './posFormStyles'

export type TransactionSource = 'branch' | 'distributor' | 'sales'

export interface PosContractHeaderProps {
  transactionSource: TransactionSource
  onTransactionSourceChange: (source: TransactionSource) => void
  selectedBranch: Branch | null
  onBranchChange: (branch: Branch | null) => void
  onBranchSearchChange: (q: string) => void
  filteredBranches: Branch[]
  branchesLoading: boolean
  selectedDistributor: Distributor | null
  onDistributorChange: (distributor: Distributor | null) => void
  onDistributorSearchChange: (q: string) => void
  distributors: Distributor[]
  distributorsLoading: boolean
  selectedSalesRep: SalesRep | null
  onSalesRepChange: (rep: SalesRep | null) => void
  onSalesRepSearchChange: (q: string) => void
  salesReps: SalesRep[]
  salesRepsLoading: boolean
  selectedCustomer: Customer | null
  onCustomerChange: (customer: Customer | null) => void
  onCustomerSearchChange: (q: string) => void
  customers: Customer[]
  customersLoading: boolean
  contractDate: string
  onContractDateChange: (date: string) => void
  customerLabel?: string
  sectionNumber?: number
  submitAttempted?: boolean
  customerLocked?: boolean
  onAddCustomer?: () => void
  onEditCustomer?: () => void
}

export function PosContractHeader({
  transactionSource,
  onTransactionSourceChange,
  selectedBranch,
  onBranchChange,
  onBranchSearchChange,
  filteredBranches,
  branchesLoading,
  selectedDistributor,
  onDistributorChange,
  onDistributorSearchChange,
  distributors,
  distributorsLoading,
  selectedSalesRep,
  onSalesRepChange,
  onSalesRepSearchChange,
  salesReps,
  salesRepsLoading,
  selectedCustomer,
  onCustomerChange,
  onCustomerSearchChange,
  customers,
  customersLoading,
  contractDate,
  onContractDateChange,
  customerLabel = 'العميل',
  sectionNumber = 1,
  submitAttempted = false,
  customerLocked = false,
  onAddCustomer,
  onEditCustomer,
}: PosContractHeaderProps) {
  const missingFields = selectedCustomer ? getMissingCustomerFields(selectedCustomer) : []
  const isReferral = isReferralCustomer(selectedCustomer)
  const sourceToggleOptions = [
    { id: 'branch' as const, label: 'فرع' },
    { id: 'sales' as const, label: 'موظف' },
    { id: 'distributor' as const, label: 'موزع' },
  ]

  const sourceReady =
    transactionSource === 'branch'
      ? Boolean(selectedBranch)
      : transactionSource === 'distributor'
        ? Boolean(selectedDistributor)
        : Boolean(selectedSalesRep)

  const customerError = submitAttempted && !selectedCustomer
  const sourceError = submitAttempted && !sourceReady

  return (
    <PosSectionCard
      number={sectionNumber}
      title="بيانات التعاقد"
      subtitle={
        customerLocked
          ? 'حدّد مصدر التعاقد وتاريخ التسجيل'
          : 'اختر مصدر التعاقد والعميل وتاريخ التسجيل'
      }
      contentClassName="p-sm sm:p-md"
      highlighted={(!customerLocked && customerError) || sourceError}
    >
      <div
        className={`grid grid-cols-1 gap-md sm:grid-cols-2 ${
          customerLocked ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
        }`}
      >
        {!customerLocked && (
          <div className={posRequiredWrap(customerError)}>
            <SearchableSelect
              data-tour="pos-customer"
              label={customerLabel}
              options={customers}
              value={selectedCustomer}
              onChange={onCustomerChange}
              onSearchChange={onCustomerSearchChange}
              getOptionValue={(c) => c.id}
              getOptionLabel={(c) => `${c.name} — ${c.phone}`}
              placeholder="ابحث بالاسم أو الموبايل..."
              loading={customersLoading}
              emptyMessage="لا يوجد عميل مطابق"
              hasError={customerError}
            />
            <div className="mt-xs flex flex-wrap items-center gap-x-md gap-y-1">
              {onAddCustomer ? (
                <button
                  type="button"
                  data-tour="pos-customer-add"
                  onClick={onAddCustomer}
                  className="text-xs font-bold text-primary hover:underline"
                >
                  إضافة عميل
                </button>
              ) : null}
              {selectedCustomer && onEditCustomer ? (
                <button
                  type="button"
                  onClick={onEditCustomer}
                  className="inline-flex items-center gap-1 text-xs font-bold text-secondary hover:underline"
                >
                  <Icon name="edit" size={13} />
                  {missingFields.length > 0 ? 'إكمال بيانات العميل' : 'تعديل بيانات العميل'}
                </button>
              ) : null}
            </div>
            {selectedCustomer && missingFields.length > 0 && (
              <div
                role="alert"
                className="mt-xs rounded-lg border border-amber-500/50 bg-amber-50 p-2 text-xs text-amber-950"
              >
                <p className="font-bold">
                  {isReferral ? 'بيانات عميل الترشيح ناقصة:' : 'بيانات العميل غير مكتملة:'}{' '}
                  {missingFields.map((m) => m.label).join('، ')}
                </p>
                {onEditCustomer && (
                  <button
                    type="button"
                    data-tour="pos-customer-complete"
                    onClick={onEditCustomer}
                    className="mt-1 inline-flex items-center gap-1 rounded bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                  >
                    <Icon name="edit" size={13} />
                    إكمال البيانات الآن
                  </button>
                )}
              </div>
            )}
            {customerError && (
              <p className="mt-xs text-xs text-error">
                {customerLabel === 'العميل' ? 'يجب اختيار العميل' : `يجب اختيار ${customerLabel}`}
              </p>
            )}
            {selectedCustomer?.sales_user && (
              <p className="mt-xs text-[13px] leading-snug text-secondary">
                تابع لموظف مبيعات: {selectedCustomer.sales_user.name}
              </p>
            )}
            {selectedCustomer?.distributor && (
              <p className="mt-xs text-[13px] leading-snug text-secondary">
                موزّع مرشح: {distributorLabel(selectedCustomer.distributor)}
              </p>
            )}
            {selectedCustomer?.branch && (
              <p className="mt-xs text-[13px] leading-snug text-secondary">
                تابع للفرع: {selectedCustomer.branch.name_ar || selectedCustomer.branch.name}
              </p>
            )}
          </div>
        )}

        {sourceToggleOptions.length > 0 && (
          <div data-tour="pos-source-type">
            <label className={posLabelClass}>مصدر التعاقد</label>
            <div className="flex gap-xs">
              {sourceToggleOptions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTransactionSourceChange(item.id)}
                  className={posSourceToggle(transactionSource === item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div data-tour="pos-source-party" className={posRequiredWrap(sourceError)}>
          {transactionSource === 'sales' ? (
            <>
              <SearchableSelect
                data-tour="pos-source"
                label="موظف المبيعات"
                options={salesReps}
                value={selectedSalesRep}
                onChange={onSalesRepChange}
                onSearchChange={onSalesRepSearchChange}
                getOptionValue={(r) => r.id}
                getOptionLabel={(r) => r.name}
                placeholder="ابحث باسم الموظف..."
                loading={salesRepsLoading}
                emptyMessage="لا يوجد موظف مطابق"
                hasError={sourceError}
              />
              {sourceError && (
                <p className="mt-xs text-xs text-error">يجب اختيار موظف المبيعات</p>
              )}
            </>
          ) : transactionSource === 'branch' ? (
            <div data-tour="pos-branch">
              <SearchableSelect
                data-tour="pos-source"
                label="الفرع"
                options={filteredBranches}
                value={selectedBranch}
                onChange={onBranchChange}
                onSearchChange={onBranchSearchChange}
                getOptionValue={(b) => b.id}
                getOptionLabel={(b) => b.name_ar || b.name}
                placeholder="ابحث باسم الفرع..."
                loading={branchesLoading}
                emptyMessage="لا يوجد فرع مطابق"
                hasError={sourceError}
              />
              {sourceError && <p className="mt-xs text-xs text-error">يجب اختيار الفرع</p>}
            </div>
          ) : transactionSource === 'distributor' ? (
            <>
              <SearchableSelect
                data-tour="pos-source"
                label="الموزع"
                options={distributors}
                value={selectedDistributor}
                onChange={onDistributorChange}
                onSearchChange={onDistributorSearchChange}
                getOptionValue={(d) => d.id}
                getOptionLabel={(d) =>
                  `${d.code} — ${distributorLabel(d)}${d.phone ? ` — ${d.phone}` : ''}`
                }
                placeholder="ابحث بالكود أو الاسم..."
                loading={distributorsLoading}
                emptyMessage="لا يوجد موزع مطابق"
                hasError={sourceError}
              />
              {sourceError && <p className="mt-xs text-xs text-error">يجب اختيار الموزع</p>}
            </>
          ) : null}
        </div>

        <div data-tour="pos-contract-date">
          <label className={posLabelClass}>تاريخ التعاقد</label>
          <div className="relative">
            <AppDatePicker
              value={contractDate}
              max={cairoTodayYmd()}
              onChange={(e) => onContractDateChange(e)}
              className={`${posInputClass} pe-9`}
            />
            <span className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 text-on-surface-variant">
              <Icon name="calendar_today" size={18} />
            </span>
          </div>
        </div>
      </div>
    </PosSectionCard>
  )
}
