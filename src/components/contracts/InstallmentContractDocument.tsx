import { ContractPrintBorder } from './ContractPrintBorder'
import { ContractPrintFooter } from './ContractPrintFooter'
import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import type { SalesInvoice } from '../../api/types'
import {
  branchLabel,
  buildInstallmentRows,
  collectionPaymentMethodLabel,
  fmtContractDate,
  fmtContractDateWithWeekday,
  fmtContractMoney,
  installmentTableColumnCount,
  type InstallmentTableCell,
  lineFinancialSummary,
  resolveCollectionPaymentMethod,
  resolveInvoiceLine,
  resolveLineDiscountSummary,
  resolveLinePlan,
  resolveSerial,
  resolveSim,
  resolveTechnician,
  resolveUsername,
  resolveVehicle,
  renewalTypeLabels,
  usesCashContractTemplate,
  vehicleTypeLabels,
  displayPersonName,
} from '../../lib/contractFields'
import { useAuthStore } from '../../stores/authStore'
import { ContractPrintHeader } from './ContractPrintHeader'
import '../../styles/installment-contract.css'

interface InstallmentContractDocumentProps {
  invoice: SalesInvoice
  lineId?: number
}

// Local d/m/yyyy formatters (no leading zeros) to match the client's printed layout,
// without altering the shared fmtContractDate used by other documents.
const IC_AR_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
function fmtDMY(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return fmtContractDate(value)
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
}
function fmtDMYWeekday(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return fmtContractDateWithWeekday(value)
  const day = IC_AR_WEEKDAYS[d.getDay()] ?? ''
  return day ? `${day} ${fmtDMY(value)}` : fmtDMY(value)
}
function fmtPrintStamp(value = new Date()): string {
  const date = `${value.getDate()}/${value.getMonth() + 1}/${value.getFullYear()}`
  const time = value.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${date}, ${time}`
}
// Bare amount — no currency symbol, no thousands separator (matches the client's pills).
function fmtAmount(value?: string | number | null): string {
  if (value == null || value === '') return '—'
  const n = Number(value)
  if (Number.isNaN(n)) return String(value)
  return n.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 2 })
}

// Fit a single-line text to its container width by shrinking the font just enough.
// The warning texts are fixed but column widths differ, and the real AL Mateen glyphs
// are wider than the old fallback — a static font-size would still clip in the narrow
// column. This measures actual layout (after fonts load) and scales down to guarantee
// a single line with zero clipped characters, never scaling up past the CSS size.
export function FitOneLine({
  className,
  children,
  spread = false,
  dir,
}: {
  className?: string
  children: ReactNode
  spread?: boolean
  dir?: 'ltr' | 'rtl'
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLSpanElement>(null)
  const [fontPx, setFontPx] = useState<number | undefined>(undefined)
  const [wordSpacingPx, setWordSpacingPx] = useState<number | undefined>(undefined)

  useLayoutEffect(() => {
    const box = boxRef.current
    const text = textRef.current
    if (!box || !text) return
    let cancelled = false
    const MIN_PX = 9 // ~6.75pt floor — below this the text is unreadable

    const fit = () => {
      if (cancelled || !box || !text) return
      // Read the CSS-defined size as the natural maximum (never grow past it).
      text.style.fontSize = ''
      text.style.wordSpacing = ''
      // Measure content width (not the stretched block) so leftover space is real.
      text.style.display = 'inline-block'
      text.style.flex = '0 0 auto'
      text.style.width = 'max-content'
      text.style.minWidth = 'max-content'
      const basePx = parseFloat(getComputedStyle(text).fontSize)
      const cs = getComputedStyle(box)
      const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)
      const avail = box.clientWidth - padX
      if (avail <= 0 || !basePx) return
      const natural = text.getBoundingClientRect().width
      const applySpread = (contentWidth: number, atPx: number) => {
        const raw = text.textContent ?? ''
        const spaces = (raw.match(/\s+/g) ?? []).length
        const extra = avail - contentWidth
        // Cap gaps so justified lines stay readable; leftover may stay at the end.
        const maxGap = atPx * 0.22
        setWordSpacingPx(spaces > 0 && extra > 0.5 ? Math.min(extra / spaces, maxGap) : undefined)
        text.style.display = 'block'
        text.style.flex = ''
        text.style.width = '100%'
        text.style.minWidth = ''
      }

      if (natural <= avail) {
        if (spread) {
          // Grow slightly toward the line width before spacing words.
          const maxGrow = basePx * 1.03
          let growPx = basePx
          if (natural < avail * 0.97) {
            growPx = Math.min(maxGrow, (basePx * avail) / natural * 0.985)
            text.style.fontSize = `${growPx}px`
            // Nudge down if growth overshoots.
            let guard = 0
            while (text.getBoundingClientRect().width > avail && growPx > basePx && guard < 40) {
              growPx -= 0.4
              text.style.fontSize = `${growPx}px`
              guard++
            }
          }
          const grew = growPx > basePx + 0.2
          setFontPx(grew ? growPx : undefined)
          applySpread(text.getBoundingClientRect().width, growPx)
        } else {
          setFontPx(undefined)
          setWordSpacingPx(undefined)
          text.style.display = ''
          text.style.flex = ''
          text.style.width = ''
          text.style.minWidth = ''
        }
        return
      }
      // Proportional first guess with a 1% safety margin, then verify & nudge down.
      let px = Math.max(MIN_PX, ((basePx * avail) / natural) * 0.99)
      text.style.fontSize = `${px}px`
      let guard = 0
      while (text.getBoundingClientRect().width > avail && px > MIN_PX && guard < 60) {
        px -= 0.5
        text.style.fontSize = `${px}px`
        guard++
      }
      setFontPx(px)
      if (spread) {
        applySpread(text.getBoundingClientRect().width, px)
      } else {
        setWordSpacingPx(undefined)
        text.style.display = ''
        text.style.flex = ''
        text.style.width = ''
        text.style.minWidth = ''
      }
    }

    fit()
    // Re-fit once the real font has loaded (its glyph metrics differ from fallback).
    let raf = 0
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) raf = requestAnimationFrame(fit)
      })
    }
    const ro = new ResizeObserver(() => fit())
    ro.observe(box)
    return () => {
      cancelled = true
      if (raf) cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [children, dir, spread])

  const textStyle: CSSProperties | undefined =
    fontPx || wordSpacingPx != null || spread
      ? {
          ...(fontPx ? { fontSize: `${fontPx}px` } : null),
          ...(wordSpacingPx != null ? { wordSpacing: `${wordSpacingPx}px` } : null),
          ...(spread ? { display: 'block', width: '100%' } : null),
        }
      : undefined

  return (
    <div ref={boxRef} className={className} dir={dir}>
      <span ref={textRef} style={textStyle}>
        {children}
      </span>
    </div>
  )
}

type TermsToken = { text: string; bold?: boolean }

function balanceTermsTokens(tokens: TermsToken[], lineCount: number): TermsToken[][] {
  if (tokens.length === 0 || lineCount < 1) return []
  if (lineCount === 1) return [tokens]

  const weights = tokens.map((token) => Math.max(1, token.text.length + 1))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const target = total / lineCount
  const lines: TermsToken[][] = []
  let current: TermsToken[] = []
  let weight = 0

  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!
    const tokenWeight = weights[index]!
    const remainingLines = lineCount - lines.length
    const remainingTokens = tokens.length - index
    const wouldOverflow = current.length > 0 && weight + tokenWeight > target * 1.05

    if (wouldOverflow && remainingLines > 1 && remainingTokens >= remainingLines) {
      lines.push(current)
      current = []
      weight = 0
    }

    current.push(token)
    weight += tokenWeight
  }

  if (current.length) lines.push(current)

  while (lines.length > lineCount) {
    const last = lines.pop()!
    lines[lines.length - 1]!.push(...last)
  }

  return lines
}

function renderTermsTokens(tokens: TermsToken[]): ReactNode {
  return tokens.map((token, index) => (
    <Fragment key={`${token.text}-${index}`}>
      {index > 0 ? ' ' : null}
      {token.bold ? <b>{token.text}</b> : token.text}
    </Fragment>
  ))
}

/** Split fixed contract terms across N lines and spread each line to full width. */
function FitJustifiedTerms({
  className,
  tokens,
  lineCount,
}: {
  className?: string
  tokens: TermsToken[]
  lineCount: number
}) {
  const lines = useMemo(() => balanceTermsTokens(tokens, lineCount), [tokens, lineCount])

  return (
    <div className={className}>
      {lines.map((line, index) => (
        <FitOneLine key={index} className="ic-terms-line" spread>
          {renderTermsTokens(line)}
        </FitOneLine>
      ))}
    </div>
  )
}

const INSTALLMENT_TERMS_TOKENS: TermsToken[] = [
  { text: 'الرجاء' },
  { text: 'الالتزام' },
  { text: 'بسداد' },
  { text: 'الأقساط' },
  { text: 'المستحقة' },
  { text: 'دفعها' },
  { text: 'في' },
  { text: 'الموعد' },
  { text: 'المحدد' },
  { text: 'لتجنب' },
  { text: 'فرض' },
  { text: 'غرامة' },
  { text: '10 جنيهات', bold: true },
  { text: 'لكل' },
  { text: 'يوم' },
  { text: 'تأخير،' },
  { text: 'وفي' },
  { text: 'حالة' },
  { text: 'تأخير' },
  { text: 'دفع' },
  { text: 'القسط' },
  { text: 'ثلاثة أيام', bold: true },
  { text: 'فسوف' },
  { text: 'يتم' },
  { text: 'فقد' },
  { text: 'إشارة' },
  { text: 'الجهاز' },
  { text: 'أو' },
  { text: 'تعطيل' },
  { text: 'المركبة.' },
  { text: 'وفي' },
  { text: 'حالة' },
  { text: 'استرجاع' },
  { text: 'الجهاز' },
  { text: 'للشركة' },
  { text: 'يلتزم' },
  { text: 'العميل' },
  { text: 'بدفع' },
  { text: '25%', bold: true },
  { text: 'من' },
  { text: 'قيمة' },
  { text: 'الجهاز' },
  { text: 'كاش' },
  { text: 'ويتم' },
  { text: 'دفع' },
  { text: '350', bold: true },
  { text: 'سوفت' },
  { text: 'وير' },
  { text: 'ويتم' },
  { text: 'دفع' },
  { text: '150', bold: true },
  { text: 'جنية' },
  { text: 'رسوم' },
  { text: 'فك' },
  { text: 'ويطبق' },
  { text: 'نسبة' },
  { text: 'الفوائد' },
  { text: '200', bold: true },
  { text: 'جنية' },
  { text: 'لكل' },
  { text: 'شهر' },
  { text: 'مع' },
  { text: 'دفع' },
  { text: 'حق' },
  { text: 'أي' },
  { text: 'اجزاء' },
  { text: 'تالفة' },
  { text: 'للجهاز،' },
  { text: 'ولا' },
  { text: 'يحق' },
  { text: 'للعميل' },
  { text: 'استرجاع' },
  { text: 'الجهاز' },
  { text: 'بعد' },
  { text: 'مرور' },
  { text: '29 يوم', bold: true },
]

const CASH_TERMS_TOKENS: TermsToken[] = [
  { text: 'في' },
  { text: 'حالة' },
  { text: 'إسترجاع' },
  { text: 'الجهاز' },
  { text: 'للشركة' },
  { text: 'يلتزم' },
  { text: 'العميل' },
  { text: 'بدفع' },
  { text: '25%', bold: true },
  { text: 'من' },
  { text: 'سعر' },
  { text: 'الجهاز' },
  { text: 'رسوم' },
  { text: 'فتح' },
  { text: 'الإشتراك' },
  { text: 'ويتم' },
  { text: 'دفع' },
  { text: '575', bold: true },
  { text: 'سوفت' },
  { text: 'وير' },
  { text: 'للجهاز' },
  { text: 'ويتم' },
  { text: 'دفع' },
  { text: '200', bold: true },
  { text: 'جنية' },
  { text: 'رسوم' },
  { text: 'فك' },
  { text: 'ويطبق' },
  { text: 'نسبة' },
  { text: 'الفوائد' },
  { text: '250', bold: true },
  { text: 'جنية' },
  { text: 'لكل' },
  { text: 'شهر' },
  { text: 'مع' },
  { text: 'دفع' },
  { text: 'حق' },
  { text: 'أي' },
  { text: 'أجزاء' },
  { text: 'تالفة' },
  { text: 'للجهاز' },
  { text: 'ولا' },
  { text: 'يحق' },
  { text: 'للعميل' },
  { text: 'إسترجاع' },
  { text: 'الجهاز' },
  { text: 'بعد' },
  { text: 'مرور' },
  { text: '14 يوم', bold: true },
]

const INSTALLMENT_ROWS_PER_COLUMN = 12

function renderTableCol(rows: InstallmentTableCell[], startNumber: number, colKey: string) {
  const padded = Array.from({ length: INSTALLMENT_ROWS_PER_COLUMN }, (_, index) => rows[index])
  return (
    <div key={colKey} className="ic-tcol">
      <div className="ic-trow ic-trow--head">
        <span className="ic-tnum">م</span>
        <span className="ic-tcell">استحقاق</span>
        <span className="ic-tcell">المبلغ</span>
        <span className="ic-tcell">سداد</span>
      </div>
      {padded.map((cell, index) => {
        const num = startNumber + index
        return (
          <div key={num} className="ic-trow">
            <span className="ic-tnum">{num}</span>
            <span className="ic-tcell">{cell?.due ?? ''}</span>
            <span className="ic-tcell">{cell?.amount ?? ''}</span>
            <span className="ic-tcell">{cell?.paid ?? ''}</span>
          </div>
        )
      })}
    </div>
  )
}

export function InstallmentContractDocument({ invoice, lineId }: InstallmentContractDocumentProps) {
  const signerName = displayPersonName(useAuthStore((s) => s.user?.name))
  const customer = invoice.customer
  const line = resolveInvoiceLine(invoice, lineId)
  const isInstallment = !usesCashContractTemplate(line, invoice)
  const plan = resolveLinePlan(line, invoice)
  const installmentRows = buildInstallmentRows(line, invoice)
  const installmentCount = Math.max(
    plan?.installment_count ?? 0,
    plan?.items?.length ?? 0,
    installmentRows.length,
  )
  const tableCols = installmentTableColumnCount(installmentCount || 1)
  const renewalType = line?.renewal_type ?? invoice.renewal_type
  const renewalDate = line?.subscription_renewal_date ?? invoice.subscription_renewal_date
  const { paid: paidDisplay, balance: balanceDisplay, installationShare } = line
    ? lineFinancialSummary(line, invoice)
    : {
        paid: Number(invoice.paid_amount ?? 0),
        balance: Number(invoice.balance_due ?? 0),
        installationShare: 0,
      }
  const feesDisplay = installationShare
  const downPaymentDisplay = Number(plan?.down_payment ?? 0)

  const deviceSuffix =
    invoice.lines && invoice.lines.length > 1 && line
      ? ` — جهاز ${invoice.lines.indexOf(line) + 1}`
      : ''

  const isRenewal = invoice.contract_kind === 'subscription_renewal'
  const isPermanentRenewal = renewalType === 'permanent'
  const isCancelledInvoice = invoice.contract_status === 'cancelled'
  const isRejectedInvoice = invoice.review_status === 'rejected'
  const actualCollectionMethod = resolveCollectionPaymentMethod(invoice)
  const collectionMethodLabel = collectionPaymentMethodLabel(actualCollectionMethod, 'كاش')
  const isWalletOrTransfer = Boolean(actualCollectionMethod && actualCollectionMethod !== 'cash')
  const renewalDisplay =
    renewalType === 'permanent'
      ? renewalTypeLabels.permanent
      : fmtDMY(renewalDate ?? undefined)

  const renewalStatusSuffix = isCancelledInvoice
    ? ' (ملغى)'
    : isRejectedInvoice
      ? ' (مرفوض)'
      : ''

  const contractTitle = isRenewal
    ? isInstallment
      ? `تجديد إشتراك قسط${renewalStatusSuffix}`
      : isWalletOrTransfer
        ? `تجديد إشتراك — ${collectionMethodLabel}${renewalStatusSuffix}`
        : `تجديد إشتراك كاش${renewalStatusSuffix}`
    : isInstallment
      ? `عقد تقسيط${deviceSuffix}`
      : isWalletOrTransfer
        ? `عقد ${collectionMethodLabel}${deviceSuffix}`
        : `عقد كاش${deviceSuffix}`
  // Always show the renewal creation/execution date (never a stacked future expiry date).
  const renewalExecutionDateRaw =
    invoice.invoice_date ??
    invoice.confirmed_at?.slice(0, 10) ??
    new Date().toISOString().slice(0, 10)
  const renewalDateObj = new Date(renewalExecutionDateRaw)
  const renewalDateLabel = Number.isNaN(renewalDateObj.getTime())
    ? fmtDMY(renewalExecutionDateRaw)
    : `${renewalDateObj.getDate()} / ${renewalDateObj.getMonth() + 1} / ${renewalDateObj.getFullYear()}`
  const renewalPaidFull =
    !isCancelledInvoice &&
    !isRejectedInvoice &&
    (invoice.payment_status === 'paid' ||
      (Number(invoice.total ?? 0) > 0 && Number(invoice.paid_amount ?? 0) + 0.009 >= Number(invoice.total ?? 0)))
  const renewalPaidStatusLabel = isCancelledInvoice
    ? '( ملغى )'
    : isRejectedInvoice
      ? '( مرفوض )'
      : renewalPaidFull
        ? '( خالص )'
        : Number(invoice.paid_amount ?? 0) > 0
          ? '( مدفوع جزئيًا )'
          : '( غير مدفوع )'
  const renewalPaidHeading = isCancelledInvoice || isRejectedInvoice
    ? 'حالة التعاقد'
    : renewalPaidFull
      ? 'تم دفع المبلغ'
      : 'حالة السداد'
  const renewalFeeAmount =
    line?.line_total != null && line.line_total !== ''
      ? line.line_total
      : paidDisplay
  const discountSummary = resolveLineDiscountSummary(line, invoice)
  const discountPercent = discountSummary.discountPercent
  const currentSerial = resolveSerial(line, customer)
  const sourceDeviceSerial =
    invoice.source_invoice?.lines?.find((l) => !l.service_id && l.serial_number)?.serial_number?.trim() ?? ''
  const physicalSerial = line?.product_unit?.physical_serial?.trim() || sourceDeviceSerial
  const hasChangedSerial = Boolean(physicalSerial && currentSerial && physicalSerial !== currentSerial)

  const installmentAmount =
    plan?.installment_amount != null
      ? Number(plan.installment_amount)
      : plan && line
        ? Math.floor(
            ((Number(line.line_total ?? 0) - Number(plan.down_payment ?? 0)) /
              Math.max(1, Number(plan.installment_count ?? 1))) *
              100,
          ) / 100
        : 0
  const scheduleCount = Number(plan?.installment_count ?? 0)
  const financedForPrint = Number(line?.line_total ?? invoice.total ?? 0) - downPaymentDisplay
  const lastInstallmentAmount = plan?.items?.length
    ? Number(plan.items[plan.items.length - 1].amount)
    : Math.max(0, Math.round((financedForPrint - installmentAmount * Math.max(0, scheduleCount - 1)) * 100) / 100)
  const scheduleUnit = plan?.interval_type === 'weekly' ? 'أسبوع' : 'شهر'
  const installmentIntervalLabel =
    plan?.interval_type === 'weekly' ? 'قسط اسبوعي' : 'قسط شهري'
  const installmentDurationLabel =
    scheduleCount > 0 ? `${scheduleCount} ${scheduleUnit}` : ''
  const scheduleLabel =
    isInstallment && scheduleCount > 0
      ? `${fmtContractMoney(installmentAmount, false)} لمدة ${scheduleCount} ${scheduleUnit}${lastInstallmentAmount !== installmentAmount ? `، والأخير ${fmtContractMoney(lastInstallmentAmount, false)}` : ''}`
      : ''
  const renewalInstallmentCount = Math.max(
    scheduleCount,
    plan?.items?.length ?? 0,
    installmentRows.length,
    4,
  )
  const renewalInstallments = Array.from({ length: renewalInstallmentCount }, (_, index) => {
    const item = plan?.items?.[index]
    const amount =
      item?.amount != null && item.amount !== ''
        ? fmtAmount(item.amount)
        : index < scheduleCount && installmentAmount > 0
          ? fmtAmount(installmentAmount)
          : ''
    return {
      amount,
      due: amount ? (installmentRows[index]?.due ?? '') : '',
      paid: amount ? (installmentRows[index]?.paid ?? '') : '',
    }
  })
  const hasDenseRenewalInstallments = renewalInstallments.length > 4
  const phone2Value = customer?.phone_2?.trim() || ''

  const vehicleTypeKey = line?.vehicle_type || invoice.vehicle_type || ''
  const vehicleTypeLabel = vehicleTypeKey
    ? (vehicleTypeLabels[vehicleTypeKey] ?? vehicleTypeKey)
    : ''
  const plateLetters =
    vehicleTypeKey === 'tuk_tuk'
      ? (line?.chassis_number?.trim() || invoice.chassis_number?.trim() || '')
      : (line?.vehicle_plate_letters?.trim() || invoice.vehicle_plate_letters?.trim() || '')
  const plateNumbers =
    vehicleTypeKey === 'tuk_tuk'
      ? (line?.engine_number?.trim() || invoice.engine_number?.trim() || '')
      : (line?.vehicle_plate_numbers?.trim() || invoice.vehicle_plate_numbers?.trim() || '')

  const cashField = (label: string, value: ReactNode, opts?: { dir?: 'ltr' | 'rtl' }) => (
    <div className="ic-cash-cell">
      <span className="ic-field-diamond">◆</span>
      <span className="ic-field-label">{label}</span>
      <span className="ic-field-value" dir={opts?.dir}>
        {value}
      </span>
    </div>
  )

  const renewalField = (label: string, value: ReactNode, opts?: { dir?: 'ltr' | 'rtl' }) => (
    <div className="ic-renewal-field">
      <span className="ic-renewal-field-label">{label}</span>
      <span className="ic-renewal-field-value" dir={opts?.dir}>
        <span className="ic-renewal-field-text">{value || ''}</span>
      </span>
    </div>
  )

  return (
    <article
      className={`installment-contract${isRenewal ? ' installment-contract--renewal' : ''}`}
    >
      <div className="ic-frame">
        <ContractPrintBorder src="/contract-frame.svg" />
        <ContractPrintHeader
          title={contractTitle}
          branchLabel={branchLabel(invoice)}
        />

        {isRenewal ? (
          <div className="ic-renewal-container">
            <div className="ic-renewal-fields">
              {renewalField('السيد /', customer?.name ?? '')}
              {renewalField('اسم المستخدم /', resolveUsername(line, customer), { dir: 'ltr' })}
              {hasChangedSerial ? (
                <>
                  {renewalField('السيريال الأساسي /', physicalSerial, { dir: 'ltr' })}
                  {renewalField('السيريال الجديد /', currentSerial, { dir: 'ltr' })}
                </>
              ) : (
                renewalField('السيريال /', currentSerial, { dir: 'ltr' })
              )}
              {renewalField('الموبايل 1 /', customer?.phone ?? '', { dir: 'ltr' })}
              {phone2Value ? renewalField('الموبايل 2 /', phone2Value, { dir: 'ltr' }) : null}
            </div>

            <div className="ic-renewal-date-row">
              <span className="ic-renewal-date-label">تاريخ تجديد الاشتراك :</span>
              <span className="ic-renewal-date-value" dir="ltr">
                {renewalDateLabel}
              </span>
            </div>

            {!isInstallment ? (
              <div className="ic-renewal-cash-pay">
                <div className="ic-renewal-cash-fee">
                  <div className="ic-renewal-cash-fee-row ic-renewal-cash-fee-row--method">
                    تجديد اشتراك ( {collectionMethodLabel} )
                  </div>
                  <div className="ic-renewal-cash-fee-row">
                    <span>رسوم تجديد الاشتراك (</span>
                    <span dir="ltr">{fmtAmount(renewalFeeAmount)}</span>
                    <span>)</span>
                  </div>
                </div>
                <div className="ic-renewal-cash-paid">
                  <span className="ic-renewal-cash-paid-heading">{renewalPaidHeading}</span>
                  <span className={`ic-renewal-cash-paid-badge${renewalPaidFull ? ' is-paid' : ' is-muted'}`}>
                    {renewalPaidStatusLabel}
                  </span>
                </div>
              </div>
            ) : (
              <div className="ic-renewal-table">
                <div className="ic-renewal-table-right">
                  <div className="ic-renewal-badge-header">ملخص التقسيط</div>
                  <div className="ic-renewal-pay-details">
                    <div className="ic-renewal-summary-item">
                      <span>تم دفع</span>
                      <strong dir="ltr">{fmtAmount(paidDisplay)}</strong>
                    </div>
                    <div className="ic-renewal-summary-item">
                      <span>المتبقي</span>
                      <strong dir="ltr">{fmtAmount(balanceDisplay)}</strong>
                    </div>
                    <div className="ic-renewal-summary-item">
                      <span>{installmentIntervalLabel}</span>
                      <strong dir="ltr">{fmtAmount(installmentAmount)}</strong>
                    </div>
                    <div className="ic-renewal-summary-item">
                      <span>مدة التقسيط</span>
                      <strong>{installmentDurationLabel || '—'}</strong>
                    </div>
                  </div>
                </div>

                <div className="ic-renewal-table-left">
                  <div className="ic-renewal-badge-header">بيان الأقساط</div>
                  <div
                    className={`ic-renewal-grid-boxes${
                      hasDenseRenewalInstallments ? ' ic-renewal-grid-boxes--dense' : ''
                    }`}
                  >
                    {renewalInstallments.map((cell, index) => (
                      <div className="ic-renewal-box" key={index}>
                        <span>القسط {index + 1}</span>
                        <strong dir="ltr">{cell.amount || '—'}</strong>
                        {cell.amount ? (
                          <>
                            <div className="ic-renewal-box-meta">
                              <span>استحقاق</span>
                              <span className="ic-renewal-box-due" dir="ltr">
                                {cell.due || '—'}
                              </span>
                            </div>
                            <div className="ic-renewal-box-meta">
                              <span>تاريخ السداد</span>
                              <span className="ic-renewal-box-due" dir="ltr">
                                {cell.paid || '—'}
                              </span>
                            </div>
                          </>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {discountSummary.discountAmount > 0 && (
              <div className="ic-renewal-discount-box">
                <div className="ic-renewal-discount-item">
                  <span className="ic-renewal-discount-label">المبلغ قبل الخصم :</span>
                  <span className="ic-renewal-discount-value" dir="ltr">
                    {fmtAmount(discountSummary.gross)}
                  </span>
                </div>
                <div className="ic-renewal-discount-item">
                  <span className="ic-renewal-discount-label">الخصم :</span>
                  <span className="ic-renewal-discount-value" dir="ltr">
                    {fmtAmount(discountSummary.discountAmount)}
                    {discountPercent > 0 ? ` (${fmtAmount(discountPercent)}%)` : ''}
                  </span>
                </div>
                <div className="ic-renewal-discount-item">
                  <span className="ic-renewal-discount-label">المبلغ بعد الخصم :</span>
                  <span className="ic-renewal-discount-value" dir="ltr">
                    {fmtAmount(discountSummary.net)}
                  </span>
                </div>
              </div>
            )}

            <div className="ic-renewal-note-section">
              <div className="ic-renewal-note-title">ملحوظة</div>
              <div className="ic-renewal-note-text">
                {isPermanentRenewal
                  ? 'تجديد الاشتراك مرة واحدة مدى الحياة.'
                  : 'قيمة تجديد الاشتراك السنوى هى 25% من سعر الجهاز كاش فى وقت تجديده.'}
              </div>
            </div>

            <div className="ic-renewal-signatures">
              <div className="ic-renewal-signature-col ic-renewal-signature-col--right">
                <div className="ic-signature-role">امضاء المسئول</div>
                <div className="ic-renewal-signature-line">
                  {signerName ? <span className="ic-signature-name">{signerName}</span> : null}
                </div>
              </div>
              <div className="ic-renewal-signature-col ic-renewal-signature-col--left">
                <div className="ic-signature-role">مدير الفرع</div>
                <div className="ic-renewal-signature-line" />
              </div>
            </div>
          </div>
        ) : !isInstallment ? (
          <>
            <div className="ic-main ic-main--cash">
              <div className="ic-cash-grid">
                <div className="ic-cash-col">
                  {cashField('السيد :', customer?.name ?? '')}
                  {cashField('رقم العميل :', customer?.phone ?? '', { dir: 'ltr' })}
                  {cashField('رقم الشريحة :', resolveSim(line, customer), { dir: 'ltr' })}
                  {cashField('اسم المستخدم :', resolveUsername(line, customer))}
                  {cashField('السيريال :', resolveSerial(line, customer), { dir: 'ltr' })}
                </div>
                <div className="ic-cash-col">
                  {cashField('تاريخ التعاقد :', fmtDMY(invoice.invoice_date))}
                  {cashField('تاريخ تجديد اشتراك القمر الاصطناعي :', renewalDisplay)}
                  {cashField('تم دفع مبلغ :', fmtAmount(paidDisplay), { dir: 'ltr' })}
                  {discountPercent > 0
                    ? cashField('نسبة الخصم :', `${fmtAmount(discountPercent)}%`, { dir: 'ltr' })
                    : null}
                  {cashField('الفني :', resolveTechnician(line, invoice))}
                  {cashField('نوع المركبة :', vehicleTypeLabel)}
                  <div className="ic-cash-cell ic-cash-cell--split">
                    <span className="ic-field-diamond">◆</span>
                    <span className="ic-field-label">حروف المركبة :</span>
                    <span className="ic-field-value" dir="rtl">
                      {plateLetters}
                    </span>
                    <span className="ic-field-label">رقم المركبة :</span>
                    <span className="ic-field-value" dir="ltr">
                      {plateNumbers}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="ic-cash-below">
              <div className="ic-cash-notes">
                <span className="ic-note-pill">ملحوظة هامة</span>
                <span className="ic-note-text">
                  قيمة تجديد الاشتراك السنوى هى 25% من سعر الجهاز كاش فى وقت تجديده
                </span>
              </div>

              <FitJustifiedTerms className="ic-terms" tokens={CASH_TERMS_TOKENS} lineCount={3} />

              <FitOneLine className="ic-warning ic-warning--line">
                برجاء الإلتزام بشحن الباقة السنوية أو الشهرية الخاصة بالشريحة لتجنب إيقاف الشريحة وفقد
                إشارة الجهاز وإلزامك لعمل سوفت وير
              </FitOneLine>
              <div className="ic-warning-row">
                <FitOneLine className="ic-warning ic-warning--line">
                  برجاء الإلتزام بموعد تجديد الاشتراك السنوي للجهاز لتجنب عمل سوفت وير
                </FitOneLine>
                <FitOneLine className="ic-warning ic-warning--line">
                  برجاء الحفاظ على الرقم السرى لتجنب دفع 150 جنية رسوم ريسيت
                </FitOneLine>
              </div>

              <div className="ic-alert-grid">
                <div className="ic-alert-box ic-alert-box--theft">
                  <p style={{ textAlign: 'center' }}>
                    في حالة السرقة يلتزم العميل بالإتصال بخدمة الطوارئ فوراً في نفس وقت السرقة للحصول
                    على أسرع اتجاهات المركبة المسروقة وسرعة تحديد موقعها
                    <br />
                    <span className="ic-alert-warn is-red">تحذير هام</span>
                    ممنوع إرسال أمر إيقاف للمركبة في حالة السرقة لعدم لفت انتباه السارق بوجود جهاز
                    تحكم
                  </p>
                </div>
                <div className="ic-alert-badge">
                  <span>تنبيه</span>
                  <span>هام</span>
                </div>
                <div className="ic-alert-box">
                  <p style={{ textAlign: 'center' }}>
                    على العميل الإلتزام بسرعة التحرك في إتجاه المركبة المسروقة لتجنب إعطاء وقت للسارق
                    للوصول الى الجهاز أو فك الضفيرة كاملة والشركة غير مسئولة عن أى مشكلة نتيجة تأخر
                    الوصول الى المركبة أو أى مشاكل تخص تغطية الشبكات
                  </p>
                </div>
              </div>

              <div className="ic-signatures">
                <div>
                  توقيع الموظف <span className="ic-sign-name">{signerName}</span>
                </div>
                <div>
                  توقيع العميل بعد الموافقة على بنود العقد / <span className="ic-sign-line" />
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className={`ic-main ic-main--table-cols-${tableCols}`}>
              <div className="ic-fields">
                <div className="ic-field-row">
                  <span className="ic-field-diamond">◆</span>
                  <span className="ic-field-label">السيد :</span>
                  <FitOneLine className="ic-field-value">
                    {customer?.name ?? ''}
                  </FitOneLine>
                </div>
                <div className="ic-field-row">
                  <span className="ic-field-diamond">◆</span>
                  <span className="ic-field-label">الرقم القومي :</span>
                  <FitOneLine className="ic-field-value" dir="ltr">
                    {customer?.national_id ?? ''}
                  </FitOneLine>
                </div>
                <div className="ic-field-row">
                  <span className="ic-field-diamond">◆</span>
                  <span className="ic-field-label">رقم العميل 1 :</span>
                  <FitOneLine className="ic-field-value" dir="ltr">
                    {customer?.phone ?? ''}
                  </FitOneLine>
                </div>
                <div className="ic-field-row">
                  <span className="ic-field-diamond">◆</span>
                  <span className="ic-field-label">رقم العميل 2 :</span>
                  <FitOneLine className="ic-field-value" dir="ltr">
                    {customer?.phone_2 ?? ''}
                  </FitOneLine>
                </div>
                <div className="ic-field-row">
                  <span className="ic-field-diamond">◆</span>
                  <span className="ic-field-label">رقم الشريحة :</span>
                  <FitOneLine className="ic-field-value" dir="ltr">
                    {resolveSim(line, customer)}
                  </FitOneLine>
                </div>
                <div className="ic-field-row">
                  <span className="ic-field-diamond">◆</span>
                  <span className="ic-field-label">اسم المستخدم :</span>
                  <FitOneLine className="ic-field-value">
                    {resolveUsername(line, customer)}
                  </FitOneLine>
                </div>
                <div className="ic-field-row">
                  <span className="ic-field-diamond">◆</span>
                  <span className="ic-field-label">السريال :</span>
                  <FitOneLine className="ic-field-value" dir="ltr">
                    {resolveSerial(line, customer)}
                  </FitOneLine>
                </div>
              </div>

              <div className="ic-table-wrap">
                <div className="ic-table-title">بيان تقسيط</div>
                <div className={`ic-table-grid ic-table-grid--cols-${tableCols}`}>
                  {Array.from({ length: tableCols }, (_, i) =>
                    renderTableCol(
                      installmentRows.slice(
                        i * INSTALLMENT_ROWS_PER_COLUMN,
                        (i + 1) * INSTALLMENT_ROWS_PER_COLUMN,
                      ),
                      i * INSTALLMENT_ROWS_PER_COLUMN + 1,
                      `installment-col-${i}`,
                    ),
                  )}
                </div>
              </div>
            </div>

            <div className="ic-below">
            <div className="ic-summary">
              <div className="ic-srow ic-srow--meta">
                <span className="ic-srow-item ic-srow-item--date">
                  <span className="ic-pill-label">تم التعاقد يوم</span>
                  <span className="ic-pill ic-pill--date">{fmtDMYWeekday(invoice.invoice_date)}</span>
                </span>
                <span className="ic-srow-item ic-srow-item--tech">
                  <span className="ic-pill-label">الفني</span>
                  <span className="ic-pill ic-pill--sm">{resolveTechnician(line, invoice)}</span>
                </span>
              </div>

              <div className="ic-srow ic-srow--money">
                <span className="ic-srow-item ic-srow-item--amount">
                  <span className="ic-pill-label">الإجمالي بالرسوم</span>
                  <span className="ic-pill ic-pill--num-sm">
                    {fmtAmount(Number(line?.line_total ?? 0) + feesDisplay || Number(invoice.total ?? 0) - Number(invoice.transportation_fee ?? 0))}
                  </span>
                </span>
                <span className="ic-srow-item ic-srow-item--amount">
                  <span className="ic-pill-label">رسوم</span>
                  <span className="ic-pill ic-pill--num-sm">{fmtAmount(feesDisplay)}</span>
                </span>
                <span className="ic-srow-item ic-srow-item--amount">
                  <span className="ic-pill-label">مقدم</span>
                  <span className="ic-pill ic-pill--num-sm">{fmtAmount(downPaymentDisplay)}</span>
                </span>
                {discountPercent > 0 ? (
                  <span className="ic-srow-item ic-srow-item--amount">
                    <span className="ic-pill-label">نسبة الخصم</span>
                    <span className="ic-pill ic-pill--num-sm" dir="ltr">
                      {fmtAmount(discountPercent)}%
                    </span>
                  </span>
                ) : null}
                <span className="ic-srow-item ic-srow-item--amount">
                  <span className="ic-pill-label">متبقى مبلغ</span>
                  <span className="ic-pill ic-pill--num-sm">{fmtAmount(balanceDisplay)}</span>
                </span>
              </div>

              <div className="ic-srow ic-srow--fill">
                {scheduleLabel ? (
                  <span className="ic-pill ic-pill--schedule">{scheduleLabel}</span>
                ) : null}
                <span className="ic-exclude-pill">
                  {renewalType === 'permanent' ? 'شامل تجديد الاشتراك' : 'غير شامل تجديد الاشتراك'}
                </span>
                <span className="ic-srow-item">
                  <span className="ic-pill-label">المركبة</span>
                  <span className="ic-pill ic-pill--sm ic-pill--vehicle">{resolveVehicle(line, invoice)}</span>
                </span>
              </div>

              <div className="ic-srow ic-srow--renewal">
                <span className="ic-pill ic-pill--renewal-date">
                  <span className="ic-renewal-in-pill">تاريخ تجديد اشتراك الجهاز</span>
                  {renewalDisplay}
                </span>
                <span className="ic-note-pill">ملحوظة هامة</span>
                <FitOneLine className="ic-note-text">
                  قيمة تجديد الاشتراك السنوى هى 25% من سعر الجهاز كاش فى وقت تجديده
                </FitOneLine>
              </div>
            </div>

            <FitJustifiedTerms
              className="ic-terms"
              tokens={INSTALLMENT_TERMS_TOKENS}
              lineCount={4}
            />

            <FitOneLine className="ic-warning ic-warning--line">
              برجاء الإلتزام بشحن الباقة السنوية أو الشهرية الخاصة بالشريحة لتجنب إيقاف الشريحة وفقد
              إشارة الجهاز وإلزامك لعمل سوفت وير
            </FitOneLine>
            <div className="ic-warning-row">
              <FitOneLine className="ic-warning ic-warning--line">
                برجاء الإلتزام بموعد تجديد الاشتراك السنوي للجهاز لتجنب عمل سوفت وير
              </FitOneLine>
              <FitOneLine className="ic-warning ic-warning--line">
                برجاء الحفاظ على الرقم السرى لتجنب دفع 150 جنية رسوم ريسيت
              </FitOneLine>
            </div>

            <div className="ic-alert-grid">
              <div className="ic-alert-box ic-alert-box--theft">
                <p>
                  في حالة السرقة يلتزم العميل بالإتصال بخدمة الطوارئ فوراً في نفس وقت السرقة للحصول على
                  أسرع اتجاهات المركبة المسروقة وسرعة تحديد موقعها
                </p>
                <span className="ic-alert-warn is-red">تحذير هام</span>
                <p>
                  ممنوع إرسال أمر إيقاف للمركبة في حالة السرقة لعدم لفت انتباه السارق بوجود جهاز تحكم
                </p>
              </div>
              <div className="ic-alert-badge">
                <span>تنبيه</span>
                <span>هام</span>
              </div>
              <div className="ic-alert-box">
                <p>
                  على العميل الإلتزام بسرعة التحرك في إتجاه المركبة المسروقة لتجنب إعطاء وقت للسارق
                  للوصول الى الجهاز أو فك الضفيرة كاملة والشركة غير مسئولة عن أى مشكلة نتيجة تأخر
                  الوصول الى المركبة أو أى مشاكل تخص تغطية الشبكات
                </p>
              </div>
            </div>

            <div className="ic-signatures">
              <div>
                توقيع الموظف <span className="ic-sign-name">{signerName}</span>
              </div>
              <div>
                توقيع العميل بعد الموافقة على بنود العقد / <span className="ic-sign-line" />
              </div>
            </div>
            </div>
          </>
        )}

        <ContractPrintFooter reference={invoice.invoice_number} printedAt={fmtPrintStamp()} />
      </div>
    </article>
  )
}
