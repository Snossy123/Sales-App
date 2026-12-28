import type { TourLocale } from './types'

export interface TourUiLabels {
  next: string
  back: string
  skip: string
  stop: string
  finish: string
  startTour: string
  replayTour: string
  closeAria: string
  sensitiveBadge: string
  validationFallback: string
  actionHint: string
  stepOf: (current: number, total: number) => string
}

const labels: Record<TourLocale, TourUiLabels> = {
  ar: {
    next: 'التالي',
    back: 'السابق',
    skip: 'تخطي',
    stop: 'إيقاف الجولة',
    finish: 'إنهاء',
    startTour: 'ابدأ الجولة',
    replayTour: 'إعادة التور',
    closeAria: 'إغلاق الجولة',
    sensitiveBadge: 'خطوة حساسة — راجع البيانات ونفّذها بنفسك',
    validationFallback: 'يرجى إتمام هذه الخطوة أولاً قبل المتابعة.',
    actionHint: 'يمكنك تنفيذ الخطوة على العنصر المظلّل ثم الضغط على «التالي».',
    stepOf: (current, total) => `الخطوة ${current} من ${total}`,
  },
  en: {
    next: 'Next',
    back: 'Back',
    skip: 'Skip',
    stop: 'Stop Tour',
    finish: 'Finish',
    startTour: 'Start Tour',
    replayTour: 'Replay Tour',
    closeAria: 'Close tour',
    sensitiveBadge: 'Sensitive step — review and confirm manually',
    validationFallback: 'Please complete this step before continuing.',
    actionHint: 'Perform the action on the highlighted element, then click Next.',
    stepOf: (current, total) => `Step ${current} of ${total}`,
  },
}

export function getTourLabels(locale: TourLocale): TourUiLabels {
  return labels[locale]
}

export function resolveTourLocale(defaultLocale?: string | null): TourLocale {
  return defaultLocale === 'en' ? 'en' : 'ar'
}
