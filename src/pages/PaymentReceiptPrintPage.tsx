import { useEffect, useMemo, useRef } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { PaymentTransactionReceipt } from '../api/types'
import { AsyncState } from '../components/AsyncState'
import { PaymentReceiptDocument } from '../components/payments/PaymentReceiptDocument'
import { Icon } from '../components/Icon'
import { useOrgSettingsBootstrap } from '../hooks/useOrgSettings'
import { normalizeReceiptIds } from '../lib/paymentReceipt'
import { consolidatePaymentReceipts } from '../lib/paymentReceiptConsolidation'
import { printPaymentReceiptElement } from '../lib/printPaymentReceipt'
import '../styles/payment-receipt.css'

export function PaymentReceiptPrintPage() {
  useOrgSettingsBootstrap()
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const autoPrint = searchParams.get('print') === '1'
  const isReprint = searchParams.get('reprint') === '1'
  const hasAutoPrinted = useRef(false)
  const receiptRef = useRef<HTMLElement | null>(null)

  const receiptIds = useMemo(() => {
    const rawIds = searchParams.get('ids')
    if (rawIds) {
      const parsed = rawIds.split(',').map((part) => Number(part.trim()))
      const clean = normalizeReceiptIds(parsed)
      if (clean.length > 0) return clean
    }
    const single = Number(id)
    return Number.isInteger(single) && single > 0 ? [single] : []
  }, [id, searchParams])

  const query = useQuery({
    queryKey: ['payment-transactions', 'receipts', receiptIds.join(',')],
    queryFn: async () => {
      const responses = await Promise.all(
        receiptIds.map((receiptId) =>
          api.get<PaymentTransactionReceipt>(`/payment-transactions/${receiptId}`, {
            params: { for_print: 1 },
          }),
        ),
      )
      return consolidatePaymentReceipts(responses.map((res) => res.data))
    },
    enabled: receiptIds.length > 0,
  })

  const handlePrint = async () => {
    if (!receiptRef.current) return
    await printPaymentReceiptElement(receiptRef.current)
  }

  useEffect(() => {
    if (!autoPrint || !query.data || hasAutoPrinted.current) return

    let cancelled = false
    const run = async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
      if (cancelled || hasAutoPrinted.current || !receiptRef.current) return
      hasAutoPrinted.current = true
      await printPaymentReceiptElement(receiptRef.current)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [autoPrint, query.data])

  return (
    <div className="payment-receipt-page">
      <div className="payment-receipt-toolbar no-print">
        <Link to="/payments">
          <Icon name="arrow_forward" size={18} />
          رجوع
        </Link>
        <button type="button" onClick={() => void handlePrint()}>
          <Icon name="print" size={18} />
          {receiptIds.length > 1 ? 'طباعة الإيصال المجمع' : 'طباعة الإيصال'}
        </button>
      </div>

      <p className="payment-receipt-hint no-print">
        للطابعات الحرارية (POS-80 / 80(72)mm): اختر Margins: None وScale: 100% وفعّل Background graphics.
        إذا كانت الطابعة متوقفة، اضغط Resume من إعدادات الطابعات.
      </p>

      <AsyncState isLoading={query.isLoading} isError={query.isError} error={query.error}>
        {query.data && (
          <PaymentReceiptDocument
            ref={receiptRef}
            payment={query.data}
            reprint={isReprint}
          />
        )}
      </AsyncState>
    </div>
  )
}
