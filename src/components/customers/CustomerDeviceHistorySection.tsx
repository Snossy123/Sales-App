import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../../api/client'
import type { CustomerContractDevice, SalesInvoice } from '../../api/types'
import { DEVICE_ORIGIN_LABELS } from '../services/CustomerContractDevicePicker'
import { renewalTypeLabels } from '../../lib/contractFields'
import { StatusBadge } from '../StatusBadge'
import { Icon } from '../Icon'
import { describeDeviceSerials } from '../../lib/deviceSerials'
import { userCanPerform } from '../../lib/access'
import { useAuthStore } from '../../stores/authStore'
import { CustomerLegacyDevicesFields } from './CustomerLegacyDevicesFields'
import {
  emptyLegacyDeviceDraft,
  legacyDevicesAreComplete,
  registerCustomerLegacyDevices,
  type LegacyDeviceDraft,
} from '../../lib/customerLegacyDevices'

interface CustomerDeviceHistorySectionProps {
  customerId: number
  invoices: SalesInvoice[]
  initialWarning?: string | null
}

export function CustomerDeviceHistorySection({
  customerId,
  invoices,
  initialWarning = null,
}: CustomerDeviceHistorySectionProps) {
  const user = useAuthStore((s) => s.user)
  const canManageCases = userCanPerform(user, 'contract_cases.manage')
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [devices, setDevices] = useState<LegacyDeviceDraft[]>([emptyLegacyDeviceDraft()])
  const [showErrors, setShowErrors] = useState(false)
  const [warning, setWarning] = useState<string | null>(initialWarning)

  const devicesQuery = useQuery({
    queryKey: ['customers', customerId, 'devices'],
    queryFn: async () => {
      const { data } = await api.get<{ data: CustomerContractDevice[] }>(
        `/customers/${customerId}/devices`,
      )
      return data.data ?? []
    },
  })

  const registerMutation = useMutation({
    mutationFn: async () => {
      if (!legacyDevicesAreComplete(devices)) {
        throw new Error('أكمل السريال والشريحة واسم المستخدم لكل جهاز')
      }
      return registerCustomerLegacyDevices(customerId, devices)
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['customers', customerId, 'devices'] })
      if (result.error) {
        setWarning(result.error)
        return
      }
      setWarning(null)
      setAdding(false)
      setDevices([emptyLegacyDeviceDraft()])
      setShowErrors(false)
    },
  })

  const rawListed = devicesQuery.data ?? []
  const invoiceById = new Map(invoices.map((invoice) => [invoice.id, invoice]))
  const listed = (() => {
    const seen = new Set<string>()
    return rawListed.filter((device) => {
      const serialKey = device.serial_number?.trim().toLowerCase()
      const unitKey = device.product_unit_id ? `unit:${device.product_unit_id}` : null
      const lineKey = device.sales_invoice_line_id ? `line:${device.sales_invoice_line_id}` : null
      if (
        (unitKey && seen.has(unitKey)) ||
        (lineKey && seen.has(lineKey)) ||
        (serialKey && seen.has(`serial:${serialKey}`))
      ) {
        return false
      }
      if (unitKey) seen.add(unitKey)
      if (lineKey) seen.add(lineKey)
      if (serialKey) seen.add(`serial:${serialKey}`)
      return true
    })
  })()
  const todayYmd = new Date().toISOString().slice(0, 10)

  const resolveDeviceBadge = (device: CustomerContractDevice, invoice?: SalesInvoice) => {
    const reviewStatus = device.review_status ?? invoice?.review_status
    const contractStatus = device.contract_status ?? invoice?.contract_status
    const expiry = device.subscription_renewal_date ?? invoice?.subscription_renewal_date
    const renewalType = device.renewal_type ?? invoice?.renewal_type

    if (contractStatus === 'cancelled') return { status: 'cancelled', label: 'ملغى' }
    if (contractStatus === 'returned') return { status: 'cancelled', label: 'مسترجع' }
    if (reviewStatus === 'rejected') return { status: 'rejected', label: 'مرفوض' }
    if (reviewStatus === 'pending') return { status: 'pending', label: 'بانتظار المراجعة' }
    if (renewalType === 'permanent') return { status: 'active', label: 'مدى الحياة' }
    if (device.is_expired || (expiry && expiry.slice(0, 10) < todayYmd)) {
      return { status: 'expired', label: 'منتهي' }
    }
    return { status: contractStatus ?? 'active', label: device.subscription_status_label ?? 'نشط' }
  }

  return (
    <section id="customer-devices" className="mb-md scroll-mt-24">
      <div className="mb-sm flex flex-wrap items-center justify-between gap-sm">
        <h2 className="text-lg font-semibold">الأجهزة الحالية</h2>
        <button
          type="button"
          onClick={() => {
            setAdding((open) => !open)
            setShowErrors(false)
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-outline-variant px-md py-sm text-sm font-bold text-on-surface hover:bg-surface-container"
        >
          <Icon name={adding ? 'close' : 'add'} size={18} />
          {adding ? 'إلغاء' : 'إضافة جهاز قديم'}
        </button>
      </div>

      {adding && (
        <div className="mb-sm space-y-sm">
          <CustomerLegacyDevicesFields
            enabled
            onEnabledChange={() => undefined}
            devices={devices}
            onChange={setDevices}
            showErrors={showErrors}
            showToggle={false}
          />
          {registerMutation.isError && (
            <p className="text-sm text-error">{getErrorMessage(registerMutation.error)}</p>
          )}
          <button
            type="button"
            disabled={registerMutation.isPending}
            onClick={() => {
              setShowErrors(true)
              if (!legacyDevicesAreComplete(devices)) return
              registerMutation.mutate()
            }}
            className="rounded-lg bg-primary px-md py-sm text-sm font-bold text-on-primary disabled:opacity-50"
          >
            {registerMutation.isPending ? 'جاري التسجيل…' : 'تسجيل الأجهزة'}
          </button>
        </div>
      )}

      {warning && <p className="mb-sm text-sm text-error">{warning}</p>}

      {devicesQuery.isLoading && (
        <p className="text-sm text-on-surface-variant">جاري تحميل الأجهزة…</p>
      )}

      {!devicesQuery.isLoading && listed.length === 0 && !adding && (
        <p className="text-sm text-on-surface-variant">
          لا توجد أجهزة مسجلة — أضف أجهزة العميل القديم قبل عمل خدمة أو تجديد.
        </p>
      )}

      {listed.length > 0 && (
        <div className="rounded-lg border border-outline-variant bg-surface-container-lowest p-md">
          <ul className="space-y-2 text-sm">
            {listed.map((device) => {
              const invoice = device.sales_invoice_id
                ? invoiceById.get(device.sales_invoice_id)
                : undefined
              const serialInfo = describeDeviceSerials(device)
              return (
                <li key={device.id} className="flex flex-wrap items-center gap-2">
                  {serialInfo.changed ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5 font-medium">
                      <span>السيريال الأساسية:</span>
                      <span dir="ltr" className="font-mono">
                        {serialInfo.primary}
                      </span>
                      <span className="text-on-surface-variant">— تم تغييرها إلى:</span>
                      <span
                        dir="ltr"
                        className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-primary"
                      >
                        {serialInfo.current}
                      </span>
                    </span>
                  ) : (
                    <span className="font-medium">
                      السيريال الأساسية:{' '}
                      <span dir="ltr" className="font-mono">
                        {serialInfo.primary || 'غير مسجل'}
                      </span>
                    </span>
                  )}
                  <span className="rounded-full bg-surface-container px-2 py-0.5 text-xs text-on-surface-variant">
                    {DEVICE_ORIGIN_LABELS[device.origin ?? 'company_stock']}
                  </span>
                  {device.sim_number && (
                    <span className="text-on-surface-variant">شريحة {device.sim_number}</span>
                  )}
                  {device.username && (
                    <span className="text-on-surface-variant" dir="ltr">
                      {device.username}
                    </span>
                  )}
                  {device.invoice_number && device.sales_invoice_id ? (
                    <>
                      <span className="text-on-surface-variant">·</span>
                      <Link
                        to={`/contracts/${device.sales_invoice_id}`}
                        className="text-primary hover:underline"
                      >
                        {device.invoice_number}
                      </Link>
                    </>
                  ) : device.invoice_number ? (
                    <span className="text-on-surface-variant">{device.invoice_number}</span>
                  ) : (
                    <span className="text-xs text-on-surface-variant">بدون تعاقد في السيستم</span>
                  )}
                  {device.renewal_type && (
                    <span className="text-on-surface-variant">
                      · {renewalTypeLabels[device.renewal_type]}
                      {device.renewal_type !== 'permanent' && device.subscription_renewal_date
                        ? ` (ينتهي: ${device.subscription_renewal_date.slice(0, 10)})`
                        : ''}
                    </span>
                  )}
                  {(device.remaining_installment_count ?? 0) > 0 && (
                    <span className="text-on-surface-variant">
                      · متبقي {device.remaining_installment_count} أقساط
                    </span>
                  )}
                  {(() => {
                    const badge = resolveDeviceBadge(device, invoice)
                    return <StatusBadge status={badge.status} label={badge.label} />
                  })()}
                  {device.sales_invoice_id && (device.contract_status ?? invoice?.contract_status) === 'returned' ? (
                    <Link
                      to={`/contracts/${device.sales_invoice_id}`}
                      className="rounded border border-outline-variant px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/5"
                    >
                      عرض تسوية الاسترجاع
                    </Link>
                  ) : canManageCases && device.sales_invoice_id && (device.contract_status ?? invoice?.contract_status) !== 'cancelled' && (device.contract_status ?? invoice?.contract_status) !== 'returned' ? (
                    <Link
                      to={`/contracts/${device.sales_invoice_id}?tab=problems`}
                      className="rounded border border-outline-variant px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/5"
                    >
                      مشكلة / استبدال
                    </Link>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
