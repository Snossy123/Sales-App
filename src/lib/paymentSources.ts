export const paymentSourceLabels: Record<string, string> = {
  installment: 'قسط',
  external: 'تحصيل خارجي',
  down_payment: 'مقدم',
  pos_cash: 'دفعة تعاقد كاش',
  transportation_fee: 'رسوم تنقلات',
  distributor_balance: 'رصيد عمولة',
  contract_disbursement: 'استرداد استرجاع',
  verification: 'تحقق من سجل قديم',
}

export const paymentSourceFilterOptions = Object.entries(paymentSourceLabels).map(([value, label]) => ({
  value,
  label,
}))

export const installmentPaymentSourceFilterOptions = [
  { value: 'installment', label: paymentSourceLabels.installment },
  { value: 'external', label: paymentSourceLabels.external },
  { value: 'follow_up:postponed', label: 'تأجيلات' },
  { value: 'follow_up:new_payment_date', label: 'مواعيد جديدة للدفع' },
  { value: 'follow_up:no_answer', label: 'لم يتم الرد' },
  { value: 'follow_up:responded', label: 'تم الرد' },
  { value: 'reminder', label: 'ميعاد تذكير مستحق' },
  { value: 'action:portal_login_disabled', label: 'رسيت متأخر' },
  { value: 'action:portal_login_enabled', label: 'إلغاء رسيت متأخر' },
  { value: 'action:whatsapp_warning', label: 'رسالة تحذيرية' },
  { value: 'action:device_disable_note', label: 'فقد إشارة الجهاز' },
]

export function collectionSourceTagClass(label: string): string {
  if (label.startsWith('قسط') || label.startsWith('تحصيل خارجي')) {
    return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
  }
  if (label === 'تأجيلات' || label === 'مواعيد جديدة للدفع') {
    return 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
  }
  if (label === 'لم يتم الرد' || label === 'مواعيد لم يتم الرد' || label === 'لم يتم التواصل') {
    return 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-200'
  }
  if (label === 'تم الرد') {
    return 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200'
  }
  if (label === 'ميعاد تذكير مستحق') {
    return 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200'
  }
  if (label === 'رسيت متأخر' || label === 'فقد إشارة الجهاز' || label === 'رسالة تحذيرية') {
    return 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200'
  }
  if (label.startsWith('إلغاء ')) {
    return 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200'
  }
  return 'bg-surface-container-high text-on-surface ring-1 ring-inset ring-outline-variant'
}

export const paymentMethodLabels: Record<string, string> = {
  cash: 'نقدي',
  wallet: 'محفظة',
  instapay: 'إنستاباي',
  bank_transfer: 'تحويل بنكي',
  card: 'بطاقة',
  distributor_balance: 'رصيد موزع',
}

export const paymentMethodFilterOptions = Object.entries(paymentMethodLabels).map(([value, label]) => ({
  value,
  label,
}))

export interface PaymentTransferDetail {
  payment_method?: string | null
  sender_transfer_number?: string | null
  account_number?: string | null
  beneficiary_name?: string | null
  bank_name?: string | null
}

interface TransferSource {
  payment_method?: string | null
  sender_transfer_number?: string | null
  account_number?: string | null
  beneficiary_name?: string | null
  bank_name?: string | null
  collection_payment_account?: {
    phone?: string | null
    account_number?: string | null
    beneficiary_name?: string | null
    bank_name?: string | null
  } | null
}

export function extractTransferDetail(payment: TransferSource): PaymentTransferDetail | null {
  if (!payment.payment_method || payment.payment_method === 'cash') {
    return null
  }
  const account = payment.collection_payment_account
  const fromNumber = payment.sender_transfer_number?.trim() || null
  const toNumber = (payment.account_number || account?.account_number || account?.phone || '').trim() || null
  const beneficiary = (payment.beneficiary_name || account?.beneficiary_name || '').trim() || null
  const bankName = (payment.bank_name || account?.bank_name || '').trim() || null

  if (!fromNumber && !toNumber && !beneficiary) {
    return null
  }

  return {
    payment_method: payment.payment_method,
    sender_transfer_number: fromNumber,
    account_number: toNumber,
    beneficiary_name: beneficiary,
    bank_name: bankName,
  }
}
