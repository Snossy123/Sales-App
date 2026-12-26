export function formatMoney(n?: string | number | null): string {
  return Number(n ?? 0).toLocaleString('ar-EG', {
    numberingSystem: 'latn',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function lifecycleStatusLabel(status?: string | null): string {
  switch (status) {
    case 'reviewed':
      return 'تمت المراجعة'
    case 'approved':
      return 'معتمد'
    case 'paid':
      return 'تم الصرف'
    case 'closed':
      return 'مغلق ومقفل'
    case 'reversed':
      return 'معكوس'
    case 'finalized':
      return 'نهائي'
    case 'draft':
    default:
      return 'مسودة'
  }
}

export function paymentStatusLabel(status?: string | null): string {
  return status === 'paid' ? 'مدفوع' : 'مستحق'
}

export function payoutMethodLabel(method?: string | null): string {
  switch (method) {
    case 'cash':
      return 'نقدي'
    case 'whatsapp':
    case 'wallet':
    case 'vodafone_cash':
    case 'instapay':
      return 'واتساب / محفظة'
    case 'bank':
    case 'bank_transfer':
    case 'transfer':
      return 'تحويل'
    default:
      return 'غير محدد'
  }
}

export function movementStatusLabel(status?: string | null, consumedRef?: string | null): string {
  switch (status) {
    case 'draft':
      return 'مسودة'
    case 'cancelled':
      return 'ملغى'
    case 'consumed':
      return consumedRef ? `مستهلك (${consumedRef})` : 'مستهلك'
    case 'approved':
    default:
      return 'معتمد'
  }
}

export function payrollGroupStatusLabel(status?: string | null): string {
  switch (status) {
    case 'finalized':
      return 'نهائي'
    case 'closed':
      return 'مغلق'
    case 'draft':
    default:
      return 'مسودة'
  }
}
