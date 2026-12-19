import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../api/client'
import type { ProductUnit, ProductUnitHistoryResponse } from '../../api/types'
import { AsyncState } from '../AsyncState'
import { Modal } from '../Modal'
import { DeviceInformation } from './DeviceReport'
import { InventoryUnitTags } from './InventoryUnitTags'
import { productUnitDisplayCode } from '../../lib/inventoryBuckets'
import { contractCaseStatusLabels, contractCaseTypeLabels } from '../../lib/contractStatus'
import { formatDatetime12hDisplay } from '../../lib/datetime12h'
import { openDeviceReport } from '../../lib/printDeviceReport'

const DEVICE_TABS = [
  { id: 'details', label: 'البيانات' },
  { id: 'history', label: 'سجل الإجراءات' },
  { id: 'cases', label: 'مشاكل الجهاز' },
] as const

type DeviceTabId = (typeof DEVICE_TABS)[number]['id']

export function DeviceRecordModal({
  unit,
  reviewMode,
  onClose,
}: {
  unit: ProductUnit | null
  reviewMode: boolean
  onClose: () => void
}) {
  const [activeTab, setActiveTab] = useState<DeviceTabId>('details')
  const [printError, setPrintError] = useState('')
  const historyEndpoint = reviewMode
    ? `/review/branch-inventory/units/${unit?.id}/history`
    : `/inventory/branch/units/${unit?.id}/history`

  useEffect(() => {
    setActiveTab('details')
    setPrintError('')
  }, [unit?.id])

  const historyQuery = useQuery({
    queryKey: ['product-unit-history', unit?.id, reviewMode],
    queryFn: async () => {
      const { data } = await api.get<ProductUnitHistoryResponse>(historyEndpoint)
      return data
    },
    enabled: unit != null,
  })

  return (
    <Modal
      open={unit !== null}
      onClose={onClose}
      title={unit ? `سجل الجهاز ${productUnitDisplayCode(unit)}` : 'سجل الجهاز'}
      size="lg"
      headerActions={
        <button
          type="button"
          className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-on-primary disabled:opacity-50"
          disabled={!historyQuery.isSuccess || historyQuery.isFetching}
          onClick={() => {
            setPrintError('')
            if (unit && !openDeviceReport(unit, historyQuery.data?.events ?? [], historyQuery.data?.cases ?? [])) {
              setPrintError('تعذر فتح التقرير. يرجى السماح بالنوافذ المنبثقة وإعادة المحاولة.')
            }
          }}
        >
          طباعة التقرير
        </button>
      }
    >
      {unit && (
        <div dir="rtl" className="max-h-[70vh] space-y-3 overflow-y-auto">
          <InventoryUnitTags state={unit.state} inventoryBucket={unit.inventory_bucket} />
          {printError && <p role="alert" className="text-sm text-error">{printError}</p>}
          <div className="overflow-x-auto border-b border-outline-variant">
            <div className="flex min-w-max gap-xs" role="tablist" aria-label="أقسام سجل الجهاز">
              {DEVICE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 px-md py-sm text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'border-primary text-primary'
                      : 'border-transparent text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'details' && <DeviceInformation unit={unit} />}

          {activeTab === 'history' && (
            <AsyncState isLoading={historyQuery.isLoading} isError={historyQuery.isError} error={historyQuery.error}>
              <div className="space-y-2">
                {(historyQuery.data?.events ?? []).length === 0 ? (
                  <p className="rounded-lg border border-outline-variant p-4 text-center text-sm text-on-surface-variant">لا توجد إجراءات مسجّلة على هذا الجهاز.</p>
                ) : (
                  <ul className="space-y-2">
                    {(historyQuery.data?.events ?? []).map((event) => (
                      <li key={event.id} className="rounded-lg border border-outline-variant bg-surface-container-low p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong>{event.title}</strong>
                          <span className="text-xs text-on-surface-variant">{formatDatetime12hDisplay(event.occurred_at)}</span>
                        </div>
                        {event.details && <p className="mt-1 whitespace-pre-wrap break-words text-on-surface-variant">{event.details}</p>}
                        <div className="mt-1 flex flex-wrap gap-3 text-xs text-on-surface-variant">
                          {event.actor_name && <span>المنفّذ: {event.actor_name}</span>}
                          {event.invoice_id && (
                            <Link to={`/contracts/${event.invoice_id}`} className="font-semibold text-primary underline underline-offset-2">
                              {event.invoice_number || `عقد #${event.invoice_id}`}
                            </Link>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </AsyncState>
          )}

          {activeTab === 'cases' && (
            <AsyncState isLoading={historyQuery.isLoading} isError={historyQuery.isError} error={historyQuery.error}>
              {(historyQuery.data?.cases ?? []).length === 0 ? (
                <p className="rounded-lg border border-outline-variant p-4 text-center text-sm text-on-surface-variant">لا توجد مشاكل مسجّلة على هذا الجهاز.</p>
              ) : (
                <ul className="space-y-2">
                  {(historyQuery.data?.cases ?? []).map((item) => (
                    <li key={item.id} className="rounded-lg border border-outline-variant bg-surface-container-low p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong>{contractCaseTypeLabels[item.case_type] ?? item.case_type}</strong>
                        <span className="text-xs text-on-surface-variant">{contractCaseStatusLabels[item.status] ?? item.status}</span>
                      </div>
                      {item.reason && <p className="mt-1 whitespace-pre-wrap break-words">{item.reason}</p>}
                      {item.notes && <p className="mt-1 whitespace-pre-wrap break-words text-on-surface-variant">{item.notes}</p>}
                      <div className="mt-1 flex flex-wrap gap-3 text-xs text-on-surface-variant">
                        <span>فُتحت: {formatDatetime12hDisplay(item.created_at)}</span>
                        {item.completed_at && <span>اكتملت: {formatDatetime12hDisplay(item.completed_at)}</span>}
                        {item.opened_by?.name && <span>بواسطة: {item.opened_by.name}</span>}
                        {item.sales_invoice?.id && (
                          <Link to={`/contracts/${item.sales_invoice.id}`} className="font-semibold text-primary underline underline-offset-2">
                            {item.sales_invoice.invoice_number || `عقد #${item.sales_invoice.id}`}
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </AsyncState>
          )}
        </div>
      )}
    </Modal>
  )
}
