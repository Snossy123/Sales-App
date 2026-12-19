import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { FilterBar } from '../../../components/FilterBar'
import { PageHeader } from '../../../components/PageHeader'
import { Pagination } from '../../../components/Pagination'
import { useState } from 'react'
import { userCanPerform } from '../../../lib/access'
import { useAuthStore } from '../../../stores/authStore'

interface TrashRow {
  type: string
  id: number
  label: string
  deleted_at?: string
  deleted_by?: string
  restore_only?: boolean
}

interface TrashResponse {
  data: TrashRow[]
  meta: { current_page: number; last_page: number; total: number }
  types: string[]
}

const typeLabels: Record<string, string> = {
  'installment-items': 'قسط',
  'installment-plans': 'خطة أقساط',
  customers: 'عميل',
  'collection-accounts': 'حساب تحويل',
  'sales-invoices': 'عقد / فاتورة',
  'referral-leads': 'ترشيح عميل',
  'expense-requests': 'طلب مصروف',
  'service-evaluation-questions': 'سؤال تقييم خدمة',
  'support-tasks': 'مهمة دعم',
}

export function TrashPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canRestore = userCanPerform(user, 'trash.restore')
  const canForceDelete = userCanPerform(user, 'trash.force_delete')
  const [typeFilter, setTypeFilter] = useState('')
  const [page, setPage] = useState(1)
  const [success, setSuccess] = useState('')

  function changeFilter(type: string) {
    setTypeFilter(type)
    setPage(1)
  }

  const trashQuery = useQuery({
    queryKey: ['trash', typeFilter, page],
    queryFn: async () => {
      const params: Record<string, string | number> = { page }
      if (typeFilter) params.type = typeFilter
      const { data } = await api.get<TrashResponse>('/trash', { params })
      return data
    },
  })

  function refreshAfterChange(message: string) {
    setSuccess(message)
    if (trashQuery.data?.data.length === 1 && page > 1) setPage(page - 1)
    return queryClient.invalidateQueries({ queryKey: ['trash'] })
  }

  const restoreMutation = useMutation({
    mutationFn: async ({ type, id }: { type: string; id: number }) => {
      await api.post(`/trash/${type}/${id}/restore`)
    },
    onMutate: () => { setSuccess(''); forceDeleteMutation.reset() },
    onSuccess: () => refreshAfterChange('تم استرجاع العنصر.'),
  })

  const forceDeleteMutation = useMutation({
    mutationFn: async ({ type, id }: { type: string; id: number }) => {
      await api.delete(`/trash/${type}/${id}/force`)
    },
    onMutate: () => { setSuccess(''); restoreMutation.reset() },
    onSuccess: () => refreshAfterChange('تم حذف العنصر نهائياً.'),
  })

  const error = restoreMutation.error ?? forceDeleteMutation.error

  return (
    <div>
      <PageHeader
        title="سلة المهملات"
        subtitle={canForceDelete
          ? 'استرجاع أو حذف نهائي للعناصر المحذوفة. الحذف النهائي لا يمكن التراجع عنه.'
          : 'استرجاع العناصر المحذوفة. الحذف النهائي يحتاج صلاحية خاصة (مدير النظام).'}
      />

      <FilterBar
        selects={[
          {
            id: 'type',
            label: 'النوع',
            value: typeFilter,
            onChange: changeFilter,
            options: [
              { value: '', label: 'الكل' },
              ...(trashQuery.data?.types ?? Object.keys(typeLabels)).map((value) => ({
                value,
                label: typeLabels[value] ?? value,
              })),
            ],
          },
        ]}
        showClear={Boolean(typeFilter)}
        onClear={() => changeFilter('')}
      />

      {error && <p role="alert" className="mb-sm text-sm text-error">{getErrorMessage(error)}</p>}
      <p role="status" className="text-sm text-secondary">{success}</p>

      <AsyncState isLoading={trashQuery.isLoading} isError={trashQuery.isError} error={trashQuery.error}>
        <DataTable<TrashRow>
          data={trashQuery.data?.data ?? []}
          keyExtractor={(r) => `${r.type}-${r.id}`}
          emptyMessage="لا توجد عناصر في السلة"
          columns={[
            { key: 'type', header: 'النوع', render: (r) => typeLabels[r.type] ?? r.type },
            { key: 'label', header: 'العنصر' },
            {
              key: 'deleted_at',
              header: 'تاريخ الحذف',
              render: (r) =>
                r.deleted_at ? new Date(r.deleted_at).toLocaleString('ar-EG', { numberingSystem: 'latn' }) : '—',
            },
            { key: 'deleted_by', header: 'حُذف بواسطة', render: (r) => r.deleted_by ?? '—' },
            {
              key: 'actions',
              header: '',
              render: (r) => (
                <div className="flex gap-2">
                  {canRestore ? (
                    <button
                      type="button"
                      onClick={() => restoreMutation.mutate({ type: r.type, id: r.id })}
                      disabled={restoreMutation.isPending}
                      className="text-sm text-secondary hover:underline"
                    >
                      استرجاع
                    </button>
                  ) : null}
                  {canForceDelete && !r.restore_only ? (
                    <button
                      type="button"
                      onClick={() => {
                        const typed = window.prompt('اكتب «حذف» لتأكيد الحذف النهائي. لا يمكن التراجع.')
                        if (typed === 'حذف') {
                          forceDeleteMutation.mutate({ type: r.type, id: r.id })
                        }
                      }}
                      disabled={forceDeleteMutation.isPending}
                      className="text-sm text-error hover:underline"
                    >
                      حذف نهائي
                    </button>
                  ) : null}
                  {!canRestore && !canForceDelete ? '—' : null}
                </div>
              ),
            },
          ]}
        />
        {trashQuery.data?.meta && (
          <Pagination
            currentPage={trashQuery.data.meta.current_page}
            lastPage={trashQuery.data.meta.last_page}
            total={trashQuery.data.meta.total}
            onPageChange={setPage}
          />
        )}
      </AsyncState>
    </div>
  )
}
