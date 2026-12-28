import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import { AsyncState } from '../../../components/AsyncState'
import { DataTable } from '../../../components/DataTable'
import { Modal } from '../../../components/Modal'
import { PageHeader } from '../../../components/PageHeader'
import { EntityRowActions } from '../../../components/crud/EntityRowActions'
import { getEntityCrudConfig } from '../../../lib/crud/entityCrudRegistry'
import {
  clearHelpAnalyticsEvents,
  getTourAnalyticsSummary,
  getUnknownIntentsSummary,
} from '../../../help/intentAnalytics'
import { getIntentByTourId } from '../../../help/intentRegistry'

interface FaqItemRow {
  id: number
  question_ar: string
  answer_ar: string
  keywords?: string
  sort_order?: number
  is_published?: boolean
}

const emptyForm = {
  question_ar: '',
  answer_ar: '',
  keywords: '',
  sort_order: 0,
  is_published: true,
}

export function AdminFaqPage() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<FaqItemRow | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'faq' | 'analytics'>('faq')
  const [analyticsTick, setAnalyticsTick] = useState(0)
  const crudConfig = getEntityCrudConfig('faqItems')

  const unknownSummary = activeTab === 'analytics' ? getUnknownIntentsSummary() : []
  const tourSummary = activeTab === 'analytics' ? getTourAnalyticsSummary() : []
  void analyticsTick

  const itemsQuery = useQuery({
    queryKey: ['admin', 'faq'],
    queryFn: async () => {
      const { data } = await api.get<{ items: FaqItemRow[] }>('/admin/faq')
      return data.items ?? []
    },
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        const { data } = await api.put(`/admin/faq-items/${editing.id}`, form)
        return data
      }
      const { data } = await api.post('/admin/faq-items', form)
      return data
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'faq'] })
      queryClient.invalidateQueries({ queryKey: ['faq'] })
      setOpen(false)
      setEditing(null)
      setForm(emptyForm)
    },
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setOpen(true)
  }

  const openEdit = (row: FaqItemRow) => {
    setEditing(row)
    setForm({
      question_ar: row.question_ar,
      answer_ar: row.answer_ar,
      keywords: row.keywords ?? '',
      sort_order: row.sort_order ?? 0,
      is_published: row.is_published ?? true,
    })
    setOpen(true)
  }

  return (
    <div>
      <PageHeader
        title="إدارة الأسئلة الشائعة"
        subtitle="إضافة وتعديل أسئلة المساعدة والشات بوت ومراجعة الأسئلة غير المفهومة"
        actions={
          activeTab === 'faq' ? (
            <button
              type="button"
              onClick={openCreate}
              className="rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary"
            >
              سؤال جديد
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                clearHelpAnalyticsEvents()
                setAnalyticsTick((t) => t + 1)
              }}
              className="rounded-lg border border-outline-variant bg-surface-container-low px-md py-sm text-sm font-semibold text-on-surface hover:bg-surface-container"
            >
              مسح السجل المحلي
            </button>
          )
        }
      />

      <div className="mb-md flex flex-wrap gap-2 border-b border-outline-variant pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('faq')}
          className={`rounded-lg px-md py-1.5 text-sm font-bold transition ${
            activeTab === 'faq'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
          }`}
        >
          الأسئلة الشائعة
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('analytics')
            setAnalyticsTick((t) => t + 1)
          }}
          className={`rounded-lg px-md py-1.5 text-sm font-bold transition ${
            activeTab === 'analytics'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
          }`}
        >
          الأسئلة غير المفهومة وتحليلات الجولات
        </button>
      </div>

      {activeTab === 'analytics' ? (
        <div className="space-y-lg" data-testid="admin-help-analytics">
          <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
            <h2 className="mb-xs text-sm font-bold text-on-surface">
              الأسئلة غير المفهومة أو الغامضة (بعد إخفاء البيانات الشخصية)
            </h2>
            <p className="mb-sm text-xs text-on-surface-variant">
              تُحفظ النصوص بعد إزالة أرقام الهواتف والرقم القومي والبريد الإلكتروني والأرقام الطويلة لتحسين المرادفات بأمان.
            </p>
            {unknownSummary.length === 0 ? (
              <p className="rounded-lg bg-surface-container-low p-md text-center text-sm text-on-surface-variant">
                لا توجد أسئلة غير مفهومة مسجلة محلياً حتى الآن.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-outline-variant text-xs text-on-surface-variant">
                    <tr>
                      <th className="px-sm py-2 text-start">الصياغة المنقّاة</th>
                      <th className="px-sm py-2 text-start">النوع</th>
                      <th className="px-sm py-2 text-start">التكرار</th>
                      <th className="px-sm py-2 text-start">آخر ظهور</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/50">
                    {unknownSummary.map((row) => (
                      <tr key={row.query}>
                        <td className="px-sm py-2 font-medium text-on-surface">{row.query}</td>
                        <td className="px-sm py-2 text-xs text-on-surface-variant">
                          {row.outcome === 'ambiguous' ? 'غامض' : 'غير معروف'}
                        </td>
                        <td className="px-sm py-2 tabular-nums">{row.count}</td>
                        <td className="px-sm py-2 text-xs tabular-nums text-on-surface-variant" dir="ltr">
                          {row.lastSeen.slice(0, 16).replace('T', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
            <h2 className="mb-sm text-sm font-bold text-on-surface">ملخص أداء الجولات التفاعلية</h2>
            {tourSummary.length === 0 ? (
              <p className="rounded-lg bg-surface-container-low p-md text-center text-sm text-on-surface-variant">
                لا توجد أحداث جولات مسجلة محلياً بعد.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-outline-variant text-xs text-on-surface-variant">
                    <tr>
                      <th className="px-sm py-2 text-start">المهمة / الجولة</th>
                      <th className="px-sm py-2 text-start">بدء</th>
                      <th className="px-sm py-2 text-start">إتمام</th>
                      <th className="px-sm py-2 text-start">إيقاف</th>
                      <th className="px-sm py-2 text-start">آخر خطوة توقف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/50">
                    {tourSummary.map((row) => {
                      const intent = getIntentByTourId(row.tourId)
                      return (
                        <tr key={row.tourId}>
                          <td className="px-sm py-2 font-medium text-on-surface">
                            {intent ? intent.titleAr : row.tourId}
                          </td>
                          <td className="px-sm py-2 tabular-nums">{row.started}</td>
                          <td className="px-sm py-2 tabular-nums text-emerald-700">{row.completed}</td>
                          <td className="px-sm py-2 tabular-nums text-amber-700">{row.cancelled}</td>
                          <td className="px-sm py-2 font-mono text-xs text-on-surface-variant" dir="ltr">
                            {row.lastStoppedStepId ?? '—'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
      <AsyncState isLoading={itemsQuery.isLoading} isError={itemsQuery.isError} error={itemsQuery.error}>
        <DataTable<FaqItemRow>
          data={itemsQuery.data ?? []}
          keyExtractor={(r) => r.id}
          pageSize={15}
          emptyMessage="لا توجد أسئلة"
          columns={[
            { key: 'question_ar', header: 'السؤال' },
            { key: 'sort_order', header: 'الترتيب' },
            {
              key: 'is_published',
              header: 'منشور',
              render: (r) => (r.is_published ? 'نعم' : 'لا'),
            },
            {
              key: 'actions',
              header: '',
              render: (r) => (
                <EntityRowActions
                  row={r}
                  config={crudConfig}
                  queryKeys={[['admin', 'faq'], ['faq']]}
                  onEdit={openEdit}
                  showView={false}
                />
              ),
            },
          ]}
        />
      </AsyncState>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'تعديل سؤال' : 'سؤال جديد'}>
        <div className="space-y-sm">
          <input
            value={form.question_ar}
            onChange={(e) => setForm((f) => ({ ...f, question_ar: e.target.value }))}
            placeholder="السؤال"
            className="w-full rounded border border-outline-variant px-sm py-2"
          />
          <textarea
            value={form.answer_ar}
            onChange={(e) => setForm((f) => ({ ...f, answer_ar: e.target.value }))}
            placeholder="الإجابة"
            rows={4}
            className="w-full rounded border border-outline-variant px-sm py-2 text-sm"
          />
          <input
            value={form.keywords}
            onChange={(e) => setForm((f) => ({ ...f, keywords: e.target.value }))}
            placeholder="كلمات مفتاحية (مفصولة بفاصلة)"
            className="w-full rounded border border-outline-variant px-sm py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))}
            />
            منشور
          </label>
          {saveMutation.isError && (
            <p className="text-sm text-error">{getErrorMessage(saveMutation.error)}</p>
          )}
          <button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || !form.question_ar || !form.answer_ar}
            className="w-full rounded-lg bg-primary py-2 font-bold text-on-primary disabled:opacity-60"
          >
            {saveMutation.isPending ? 'جاري الحفظ...' : 'حفظ'}
          </button>
        </div>
      </Modal>
    </div>
  )
}
