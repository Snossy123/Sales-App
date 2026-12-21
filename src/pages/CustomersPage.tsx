import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { Customer } from '../api/types'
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
import { type ApiPaginated, customerStatusOptions, paginatedMeta } from '../lib/sales'
import { userCanCrud } from '../lib/access'
import { displayAddress, displayNationalId, displayPhone } from '../lib/pii'
import { getUserDataScope, mergeCustomerListParams } from '../lib/dataScope'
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
  const listScopeKey = getUserDataScope(user) === 'organization' ? 'all' : (user?.administration_id ?? 'all')
  const canCreate = userCanCrud(user, 'customers', 'add')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const debouncedSearch = useDebouncedValue(search, 300)
  const crudConfig = getEntityCrudConfig('customers')

  const query = useQuery({
    queryKey: ['customers', debouncedSearch, statusFilter, listScopeKey, page],
    queryFn: async () => {
      const params = mergeCustomerListParams(user, {
        per_page: 25,
        page,
        include: 'guarantors',
      })
      const searchTerm = debouncedSearch.trim()
      if (searchTerm) {
        if (/^[\d+\s-]+$/.test(searchTerm)) {
          params['filter[phone]'] = searchTerm.replace(/\s/g, '')
        } else {
          params['filter[name]'] = searchTerm
        }
      }
      if (statusFilter) params['filter[status]'] = statusFilter

      const { data } = await api.get<ApiPaginated<Customer>>('/customers', { params })
      return data
    },
  })

  const meta = query.data ? paginatedMeta(query.data) : null
  const rows = query.data?.data ?? []
  const hasFilters = Boolean(search || statusFilter)

  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
    setPage(1)
  }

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
          selects={[
            {
              id: 'status',
              label: 'الحالة',
              value: statusFilter,
              onChange: (value) => {
                setStatusFilter(value)
                setPage(1)
              },
              options: customerStatusOptions.map((o) => ({ value: o.value, label: o.label })),
            },
          ]}
          showClear={hasFilters}
          onClear={clearFilters}
        />
      }
    >
      <AsyncState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
      >
        <p className="mb-sm text-xs text-on-surface-variant">
          البيانات الشخصية مخفية افتراضيًا في القائمة لحماية الخصوصية. لفتحها مع التسجيل في سجل التدقيق افتح ملف العميل واضغط «إظهار البيانات الشخصية».
        </p>
        <DataTable<Customer & Record<string, unknown>>
          data={rows as (Customer & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          emptyMessage={hasFilters ? 'لا يوجد عملاء مطابقون' : 'لا يوجد عملاء'}
          columns={[
            {
              key: 'name',
              header: 'الاسم',
              render: (row) => (
                <Link
                  to={`/customers/${row.id}`}
                  className="inline-flex min-w-0 items-center gap-sm font-medium text-primary hover:underline"
                >
                  <ProfileAvatar
                    name={row.name}
                    photoUrl={row.profile_photo_url}
                    variant="customer"
                    size="sm"
                  />
                  <span className="truncate">{row.name}</span>
                </Link>
              ),
            },
            {
              key: 'phones',
              header: 'للتواصل',
              render: (row) => {
                const phones = customerAllPhoneNumbers(row)
                if (phones.length === 0) return '—'
                return (
                  <div className="flex flex-col gap-0.5 text-xs tabular-nums" dir="ltr">
                    {phones.map((phone) => (
                      <span key={phone} className="text-on-surface">
                        {displayPhone(phone, false)}
                      </span>
                    ))}
                  </div>
                )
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
              render: (row) => (
                <span className="line-clamp-2 max-w-[14rem] text-on-surface-variant">
                  {displayAddress(row.address, false)}
                </span>
              ),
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
