import { AppDatePicker } from '../../../components/AppDatePicker'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { PaginatedResponse, Promotion, PromotionStats, Service } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { EntityRowActions } from '../../../components/crud/EntityRowActions'
import { Modal } from '../../../components/Modal'
import { SalesPageShell } from '../../../components/SalesPageShell'
import { StatusBadge } from '../../../components/StatusBadge'
import { ToastBanner } from '../../../components/ToastBanner'
import { userCanCrud } from '../../../lib/access'
import { getEntityCrudConfig } from '../../../lib/crud/entityCrudRegistry'
import { useAuthStore } from '../../../stores/authStore'
import { NumericInput } from '../../../components/ui/NumericInput'

const inputClass = 'w-full rounded-lg border border-outline-variant px-sm py-2 text-sm'

const emptyForm = {
  name_ar: '',
  promotion_type: 'cash_or_installment',
  discount_value: '',
  required_installations: '',
  reward_service_ids: [] as number[],
  includes_subscription_renewal: false,
  gift_name: '',
  start_date: '',
  end_date: '',
  is_active: true,
}

function typeLabel(type: string) {
  if (type === 'cash_or_installment') return 'فلوس / سداد قسط'
  if (type === 'free_service') return 'خدمة / تجديد'
  if (type === 'gift') return 'هدية'
  return 'عرض سابق'
}

function promotionToForm(promotion: Promotion) {
  return {
    name_ar: promotion.name_ar ?? '',
    promotion_type: ['cash_or_installment', 'free_service', 'gift'].includes(promotion.promotion_type)
      ? promotion.promotion_type
      : 'cash_or_installment',
    discount_value: String(promotion.discount_value ?? ''),
    required_installations: promotion.required_installations != null ? String(promotion.required_installations) : '',
    reward_service_ids: promotion.reward_service_ids ?? [],
    includes_subscription_renewal: Boolean(promotion.includes_subscription_renewal),
    gift_name: promotion.gift_name ?? '',
    start_date: promotion.start_date?.slice(0, 10) ?? '',
    end_date: promotion.end_date?.slice(0, 10) ?? '',
    is_active: promotion.is_active ?? true,
  }
}

function PromotionStatsBlock({ id }: { id: number }) {
  const statsQuery = useQuery({
    queryKey: ['pricing', 'promotions', id, 'stats'],
    queryFn: async () => (await api.get<PromotionStats>(`/pricing/promotions/${id}/stats`)).data,
  })
  const stats = statsQuery.data
  if (!stats) return <span className="text-xs text-on-surface-variant">...</span>
  return (
    <div className="text-xs leading-5">
      <div>تركيبات: {stats.completed_installations} · عملاء: {stats.customers_count} · موظفون: {stats.employees_count}</div>
      {stats.by_employee.map((row) => (
        <div key={`${row.user_id ?? 'none'}-${row.user_name}`}>{row.user_name}: {row.customers}</div>
      ))}
    </div>
  )
}

export function PromotionsPage() {
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const canAdd = userCanCrud(user, 'promotions', 'add')
  const crudConfig = getEntityCrudConfig('promotions')
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [toast, setToast] = useState('')

  const promotionsQuery = useQuery({
    queryKey: ['pricing', 'promotions'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Promotion>>('/pricing/promotions', {
        params: { per_page: 100 },
      })
      return data.data ?? []
    },
  })

  const servicesQuery = useQuery({
    queryKey: ['services', 'promotion-form'],
    queryFn: async () => {
      const { data } = await api.get<PaginatedResponse<Service>>('/services', { params: { per_page: 100 } })
      return data.data ?? []
    },
    enabled: modalOpen && form.promotion_type === 'free_service',
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name_ar: form.name_ar,
        promotion_type: form.promotion_type,
        discount_value: form.promotion_type === 'cash_or_installment' ? Number(form.discount_value || 0) : 0,
        required_installations: form.promotion_type === 'cash_or_installment' ? null : Number(form.required_installations || 0),
        reward_service_ids: form.promotion_type === 'free_service' ? form.reward_service_ids : [],
        includes_subscription_renewal: form.promotion_type === 'free_service' && form.includes_subscription_renewal,
        gift_name: form.promotion_type === 'gift' ? form.gift_name : null,
        start_date: form.start_date,
        end_date: form.end_date,
        is_active: form.is_active,
      }
      if (editId) {
        const { data } = await api.put<Promotion>(`/pricing/promotions/${editId}`, payload)
        return data
      }
      const { data } = await api.post<Promotion>('/pricing/promotions', payload)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pricing', 'promotions'] })
      queryClient.invalidateQueries({ queryKey: ['pricing', 'promotions', 'active-rewards'] })
      setModalOpen(false)
      setEditId(null)
      setForm(emptyForm)
      setToast(editId ? 'تم تحديث العرض' : 'تم إنشاء العرض')
    },
    onError: (err) => setToast(getErrorMessage(err)),
  })

  const openCreate = () => {
    setEditId(null)
    setForm(emptyForm)
    setModalOpen(true)
  }

  const openEdit = (promotion: Promotion) => {
    setEditId(promotion.id)
    setForm(promotionToForm(promotion))
    setModalOpen(true)
  }

  const closeModal = () => {
    setModalOpen(false)
    setEditId(null)
    setForm(emptyForm)
  }

  return (
    <SalesPageShell
      title="العروض الترويجية"
      subtitle="مكافآت العميل الذي يرشّح تركيبات جديدة"
      actions={
        canAdd ? (
          <button
            type="button"
            onClick={openCreate}
            className="rounded-lg bg-primary px-md py-sm text-sm font-medium text-on-primary"
          >
            عرض جديد
          </button>
        ) : undefined
      }
    >
      {toast && (
        <div className="mb-md">
          <ToastBanner message={toast} onDismiss={() => setToast('')} />
        </div>
      )}

      <AsyncState
        isLoading={promotionsQuery.isLoading}
        isError={promotionsQuery.isError}
        error={promotionsQuery.error}
      >
        <DataTable<Promotion & Record<string, unknown>>
          data={(promotionsQuery.data ?? []) as (Promotion & Record<string, unknown>)[]}
          keyExtractor={(row) => row.id}
          pageSize={15}
          emptyMessage="لا عروض"
          columns={[
            { key: 'name_ar', header: 'العرض' },
            { key: 'promotion_type', header: 'النوع', render: (row) => typeLabel(row.promotion_type) },
            {
              key: 'discount_value',
              header: 'المكافأة',
              render: (row) =>
                row.promotion_type === 'cash_or_installment'
                  ? `${Number(row.discount_value).toLocaleString('ar-EG', { numberingSystem: 'latn' })} ج.م`
                  : row.promotion_type === 'gift'
                    ? row.gift_name || '—'
                    : row.includes_subscription_renewal
                      ? 'تجديد اشتراك'
                      : 'خدمة',
            },
            {
              key: 'required_installations',
              header: 'التركيبات',
              render: (row) => (row.required_installations ? String(row.required_installations) : '1'),
            },
            { key: 'start_date', header: 'من', render: (row) => String(row.start_date).slice(0, 10) },
            { key: 'end_date', header: 'إلى', render: (row) => String(row.end_date).slice(0, 10) },
            {
              key: 'stats',
              header: 'الإحصاء',
              render: (row) => <PromotionStatsBlock id={row.id} />,
            },
            {
              key: 'is_active',
              header: 'الحالة',
              render: (row) => (
                <StatusBadge
                  status={row.is_active ? 'active' : 'inactive'}
                  label={row.is_active ? 'نشط' : 'متوقف'}
                />
              ),
            },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <EntityRowActions
                  row={row}
                  config={crudConfig}
                  queryKeys={[['pricing', 'promotions']]}
                  onEdit={openEdit}
                  showView={false}
                />
              ),
            },
          ]}
        />
      </AsyncState>

      <Modal open={modalOpen} onClose={closeModal} title={editId ? 'تعديل عرض' : 'عرض ترويجي جديد'}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveMutation.mutate()
          }}
          className="grid gap-sm sm:grid-cols-2"
        >
          <input
            placeholder="اسم العرض"
            value={form.name_ar}
            onChange={(e) => setForm({ ...form, name_ar: e.target.value })}
            required
            className={`${inputClass} sm:col-span-2`}
          />
          <select
            value={form.promotion_type}
            onChange={(e) => setForm({ ...form, promotion_type: e.target.value })}
            className={inputClass}
          >
            <option value="cash_or_installment">عرض فلوس / سداد قسط</option>
            <option value="free_service">عرض خدمة / تجديد اشتراك</option>
            <option value="gift">عرض هدية</option>
          </select>
          {form.promotion_type === 'cash_or_installment' ? (
            <NumericInput
              type="number"
              placeholder="مبلغ المكافأة"
              value={form.discount_value}
              onChange={(e) => setForm({ ...form, discount_value: e.target.value })}
              required
              className={inputClass}
            />
          ) : (
            <NumericInput
              type="number"
              placeholder="عدد التركيبات المطلوب"
              value={form.required_installations}
              onChange={(e) => setForm({ ...form, required_installations: e.target.value })}
              required
              className={inputClass}
            />
          )}
          {form.promotion_type === 'free_service' && (
            <div className="space-y-xs sm:col-span-2">
              <p className="text-sm">الخدمة / الباقة المجانية</p>
              <div className="max-h-36 space-y-xs overflow-y-auto rounded-lg border border-outline-variant p-sm">
                {(servicesQuery.data ?? []).map((service) => (
                  <label key={service.id} className="flex items-center gap-sm text-sm">
                    <input
                      type="checkbox"
                      checked={form.reward_service_ids.includes(service.id)}
                      onChange={(e) => {
                        const ids = e.target.checked
                          ? [...form.reward_service_ids, service.id]
                          : form.reward_service_ids.filter((id) => id !== service.id)
                        setForm({ ...form, reward_service_ids: ids })
                      }}
                    />
                    {service.name_ar || service.name}
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-sm text-sm">
                <input
                  type="checkbox"
                  checked={form.includes_subscription_renewal}
                  onChange={(e) => setForm({ ...form, includes_subscription_renewal: e.target.checked })}
                />
                تجديد اشتراك مجاني
              </label>
            </div>
          )}
          {form.promotion_type === 'gift' && (
            <input
              placeholder="وصف / اسم الهدية"
              value={form.gift_name}
              onChange={(e) => setForm({ ...form, gift_name: e.target.value })}
              required
              className={`${inputClass} sm:col-span-2`}
            />
          )}
          <AppDatePicker value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e })} required className={inputClass} />
          <AppDatePicker value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e })} required className={inputClass} />
          <label className="flex items-center gap-sm text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            نشط
          </label>
          <div className="flex gap-sm sm:col-span-2">
            <button type="submit" disabled={saveMutation.isPending} className="rounded-lg bg-primary px-md py-sm text-sm text-on-primary">
              حفظ
            </button>
            <button type="button" onClick={closeModal} className="rounded-lg border px-md py-sm text-sm">
              إلغاء
            </button>
          </div>
        </form>
      </Modal>
    </SalesPageShell>
  )
}
