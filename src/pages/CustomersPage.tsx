import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Administration, Branch, Customer, PaginatedResponse } from '../api/types'
import { ActiveFilterChips, type FilterChipItem } from '../components/ActiveFilterChips'
import { AsyncState } from '../components/AsyncState'
import { DataTable } from '../components/DataTable'
import { FilterBar } from '../components/FilterBar'
import { Icon } from '../components/Icon'
import { Pagination } from '../components/Pagination'
import { ProfileAvatar } from '../components/ProfileAvatar'
import { SalesPageShell } from '../components/SalesPageShell'
import { StatusBadge } from '../components/StatusBadge'
import { EntityRowActions } from '../components/crud/EntityRowActions'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { getEntityCrudConfig } from '../lib/crud/entityCrudRegistry'
import { formatNumber } from '../lib/format'
import { type ApiPaginated, customerStatusOptions, paginatedMeta } from '../lib/sales'
import { userCanCrud } from '../lib/access'
import { displayAddress, displayNationalId, displayPhone } from '../lib/pii'
import { getUserDataScope, mergeCustomerListParams } from '../lib/dataScope'
import {
  parseMultiIntParam,
  parseMultiParam,
  serializeMultiParam,
  setMultiParam,
} from '../lib/multiSelectQuery'
import { useAuthStore } from '../stores/authStore'
import { customerAllPhoneNumbers } from '../lib/customerForm'
import { downloadAuthenticatedCsv, confirmCsvExport } from '../lib/listExport'

function customerGuarantorLabel(customer: Customer): string {
  const guarantor = customer.guarantors?.[0]
  if (!guarantor?.name?.trim()) return 'بدون ضامن'
  return guarantor.name
}

export function CustomersPage() {
  const user = useAuthStore((s) => s.user)
  const [searchParams, setSearchParams] = useSearchParams()
  const listScopeKey = getUserDataScope(user) === 'organization' ? 'all' : (user?.administration_id ?? 'all')
  const canCreate = userCanCrud(user, 'customers', 'add')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search, 300)
  const crudConfig = getEntityCrudConfig('customers')

  const selectedStatuses = useMemo(
    () => parseMultiParam(searchParams, 'status'),
    [searchParams],
  )
  const selectedDeptIds = useMemo(
    () => parseMultiIntParam(searchParams, 'department', ['administration_id']),
    [searchParams],
  )
  const selectedBranchIds = useMemo(
    () => parseMultiIntParam(searchParams, 'branch', ['branch_id']),
    [searchParams],
  )

  const departmentsQuery = useQuery({
    queryKey: ['administrations', 'customers-filter'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Administration>>('/administrations', {
        params: { per_page: 100 },
      })
      return data.data
    },
  })

  const branchesQuery = useQuery({
    queryKey: ['branches', 'customers-filter'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Branch>>('/branches', {
        params: { per_page: 200 },
      })
      return data.data
    },
  })

  const statusFilter = serializeMultiParam(selectedStatuses)
  const deptFilter = serializeMultiParam(selectedDeptIds)
  const branchFilter = serializeMultiParam(selectedBranchIds)

  const query = useQuery({
    queryKey: ['customers', debouncedSearch, statusFilter, deptFilter, branchFilter, listScopeKey, page],
    queryFn: async () => {
      const base = mergeCustomerListParams(user, {
        per_page: 25,
        page,
        include: 'guarantors',
      })
      if (deptFilter) base['filter[administration_id]'] = deptFilter
      if (branchFilter) base['filter[branch_id]'] = branchFilter
      const searchTerm = debouncedSearch.trim()
      if (searchTerm) {
        if (/^[\d+\s-]+$/.test(searchTerm)) {
          base['filter[phone]'] = searchTerm.replace(/\s/g, '')
        } else {
          base['filter[name]'] = searchTerm
        }
      }
      if (statusFilter) base['filter[status]'] = statusFilter

      const { data } = await api.get<ApiPaginated<Customer>>('/customers', { params: base })
      return data
    },
  })

  const meta = query.data ? paginatedMeta(query.data) : null
  const rows = query.data?.data ?? []
  const hasFilters = Boolean(search || selectedStatuses.length || selectedDeptIds.length || selectedBranchIds.length)

  const clearFilters = () => {
    setSearch('')
    setSearchParams(new URLSearchParams(), { replace: true })
    setPage(1)
  }

  const chips = useMemo<FilterChipItem[]>(() => {
    const items: FilterChipItem[] = []
    for (const s of selectedStatuses) {
      const opt = customerStatusOptions.find((o) => o.value === s)
      items.push({
        key: `status-${s}`,
        label: `الحالة: ${opt?.label ?? s}`,
        onRemove: () => {
          setSearchParams((p) => setMultiParam(p, 'status', selectedStatuses.filter((v) => v !== s)), { replace: true })
          setPage(1)
        },
      })
    }
    for (const id of selectedDeptIds) {
      const d = departmentsQuery.data?.find((x) => x.id === id)
      items.push({
        key: `dept-${id}`,
        label: `إدارة: ${d?.name_ar || d?.name || `#${id}`}`,
        onRemove: () => {
          setSearchParams((p) => setMultiParam(p, 'department', selectedDeptIds.filter((v) => v !== id), ['administration_id']), { replace: true })
          setPage(1)
        },
      })
    }
    for (const id of selectedBranchIds) {
      const b = branchesQuery.data?.find((x) => x.id === id)
      items.push({
        key: `branch-${id}`,
        label: `فرع: ${b?.name_ar || b?.name || `#${id}`}`,
        onRemove: () => {
          setSearchParams((p) => setMultiParam(p, 'branch', selectedBranchIds.filter((v) => v !== id), ['branch_id']), { replace: true })
          setPage(1)
        },
      })
    }
    return items
  }, [selectedStatuses, selectedDeptIds, selectedBranchIds, departmentsQuery.data, branchesQuery.data, setSearchParams])

  const scopeLabel =
    selectedBranchIds.length > 0
      ? selectedBranchIds.map((id) => branchesQuery.data?.find((b) => b.id === id)?.name_ar ?? `#${id}`).join('، ')
      : selectedDeptIds.length > 0
        ? selectedDeptIds.map((id) => departmentsQuery.data?.find((d) => d.id === id)?.name_ar ?? `#${id}`).join('، ')
        : getUserDataScope(user) === 'organization'
          ? 'كل الإدارات والفروع'
          : 'نطاق الإدارة'

  return (
    <SalesPageShell
      title="العملاء"
      subtitle="إدارة بيانات العملاء والبحث السريع"
      actions={
        <>
          <button
            type="button"
            className="flex items-center gap-xs rounded-lg border border-outline-variant px-md py-sm text-sm font-medium"
            onClick={() => {
              if (!confirmCsvExport('العملاء', meta?.total)) return
              const params: Record<string, string> = {}
              const searchTerm = debouncedSearch.trim()
              if (searchTerm) {
                if (/^[\d+\s-]+$/.test(searchTerm)) params['filter[phone]'] = searchTerm.replace(/\s/g, '')
                else params['filter[name]'] = searchTerm
              }
              if (statusFilter) params['filter[status]'] = statusFilter
              if (deptFilter) params['filter[administration_id]'] = deptFilter
              if (branchFilter) params['filter[branch_id]'] = branchFilter
              void downloadAuthenticatedCsv('/customers/export', `customers-${new Date().toISOString().slice(0, 10)}.csv`, params)
            }}
          >
            تصدير CSV
          </button>
          {canCreate ? (
            <Link
              to="/customers/add"
              className="flex items-center gap-xs rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
            >
              <Icon name="person_add" size={18} />
              عميل جديد
            </Link>
          ) : null}
        </>
      }
      filters={
        <FilterBar
          search={search}
          onSearchChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          searchPlaceholder="بحث بالاسم أو الهاتف..."
          multiSelects={[
            {
              id: 'customer-statuses',
              label: 'الحالة',
              values: selectedStatuses,
              onChange: (vals) => {
                setSearchParams((p) => setMultiParam(p, 'status', vals), { replace: true })
                setPage(1)
              },
              emptyLabel: 'كل الحالات',
              countNoun: 'حالات',
              options: customerStatusOptions.filter((o) => o.value).map((o) => ({ value: o.value, label: o.label })),
            },
            {
              id: 'customer-departments',
              label: 'الإدارات',
              values: selectedDeptIds.map(String),
              onChange: (vals) => {
                setSearchParams((p) => setMultiParam(p, 'department', vals, ['administration_id']), { replace: true })
                setPage(1)
              },
              emptyLabel: 'كل الإدارات',
              countNoun: 'إدارات',
              options: (departmentsQuery.data ?? []).map((d) => ({ value: String(d.id), label: d.name_ar || d.name })),
            },
            {
              id: 'customer-branches',
              label: 'الفروع',
              values: selectedBranchIds.map(String),
              onChange: (vals) => {
                setSearchParams((p) => setMultiParam(p, 'branch', vals, ['branch_id']), { replace: true })
                setPage(1)
              },
              emptyLabel: 'كل الفروع',
              countNoun: 'فروع',
              options: (branchesQuery.data ?? []).map((b) => ({ value: String(b.id), label: b.name_ar || b.name })),
            },
          ]}
          showClear={hasFilters}
          onClear={clearFilters}
        />
      }
    >
      {!query.isLoading && meta && (
        <ActiveFilterChips
          totalLabel="إجمالي العملاء"
          totalValue={formatNumber(meta.total)}
          scopeLabel={scopeLabel}
          chips={chips}
          onClearAll={clearFilters}
        />
      )}

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <DataTable<Customer & Record<string, unknown>>
          data={rows as (Customer & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          emptyMessage={hasFilters ? 'لا توجد نتائج مطابقة' : 'لا يوجد عملاء بعد'}
          columns={[
            {
              key: 'name',
              header: 'العميل',
              render: (row) => (
                <Link
                  to={`/customers/${row.id}`}
                  className="flex items-center gap-sm font-medium text-primary hover:underline"
                >
                  <ProfileAvatar
                    name={row.name}
                    photoUrl={row.profile_photo_url}
                    variant="customer"
                    size="sm"
                  />
                  <span>{row.name}</span>
                </Link>
              ),
            },
            {
              key: 'phone',
              header: 'الهاتف',
              className: 'tabular-nums',
              render: (row) => {
                const phones = customerAllPhoneNumbers(row).map((p) => displayPhone(p, false))
                return phones.join(' · ') || '—'
              },
            },
            {
              key: 'national_id',
              header: 'الرقم القومي',
              className: 'tabular-nums',
              render: (row) => displayNationalId(row.national_id, false),
            },
            {
              key: 'address',
              header: 'العنوان',
              render: (row) => displayAddress(row.address, false),
            },
            {
              key: 'guarantor',
              header: 'الضامن',
              render: (row) => customerGuarantorLabel(row),
            },
            {
              key: 'status',
              header: 'الحالة',
              render: (row) => <StatusBadge status={row.status} />,
            },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <EntityRowActions
                  row={row}
                  config={crudConfig}
                  queryKeys={[['customers']]}
                />
              ),
            },
          ]}
        />
        {meta && (
          <Pagination
            currentPage={meta.current_page}
            lastPage={meta.last_page}
            total={meta.total}
            onPageChange={setPage}
          />
        )}
      </AsyncState>
    </SalesPageShell>
  )
}
