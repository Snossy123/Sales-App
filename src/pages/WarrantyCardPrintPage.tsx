import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import QRCode from 'qrcode'
import { api } from '../api/client'
import type { SalesInvoice } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { WarrantyCardDocument } from '../components/contracts/WarrantyCardDocument'
import { Icon } from '../components/Icon'
import { printWarrantyCardElement } from '../lib/printWarrantyCard'
import { canPrintWarrantyCard, warrantyCardLines } from '../lib/warrantyCard'
import '../styles/warranty-card.css'

type PrintSide = 'front' | 'back' | 'both'

function printSideFromParam(value: string | null): PrintSide {
  if (value === 'front' || value === 'back') return value
  return 'both'
}

export function WarrantyCardPrintPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const lineId = searchParams.get('line') ? Number(searchParams.get('line')) : undefined
  const autoSide = searchParams.get('print') === '1'
    ? printSideFromParam(searchParams.get('side'))
    : null
  const cardRef = useRef<HTMLDivElement>(null)
  const didAutoPrint = useRef(false)

  const query = useQuery({
    queryKey: ['sales-invoice', 'warranty-card', id],
    queryFn: async () => {
      const { data } = await api.get<SalesInvoice>(`/sales-invoices/${id}/print-data`)
      return data
    },
    enabled: Boolean(id),
  })

  const customerId = query.data?.customer?.id ?? query.data?.customer_id
  const profileQuery = useQuery({
    queryKey: ['customer', customerId, 'public-profile-link'],
    queryFn: async () => {
      const { data } = await api.get<{ url: string; public_token: string }>(
        `/customers/${customerId}/public-profile-link`,
      )
      return data
    },
    enabled: Boolean(customerId),
  })

  const canPrint = query.data ? canPrintWarrantyCard(query.data) : false
  const line = query.data && canPrint
    ? warrantyCardLines(query.data).find((item) => (lineId ? item.id === lineId : true))
    : undefined

  const [qrSrc, setQrSrc] = useState('')
  useEffect(() => {
    const url = profileQuery.data?.url
    if (!url) {
      setQrSrc('')
      return
    }
    let cancelled = false
    void QRCode.toDataURL(url, { margin: 0, width: 280, errorCorrectionLevel: 'M' }).then((src) => {
      if (!cancelled) setQrSrc(src)
    }).catch(() => {
      if (!cancelled) setQrSrc('')
    })
    return () => {
      cancelled = true
    }
  }, [profileQuery.data?.url])

  const profileSettled = !customerId || profileQuery.isSuccess || profileQuery.isError
  const qrReady = !profileQuery.data?.url || Boolean(qrSrc)
  const ready = Boolean(query.data && line && profileSettled && qrReady)

  useEffect(() => {
    if (!autoSide || !ready || didAutoPrint.current) return
    didAutoPrint.current = true
    const timer = window.setTimeout(() => {
      const el = cardRef.current?.querySelector('.warranty-card-stack')
      if (el instanceof HTMLElement) void printWarrantyCardElement(el)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [autoSide, ready])

  const handlePrint = async (side: PrintSide) => {
    const root = cardRef.current
    if (!root || !query.data || !line) return
    const holder = document.createElement('div')
    holder.innerHTML = root.innerHTML
    const stack = holder.querySelector('.warranty-card-stack')
    if (!(stack instanceof HTMLElement)) return
    if (side === 'front') stack.querySelector('.warranty-card-back')?.remove()
    if (side === 'back') stack.querySelector('.warranty-card-front')?.remove()
    await printWarrantyCardElement(stack)
  }

  return (
    <div className="warranty-card-page">
      <div className="warranty-card-toolbar no-print">
        <Link to={`/contracts/${id ?? ''}`}>
          <Icon name="arrow_forward" size={18} />
          رجوع
        </Link>
        <button type="button" onClick={() => void handlePrint('front')} disabled={!ready}>
          <Icon name="print" size={18} />
          طباعة الوش
        </button>
        <button type="button" onClick={() => void handlePrint('back')} disabled={!ready}>
          <Icon name="print" size={18} />
          طباعة الضهر
        </button>
        <button type="button" onClick={() => void handlePrint('both')} disabled={!ready}>
          <Icon name="print" size={18} />
          طباعة الوجهين
        </button>
      </div>

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        {query.data && !canPrint && (
          <p className="mx-auto max-w-md text-center text-sm text-on-surface">
            طباعة كارت الضمان متاحة لتعاقد جديد فقط.
          </p>
        )}
        {query.data && canPrint && !line && (
          <p className="mx-auto max-w-md text-center text-sm text-on-surface">
            لا يوجد جهاز في هذا التعاقد لطباعة كارت الضمان.
          </p>
        )}
        {query.data && line && (
          <div ref={cardRef}>
            <WarrantyCardDocument invoice={query.data} line={line} qrSrc={qrSrc} />
          </div>
        )}
      </AsyncState>
    </div>
  )
}
