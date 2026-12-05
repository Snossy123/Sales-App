export const paymentSourceLabels: Record<string, string> = {
  installment: 'قسط',
  external: 'تحصيل خارجي',
  down_payment: 'مقدم',
  pos_cash: 'دفعة تعاقد كاش',
  transportation_fee: 'رسوم تنقلات',
  distributor_balance: 'رصيد عمولة',
  contract_disbursement: 'أمر دفع',
  verification: 'تحقق من سجل قديم',
}

export const paymentSourceFilterOptions = Object.entries(paymentSourceLabels).map(([value, label]) => ({
  value,
  label,
}))

export const installmentPaymentSourceFilterOptions = [
  { value: 'installment', label: paymentSourceLabels.installment },
  { value: 'external', label: paymentSourceLabels.external },
  { value: 'follow_up', label: 'متابعة تحصيل' },
  { value: 'reminder', label: 'ميعاد تذكير مستحق' },
  { value: 'action', label: 'إجراء تحصيل' },
]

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
