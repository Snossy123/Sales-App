import type { TourConfig } from '../types'

export const dashboardTour: TourConfig = {
  id: 'dashboard',
  route: '/',
  steps: [
    {
      id: 'quick-actions',
      target: '[data-tour="dashboard-quick-actions"]',
      title: { ar: 'إجراءات سريعة', en: 'Quick actions' },
      content: {
        ar: 'اختصارات للمهام الأكثر استخداماً: بيع جديد، عميل جديد، مراجعة التعاقدات، وتحصيل الأقساط.',
        en: 'Shortcuts to your most common tasks: new sale, new customer, contract review, and installment collection.',
      },
      placement: 'bottom',
    },
    {
      id: 'period-filter',
      target: '[data-tour="dashboard-period-filter"]',
      title: { ar: 'الفترة ونطاق العرض', en: 'Period & display scope' },
      content: {
        ar: 'اختر الفترة الزمنية للإحصائيات وآخر العقود، وحدد نطاق عرض اللوحة (كل الفروع أو فرع محدد) بشكل مستقل عن فرع العمل.',
        en: 'Select the reporting period for metrics and recent contracts, and filter the dashboard display scope independently from your active work branch.',
      },
      placement: 'bottom',
    },
    {
      id: 'kpis',
      target: '[data-tour="dashboard-kpis"]',
      title: { ar: 'مؤشرات الأداء', en: 'Key metrics' },
      content: {
        ar: 'تابع ملخص المخزون والمبيعات والعقود والعملاء فور فتح الصفحة.',
        en: 'Track inventory, sales, contracts, and customer counts right above the fold.',
      },
      placement: 'bottom',
    },
    {
      id: 'overdue',
      target: '[data-tour="dashboard-overdue"]',
      title: { ar: 'العقود المتأخرة', en: 'Overdue contracts' },
      content: {
        ar: 'افتح القائمة لعرض العقود المتأخرة مرتبة من الأقدم استحقاقاً مع زر تحصيل سريع لكل عقد أو الانتقال لصفحة التحصيل.',
        en: 'Expand to view overdue contracts ordered earliest-due first, with a quick collect button per contract or a link to the collection page.',
      },
      placement: 'top',
      roles: ['super_admin', 'admin', 'collector'],
      requiresRoute: '/installments',
    },
  ],
}
