import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, getErrorMessage } from '../../../api/client'
import type { HrmShift } from '../../../api/types'
import { AsyncState } from '../../../components/AsyncState'
import { PageHeader } from '../../../components/PageHeader'
import { ToastBanner } from '../../../components/ToastBanner'
import { NumericInput } from '../../../components/ui/NumericInput'
import { Time12AmPmInput } from '../components/Time12AmPmInput'
import { formatTime12AmPm, toTime24 } from '../lib/shiftTime'

interface CompanyShiftResponse {
  shift: HrmShift | null
  grace_before_checkin: number
  grace_after_checkout: number
}

const WEEKDAYS = [
  { key: 'saturday', label: 'السبت' },
  { key: 'sunday', label: 'الأحد' },
  { key: 'monday', label: 'الاثنين' },
  { key: 'tuesday', label: 'الثلاثاء' },
  { key: 'wednesday', label: 'الأربعاء' },
  { key: 'thursday', label: 'الخميس' },
  { key: 'friday', label: 'الجمعة' },
]

const inputClass = 'w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-sm py-2 text-sm'
const labelClass = 'mb-1 block text-xs font-bold text-on-surface-variant text-right'

export function HrmShiftsPage() {
  const queryClient = useQueryClient()
  const [toast, setToast] = useState('')
  const [draft, setDraft] = useState<{
    name: string
    start_time: string
    end_time: string
    holidays: string[]
    is_allowed_auto_clockout: boolean
    auto_clockout_time: string
    grace_before_checkin: number
    grace_after_checkout: number
  } | null>(null)

  const query = useQuery({
    queryKey: ['hrm', 'company-shift'],
    queryFn: async () => {
      const { data } = await api.get<CompanyShiftResponse>('/hrm/company-shift')
      return data
    },
  })

  const serverForm = {
    name: query.data?.shift?.name ?? 'Day Shift',
    start_time: toTime24(query.data?.shift?.start_time) || '13:00',
    end_time: toTime24(query.data?.shift?.end_time) || '23:00',
    holidays: Array.isArray((query.data?.shift as { holidays?: string[] } | null)?.holidays)
      ? ((query.data?.shift as { holidays: string[] }).holidays)
      : [],
    is_allowed_auto_clockout: query.data?.shift?.is_allowed_auto_clockout ?? true,
    auto_clockout_time: toTime24(query.data?.shift?.auto_clockout_time) || '23:00',
    grace_before_checkin: query.data?.grace_before_checkin ?? 15,
    grace_after_checkout: query.data?.grace_after_checkout ?? 15,
  }

  const form = draft ?? serverForm

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: form.name.trim() || 'Day Shift',
        start_time: toTime24(form.start_time) || '13:00',
        end_time: toTime24(form.end_time) || '23:00',
        holidays: form.holidays,
        is_allowed_auto_clockout: form.is_allowed_auto_clockout,
        auto_clockout_time: form.is_allowed_auto_clockout
          ? (toTime24(form.auto_clockout_time) || toTime24(form.end_time) || '23:00')
          : null,
        grace_before_checkin: Number(form.grace_before_checkin) || 0,
        grace_after_checkout: Number(form.grace_after_checkout) || 0,
      }
      const { data } = await api.put<CompanyShiftResponse>('/hrm/company-shift', payload)
      return data
    },
    onSuccess: () => {
      setDraft(null)
      queryClient.invalidateQueries({ queryKey: ['hrm'] })
      setToast('تم حفظ إعدادات وردية الشركة بنجاح')
    },
  })

  const toggleHoliday = (dayKey: string) => {
    const next = form.holidays.includes(dayKey)
      ? form.holidays.filter((k) => k !== dayKey)
      : [...form.holidays, dayKey]
    setDraft({ ...form, holidays: next })
  }

  return (
    <div dir="rtl">
      <PageHeader
        title="وردية الشركة"
        subtitle="وردية واحدة موحّدة تُطبَّق تلقائيًا على جميع الموظفين دون الحاجة لتعيين لكل موظف"
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveMutation.mutate()
          }}
          className="max-w-2xl space-y-md rounded-xl border border-outline-variant bg-surface-container-lowest p-md"
        >
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-sm text-xs text-on-surface">
            <span className="font-bold">الوردية الحالية:</span>{' '}
            <span>{form.name}</span> — من{' '}
            <span dir="ltr" className="font-mono font-bold">{formatTime12AmPm(form.start_time)}</span> إلى{' '}
            <span dir="ltr" className="font-mono font-bold">{formatTime12AmPm(form.end_time)}</span>
            {form.is_allowed_auto_clockout && (
              <>
                {' '}· انصراف تلقائي:{' '}
                <span dir="ltr" className="font-mono font-bold">{formatTime12AmPm(form.auto_clockout_time)}</span>
              </>
            )}
          </div>

          <div>
            <label htmlFor="company-shift-name" className={labelClass}>اسم الوردية</label>
            <input
              id="company-shift-name"
              value={form.name}
              onChange={(e) => setDraft({ ...form, name: e.target.value })}
              required
              className={inputClass}
            />
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label htmlFor="company-shift-start" className={labelClass}>وقت البداية (AM / PM)</label>
              <Time12AmPmInput
                id="company-shift-start"
                value={form.start_time}
                onChange={(v) => setDraft({ ...form, start_time: v })}
              />
            </div>

            <div>
              <label htmlFor="company-shift-end" className={labelClass}>وقت النهاية (AM / PM)</label>
              <Time12AmPmInput
                id="company-shift-end"
                value={form.end_time}
                onChange={(v) => setDraft({ ...form, end_time: v })}
              />
            </div>
          </div>

          <div className="grid gap-md sm:grid-cols-2">
            <div>
              <label className={labelClass}>فترة السماح قبل الحضور (بالدقائق)</label>
              <NumericInput
                type="number"
                min={0}
                value={form.grace_before_checkin}
                onChange={(e) => setDraft({ ...form, grace_before_checkin: Number(e.target.value) })}
                className={inputClass}
                dir="ltr"
              />
            </div>
            <div>
              <label className={labelClass}>فترة السماح بعد الانصراف (بالدقائق)</label>
              <NumericInput
                type="number"
                min={0}
                value={form.grace_after_checkout}
                onChange={(e) => setDraft({ ...form, grace_after_checkout: Number(e.target.value) })}
                className={inputClass}
                dir="ltr"
              />
            </div>
          </div>

          <div>
            <span className={labelClass}>أيام الإجازة الأسبوعية (الأيام غير المحددة هي أيام العمل)</span>
            <div className="flex flex-wrap gap-2 pt-1">
              {WEEKDAYS.map((day) => (
                <label
                  key={day.key}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={form.holidays.includes(day.key)}
                    onChange={() => toggleHoliday(day.key)}
                  />
                  {day.label}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-sm rounded-lg border border-outline-variant p-sm">
            <label className="flex cursor-pointer items-center gap-xs text-sm font-medium">
              <input
                type="checkbox"
                checked={form.is_allowed_auto_clockout}
                onChange={(e) =>
                  setDraft({
                    ...form,
                    is_allowed_auto_clockout: e.target.checked,
                    auto_clockout_time: e.target.checked ? (form.auto_clockout_time || form.end_time) : form.auto_clockout_time,
                  })
                }
              />
              تفعيل الانصراف التلقائي
            </label>

            {form.is_allowed_auto_clockout && (
              <div className="max-w-xs">
                <label htmlFor="company-shift-auto" className={labelClass}>وقت الانصراف التلقائي (AM / PM)</label>
                <Time12AmPmInput
                  id="company-shift-auto"
                  value={form.auto_clockout_time}
                  onChange={(v) => setDraft({ ...form, auto_clockout_time: v })}
                />
              </div>
            )}
          </div>

          {saveMutation.isError && (
            <p className="text-sm text-error">{getErrorMessage(saveMutation.error)}</p>
          )}

          <div className="flex gap-sm">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-lg bg-primary px-md py-2 text-sm font-bold text-on-primary disabled:opacity-50"
            >
              {saveMutation.isPending ? 'جاري الحفظ...' : 'حفظ وردية الشركة'}
            </button>
          </div>
        </form>
      </AsyncState>
    </div>
  )
}
