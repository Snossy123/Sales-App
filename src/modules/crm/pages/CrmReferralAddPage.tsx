import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { api, getErrorMessage } from '../../../api/client'
import type { Promotion, ReferralLead, ReferralReferrerOption } from '../../../api/types'
import { Icon } from '../../../components/Icon'
import { SearchableSelect } from '../../../components/SearchableSelect'
import { CustomerCreateModal } from '../../../components/customers/CustomerCreateModal'
import { useDebouncedValue } from '../../../hooks/useDebouncedValue'
import { validateCallRecording } from '../lib/callRecording'
import {
  CRM_PRIMARY_BTN,
  CRM_SECONDARY_BTN,
  CrmPageShell,
} from '../components/CrmPageShell'
import {
  ReferralPersonCard,
  type ReferralEntry,
} from '../components/ReferralPersonCard'

type ReferrerOption =
  | (ReferralReferrerOption & { optionKey: string })
  | { kind: 'unknown'; optionKey: string; label: string }

const unknownReferrer: ReferrerOption = {
  kind: 'unknown',
  optionKey: 'unknown',
  label: 'غير محدد المصدر',
}

function createEmptyEntry(): ReferralEntry {
  return {
    key: crypto.randomUUID(),
    phone: '',
    name: '',
    status: 'installation_scheduled',
    follow_up_at: '',
    notes: '',
    call_duration: '',
    audio_file: null,
  }
}

export function CrmReferralAddPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [addCustomerOpen, setAddCustomerOpen] = useState(false)
  const [referrerSearch, setReferrerSearch] = useState('')
  const [selectedReferrer, setSelectedReferrer] = useState<ReferrerOption | null>(null)
  const [promotionId, setPromotionId] = useState<number | ''>('')
  const [entries, setEntries] = useState<ReferralEntry[]>(() => [createEmptyEntry()])
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [existingReferralId, setExistingReferralId] = useState<number | null>(null)
  const activeExpandedKey = expandedKey ?? entries[0]?.key ?? ''

  const rewardsQuery = useQuery({
    queryKey: ['pricing', 'promotions', 'active-rewards'],
    queryFn: async () => {
      const { data } = await api.get<{ data: Promotion[] }>('/pricing/promotions/active-rewards')
      return data.data ?? []
    },
  })

  const debouncedReferrerSearch = useDebouncedValue(referrerSearch, 300)
  const searchTerm = debouncedReferrerSearch.trim()

  const referrersQuery = useQuery({
    queryKey: ['referral-leads', 'referrer-search', searchTerm],
    queryFn: async () => {
      const { data } = await api.get<{ data: ReferralReferrerOption[] }>(
        '/crm/referral-leads/referrer-search',
        {
          params: {
            q: searchTerm || undefined,
            limit: 20,
          },
        },
      )
      return data.data.map((option) => ({
        ...option,
        optionKey: `${option.kind}-${option.id}`,
      }))
    },
  })

  const updateEntry = (key: string, patch: Partial<ReferralEntry>) => {
    setEntries((prev) => prev.map((entry) => (entry.key === key ? { ...entry, ...patch } : entry)))
  }

  const addEntry = () => {
    const next = createEmptyEntry()
    setEntries((prev) => [...prev, next])
    setExpandedKey(next.key)
  }

  const removeEntry = (key: string) => {
    setEntries((prev) => {
      if (prev.length <= 1) return prev
      const next = prev.filter((entry) => entry.key !== key)
      if (activeExpandedKey === key) {
        setExpandedKey(next[0]?.key ?? null)
      }
      return next
    })
  }

  const saveReferrals = async () => {
    setExistingReferralId(null)
    if (!selectedReferrer) {
      throw new Error('يجب اختيار مصدر الترشيح')
    }

    const validEntries = entries.filter((entry) => entry.phone.trim())
    if (validEntries.length === 0) {
      throw new Error('يجب إدخال رقم هاتف واحد على الأقل')
    }
    validEntries.forEach((entry) => validateCallRecording(entry.audio_file))

    const referrerPayload =
      selectedReferrer.kind === 'customer'
        ? { referred_by_customer_id: selectedReferrer.customer.id }
        : selectedReferrer.kind === 'referral_lead'
          ? { referred_by_referral_lead_id: selectedReferrer.referral_lead.id }
          : { referred_by_customer_id: null, referred_by_referral_lead_id: null }

    for (const entry of validEntries) {
      const isInstallationScheduled = entry.status === 'installation_scheduled'
      const isInstalled = entry.status === 'installed'
      const dateValue = entry.follow_up_at.trim() || null
      const duration = entry.call_duration.trim()
      if (duration !== '' && !/^\d+$/.test(duration)) {
        throw new Error('مدة المكالمة يجب أن تكون عدداً صحيحاً من الثواني')
      }

      const payload = {
        phone: entry.phone.trim(),
        name: entry.name.trim() || null,
        status: entry.status,
        notes: entry.notes.trim() || null,
        follow_up_at: !isInstallationScheduled && !isInstalled ? dateValue : null,
        installation_scheduled_at: isInstallationScheduled ? dateValue : null,
        installed_at: isInstalled ? dateValue : null,
        ...(duration !== '' ? { call_duration: Number(duration) } : {}),
        ...(promotionId ? { promotion_id: promotionId } : {}),
        ...referrerPayload,
      }

      if (entry.audio_file) {
        const body = new FormData()
        for (const [key, value] of Object.entries(payload)) {
          if (value !== null && value !== undefined) {
            body.append(key, String(value))
          }
        }
        body.append('audio', entry.audio_file)
        await api.post<ReferralLead>('/crm/referral-leads', body)
      } else {
        await api.post<ReferralLead>('/crm/referral-leads', payload)
      }
      setEntries((current) => current.filter((item) => item.key !== entry.key))
    }
  }

  const showSaveError = (err: unknown) => {
    setError(getErrorMessage(err))
    if (isAxiosError(err)) {
      const id = Number(err.response?.data?.errors?.existing_referral_lead_id?.[0])
      if (Number.isSafeInteger(id) && id > 0) setExistingReferralId(id)
    }
  }

  const saveMutation = useMutation({
    mutationFn: saveReferrals,
    onSuccess: () => navigate('/crm/referrals'),
    onError: showSaveError,
  })

  const saveAndContinueMutation = useMutation({
    mutationFn: saveReferrals,
    onSuccess: () => {
      const fresh = createEmptyEntry()
      setEntries([fresh])
      setExpandedKey(fresh.key)
      setError('')
    },
    onError: showSaveError,
  })

  const pending = saveMutation.isPending || saveAndContinueMutation.isPending

  return (
    <CrmPageShell
      narrow
      kicker="الترشيحات"
      title="إضافة ترشيح"
      subtitle="تسجيل أرقام ترشيح جديدة مع ربطها بمصدر الإحالة"
      headerExtra={
        <span
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px]"
          style={{ background: 'var(--crm-primary-soft)', color: 'var(--crm-primary)' }}
        >
          <Icon name="group" size={24} />
        </span>
      }
    >
      <section
        className="p-[18px]"
        style={{
          background: 'var(--crm-surface)',
          border: '1px solid var(--crm-border)',
          borderRadius: 'var(--crm-radius-md)',
          boxShadow: 'var(--crm-shadow)',
        }}
      >
        <SearchableSelect
          label="مصدر الترشيح *"
          options={[unknownReferrer, ...(referrersQuery.data ?? [])]}
          value={selectedReferrer}
          onChange={setSelectedReferrer}
          onSearchChange={setReferrerSearch}
          getOptionValue={(option) => option.optionKey}
          getOptionLabel={(option) => option.label}
          placeholder="اختر مصدر الترشيح أو ابحث..."
          loading={referrersQuery.isLoading}
          emptyMessage="لا يوجد عميل أو ترشيح مطابق"
        />
        <button
          type="button"
          onClick={() => setAddCustomerOpen(true)}
          disabled={pending}
          className={`${CRM_SECONDARY_BTN} mt-3 disabled:opacity-60`}
        >
          إضافة عميل كمصدر للترشيح
        </button>
        <label className="mt-3 block text-sm">
          العرض الترويجي النشط
          <select
            className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            style={{ borderColor: 'var(--crm-border)', background: 'var(--crm-surface)' }}
            value={promotionId}
            onChange={(e) => setPromotionId(e.target.value ? Number(e.target.value) : '')}
          >
            <option value="">بدون عرض</option>
            {(rewardsQuery.data ?? []).map((promotion) => (
              <option key={promotion.id} value={promotion.id}>
                {promotion.summary || promotion.name_ar}
              </option>
            ))}
          </select>
        </label>
      </section>

      <CustomerCreateModal
        open={addCustomerOpen}
        onClose={() => setAddCustomerOpen(false)}
        onCreated={(customer) => {
          setSelectedReferrer({
            kind: 'customer',
            id: customer.id,
            customer,
            optionKey: `customer-${customer.id}`,
            label: `${customer.name} - ${customer.phone}`,
          })
          setReferrerSearch('')
          void queryClient.invalidateQueries({ queryKey: ['referral-leads', 'referrer-search'] })
        }}
      />

      <section className="flex flex-col gap-2.5">
        <h3
          className="m-0 text-[13px] font-bold"
          style={{ color: 'var(--crm-text-secondary)' }}
        >
          بيانات الترشيح
        </h3>

        {entries.map((entry, index) => (
          <ReferralPersonCard
            key={entry.key}
            entry={entry}
            index={index}
            expanded={activeExpandedKey === entry.key}
            canRemove={entries.length > 1}
            onToggle={() => setExpandedKey(entry.key)}
            onRemove={() => removeEntry(entry.key)}
            onChange={(patch) => updateEntry(entry.key, patch)}
          />
        ))}

        <button
          type="button"
          onClick={addEntry}
          className="flex w-full items-center justify-center gap-2 px-3.5 py-3 text-[13px] font-semibold"
          style={{
            borderRadius: 'var(--crm-radius-md)',
            border: '1px dashed var(--crm-primary-soft-border)',
            background: 'var(--crm-primary-soft)',
            color: 'var(--crm-primary)',
          }}
        >
          إضافة شخص آخر
        </button>
      </section>

      {error && (
        <p role="alert" className="m-0 text-[13px]" style={{ color: 'var(--crm-danger)' }}>
          {error}
          {existingReferralId && (
            <Link to={`/crm/referrals/${existingReferralId}`} className="ms-2 underline">
              فتح الترشيح النشط
            </Link>
          )}
        </p>
      )}

      <div
        className="fixed inset-x-0 bottom-0 z-10 px-[18px] py-3 backdrop-blur supports-[padding:max(0px)]:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        style={{
          borderTop: '1px solid var(--crm-border)',
          background: 'color-mix(in srgb, var(--crm-surface) 95%, transparent)',
        }}
      >
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/crm/referrals')}
            disabled={pending}
            className={`${CRM_SECONDARY_BTN} disabled:opacity-60`}
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setError('')
              saveAndContinueMutation.mutate()
            }}
            className={`${CRM_SECONDARY_BTN} disabled:opacity-60`}
            style={{ borderColor: 'var(--crm-primary)', color: 'var(--crm-primary)' }}
          >
            حفظ ومتابعة الإضافة
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setError('')
              saveMutation.mutate()
            }}
            className={`${CRM_PRIMARY_BTN} disabled:opacity-60`}
          >
            <Icon name="check" size={18} />
            حفظ
          </button>
        </div>
      </div>
    </CrmPageShell>
  )
}
