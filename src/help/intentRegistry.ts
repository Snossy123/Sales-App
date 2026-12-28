import type { DemoRole } from '../api/types'
import { getUserRole, userHasPermission } from '../lib/access'
import { isModuleEnabled } from '../lib/moduleVisibility'
import type { OptionalModuleKey } from '../lib/moduleVisibility'
import { canAccessRoute } from '../lib/permissions'
import { isKnownPermission } from './knownPermissions'
import type { HelpAccessContext } from './types'
import type { TourId } from '../tours/types'

export type HelpIntentId =
  | 'contract-create'
  | 'subscription-renew'
  | 'ownership-transfer'
  | 'installment-collect'
  | 'customer-create'
  | 'device-exchange-return'
  | 'problem-maintenance'
  | 'inventory-add'
  | 'leave-request'
  | 'payroll-monthly'

export interface HelpIntent {
  id: HelpIntentId
  titleAr: string
  titleEn: string
  breadcrumbAr: string
  suggestedQuestionAr: string
  /** MSA, Egyptian colloquial, and English synonyms for deterministic matching. */
  keywords: string[]
  route: string
  /** Static safe query params that select the right page mode (never user PII). */
  routeParams?: Record<string, string>
  /** Optional safe context keys this target page respects. */
  preserveContext?: Array<'branch_id' | 'department_id'>
  tourId: TourId
  guideArticleId: string
  guideSection?: 'goal' | 'beforeStart' | 'steps' | 'verify' | 'impactWarning' | 'errors'
  roles: DemoRole[]
  permissions: string[]
  permissionMode: 'any' | 'all'
  modules: OptionalModuleKey[]
  relatedIntentIds: HelpIntentId[]
}

/**
 * Single source of truth for the 10 priority GPS guided tasks.
 * Shared across Chatbot, Contextual Help Guide, and Guided Tours.
 */
export const HELP_INTENT_REGISTRY: readonly HelpIntent[] = [
  {
    id: 'contract-create',
    titleAr: 'تعاقد جديد',
    titleEn: 'New Contract',
    breadcrumbAr: 'قسم التعاقدات ← تعاقد جديد',
    suggestedQuestionAr: 'أعمل تعاقد إزاي؟',
    keywords: [
      'تعاقد جديد',
      'اعمل تعاقد',
      'عمل تعاقد',
      'عقد جديد',
      'تعاقد',
      'عقد',
      'عقود',
      'تعاقدات',
      'عايز ابيع',
      'بيع جهاز',
      'ابيع جهاز',
      'فاتوره جديده',
      'فاتوره',
      'نقطه البيع',
      'تقسيط جهاز',
      'pos',
      'new contract',
      'contract',
      'sale',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'contract-create',
    guideArticleId: 'pos-contract',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['customer-create', 'subscription-renew', 'ownership-transfer'],
  },
  {
    id: 'subscription-renew',
    titleAr: 'تجديد اشتراك',
    titleEn: 'Renew Subscription',
    breadcrumbAr: 'قسم التعاقدات ← تعاقد جديد ← تجديد اشتراك',
    suggestedQuestionAr: 'أجدد اشتراك إزاي؟',
    keywords: [
      'تجديد اشتراك',
      'تجدد اشتراك',
      'اجدد اشتراك',
      'جدد اشتراك',
      'تجديد',
      'اشتراك',
      'اشتراكات',
      'تجديد باقه',
      'باقه سنويه',
      'تجديد سنوي',
      'اشتراك سنوي',
      'اشتراك مدي الحياه',
      'تمديد اشتراك',
      'renew subscription',
      'renewal',
      'renew',
      'subscription',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'subscription_renewal' },
    tourId: 'subscription-renew',
    guideArticleId: 'subscription-renewal',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['contract-create', 'ownership-transfer', 'installment-collect'],
  },
  {
    id: 'ownership-transfer',
    titleAr: 'نقل ملكية',
    titleEn: 'Ownership Transfer',
    breadcrumbAr: 'قسم التعاقدات ← تعاقد جديد ← نقل ملكية',
    suggestedQuestionAr: 'أنقل ملكية جهاز إزاي؟',
    keywords: [
      'نقل ملكيه',
      'انقل ملكيه',
      'ننقل ملكيه',
      'تحويل ملكيه',
      'تنازل',
      'تنازل عن جهاز',
      'مالك جديد',
      'بيع جهاز مستعمل',
      'تغيير مالك',
      'عقد نقل ملكيه',
      'ownership transfer',
      'transfer ownership',
      'ownership',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'ownership_transfer' },
    tourId: 'ownership-transfer',
    guideArticleId: 'ownership-transfer',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['contract-create', 'subscription-renew', 'customer-create'],
  },
  {
    id: 'installment-collect',
    titleAr: 'تحصيل قسط',
    titleEn: 'Collect Installment',
    breadcrumbAr: 'قسم الأقساط ← تحصيل الأقساط',
    suggestedQuestionAr: 'أحصّل قسط إزاي؟',
    keywords: [
      'تحصيل قسط',
      'احصل قسط',
      'حصل قسط',
      'تحصيل الاقساط',
      'تحصيل اقساط',
      'دفع قسط',
      'سداد قسط',
      'ادفع قسط',
      'اسدد قسط',
      'قسط متاخر',
      'اقساط متاخره',
      'متاخرات',
      'تحصيل',
      'قسط',
      'اقساط',
      'سداد',
      'collect installment',
      'installment',
      'collect',
      'overdue',
    ],
    route: '/installments',
    preserveContext: ['branch_id'],
    tourId: 'installment-collect',
    guideArticleId: 'installments-collection',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'collector'],
    permissions: ['installments.view'],
    permissionMode: 'all',
    modules: [],
    relatedIntentIds: ['contract-create', 'problem-maintenance', 'device-exchange-return'],
  },
  {
    id: 'customer-create',
    titleAr: 'إضافة عميل',
    titleEn: 'Add Customer',
    breadcrumbAr: 'العملاء ← إضافة عميل',
    suggestedQuestionAr: 'أضيف عميل جديد إزاي؟',
    keywords: [
      'اضافه عميل',
      'اضيف عميل',
      'عميل جديد',
      'تسجيل عميل',
      'تسجيل زبون',
      'اسجل عميل',
      'انشاء عميل',
      'اضافه زبون',
      'زبون جديد',
      'عميل',
      'عملاء',
      'add customer',
      'new customer',
      'create customer',
      'customer',
    ],
    route: '/customers/add',
    tourId: 'customer-create',
    guideArticleId: 'customers',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['customers.manage', 'customers.add'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['contract-create', 'subscription-renew', 'ownership-transfer'],
  },
  {
    id: 'device-exchange-return',
    titleAr: 'استبدال أو استرجاع جهاز',
    titleEn: 'Exchange or Return Device',
    breadcrumbAr: 'قسم المشاكل ← قائمة المشاكل',
    suggestedQuestionAr: 'أستبدل أو أسترجع جهاز إزاي؟',
    keywords: [
      'استبدال جهاز',
      'استبدل جهاز',
      'تبديل جهاز',
      'بدل جهاز',
      'تغيير جهاز',
      'استرجاع جهاز',
      'استرجع جهاز',
      'ارجاع جهاز',
      'رجع جهاز',
      'مرتجع جهاز',
      'مرتجع',
      'استبدال',
      'استرجاع',
      'الغاء عقد',
      'فسخ تعاقد',
      'exchange',
      'replace device',
      'return device',
      'swap',
    ],
    route: '/problems',
    tourId: 'device-exchange-return',
    guideArticleId: 'contract-problems',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'reviewer', 'collector'],
    permissions: ['contract_cases.manage'],
    permissionMode: 'all',
    modules: [],
    relatedIntentIds: ['problem-maintenance', 'installment-collect', 'contract-create'],
  },
  {
    id: 'problem-maintenance',
    titleAr: 'مشكلة أو صيانة',
    titleEn: 'Problem or Maintenance',
    breadcrumbAr: 'قسم المشاكل ← قائمة المشاكل',
    suggestedQuestionAr: 'أسجّل مشكلة أو صيانة إزاي؟',
    keywords: [
      'مشكله في جهاز',
      'مشكله عقد',
      'مشاكل العقود',
      'صيانه جهاز',
      'طلب صيانه',
      'اسجل صيانه',
      'صيانه',
      'مشكله',
      'مشاكل',
      'عطل جهاز',
      'عطل',
      'الجهاز فاصل',
      'اصلاح جهاز',
      'تصليح',
      'دعم فني',
      'فني',
      'شكوي عميل',
      'maintenance',
      'problem',
      'repair',
      'issue',
      'support',
    ],
    route: '/problems',
    tourId: 'problem-maintenance',
    guideArticleId: 'contract-problems',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'reviewer', 'collector'],
    permissions: ['contract_cases.manage'],
    permissionMode: 'all',
    modules: [],
    relatedIntentIds: ['device-exchange-return', 'installment-collect', 'inventory-add'],
  },
  {
    id: 'inventory-add',
    titleAr: 'إضافة جهاز للمخزون',
    titleEn: 'Add Device to Stock',
    breadcrumbAr: 'المخزون ← تسجيل مخزون',
    suggestedQuestionAr: 'أضيف جهاز جديد للمخزون إزاي؟',
    keywords: [
      'اضافه جهاز',
      'اضيف جهاز',
      'جهاز جديد',
      'تسجيل مخزون',
      'اضافه مخزون',
      'اضيف مخزون',
      'وارد مخزون',
      'توريد اجهزه',
      'شحنه اجهزه',
      'ادخال كميه',
      'مخزون جديد',
      'مخزون',
      'add stock',
      'add device',
      'new stock',
      'stock receipt',
      'inventory',
    ],
    route: '/inventory/add',
    tourId: 'inventory-add',
    guideArticleId: 'inventory-add-stock',
    guideSection: 'steps',
    roles: ['super_admin', 'admin'],
    permissions: ['inventory.stock.add', 'inventory.stock.receipts.view'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['contract-create', 'device-exchange-return'],
  },
  {
    id: 'leave-request',
    titleAr: 'طلب إجازة',
    titleEn: 'Leave Request',
    breadcrumbAr: 'الموارد البشرية ← الإجازات',
    suggestedQuestionAr: 'أعمل طلب إجازة إزاي؟',
    keywords: [
      'طلب اجازه',
      'اعمل اجازه',
      'عايز اجازه',
      'اجازه جديده',
      'تسجيل اجازه',
      'موافقه اجازه',
      'اعتماد اجازه',
      'رصيد الاجازات',
      'اجازه',
      'اجازات',
      'leave request',
      'request leave',
      'leave',
      'vacation',
    ],
    route: '/hrm/leaves',
    tourId: 'leave-request',
    guideArticleId: 'hrm-attendance-zk',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'hr_manager'],
    permissions: ['hrm.leave.manage'],
    permissionMode: 'all',
    modules: ['hrm'],
    relatedIntentIds: ['payroll-monthly'],
  },
  {
    id: 'payroll-monthly',
    titleAr: 'رواتب الشهر',
    titleEn: 'Monthly Payroll',
    breadcrumbAr: 'الموارد البشرية ← رواتب الشهر',
    suggestedQuestionAr: 'أحسب رواتب الشهر إزاي؟',
    keywords: [
      'رواتب الشهر',
      'مرتبات الشهر',
      'مسير الرواتب',
      'مسير رواتب',
      'صرف الرواتب',
      'حساب الرواتب',
      'احسب الرواتب',
      'كشف مرتبات',
      'مرتبات الموظفين',
      'رواتب',
      'راتب',
      'مرتبات',
      'مرتب',
      'payroll',
      'monthly payroll',
      'salary',
      'salaries',
    ],
    route: '/hrm/reports',
    tourId: 'payroll-monthly',
    guideArticleId: 'hrm-payroll-reports',
    guideSection: 'steps',
    roles: ['super_admin', 'admin', 'hr_manager'],
    permissions: ['hrm.reports.view', 'hrm.payroll.manage'],
    permissionMode: 'any',
    modules: ['hrm'],
    relatedIntentIds: ['leave-request'],
  },
] as const

const INTENT_BY_ID = new Map<string, HelpIntent>(
  HELP_INTENT_REGISTRY.map((intent) => [intent.id, intent]),
)

const INTENT_BY_TOUR_ID = new Map<string, HelpIntent>(
  HELP_INTENT_REGISTRY.map((intent) => [intent.tourId, intent]),
)

export function getIntentById(id: string | null | undefined): HelpIntent | undefined {
  if (!id) return undefined
  return INTENT_BY_ID.get(id)
}

export function getIntentByTourId(tourId: string | null | undefined): HelpIntent | undefined {
  if (!tourId) return undefined
  return INTENT_BY_TOUR_ID.get(tourId)
}

export function getIntentsByGuideArticleId(articleId: string | null | undefined): HelpIntent[] {
  if (!articleId) return []
  return HELP_INTENT_REGISTRY.filter((intent) => intent.guideArticleId === articleId)
}

/**
 * Strict fail-closed access check for an intent.
 * Never exposes or opens an intent whose modules, permissions, role, or route fail.
 */
export function canAccessIntent(intent: HelpIntent, context: HelpAccessContext): boolean {
  const { user } = context
  if (!user) return false

  const enabledModules =
    context.enabledModules !== undefined
      ? context.enabledModules
      : user.organization?.enabled_modules

  for (const mod of intent.modules) {
    if (!isModuleEnabled(mod, enabledModules)) return false
  }

  if (intent.permissions.length > 0) {
    if (!Array.isArray(user.permissions) || user.permissions.length === 0) {
      // Allow only role-based fallback? No: strict fail-closed matching contextual help policy.
      return false
    }
    if (intent.permissions.some((perm) => !isKnownPermission(perm))) return false
    const allowedByPerm =
      intent.permissionMode === 'any'
        ? intent.permissions.some((perm) => userHasPermission(user, perm))
        : intent.permissions.every((perm) => userHasPermission(user, perm))
    if (!allowedByPerm) return false
  }

  if (intent.roles.length > 0) {
    const role = getUserRole(user)
    if (!intent.roles.includes(role)) return false
  }

  return canAccessRoute(intent.route, user, {
    departmentId: context.departmentId,
    departments: context.departments,
    enabledModules,
  })
}

export function getAccessibleIntents(context: HelpAccessContext): HelpIntent[] {
  return HELP_INTENT_REGISTRY.filter((intent) => canAccessIntent(intent, context))
}

export interface BuildIntentDeepLinkOptions {
  includeTour?: boolean
  branchId?: number | null
  departmentId?: number | null
}

/**
 * Builds a safe deep link preserving static mode params and whitelisted context params.
 */
export function buildIntentDeepLink(
  intent: HelpIntent,
  options: BuildIntentDeepLinkOptions = {},
): string {
  const params = new URLSearchParams()

  if (intent.routeParams) {
    for (const [key, value] of Object.entries(intent.routeParams)) {
      if (value) params.set(key, value)
    }
  }

  if (intent.preserveContext?.includes('branch_id') && options.branchId && options.branchId > 0) {
    params.set('branch_id', String(options.branchId))
  }

  if (
    intent.preserveContext?.includes('department_id') &&
    options.departmentId &&
    options.departmentId > 0
  ) {
    params.set('department_id', String(options.departmentId))
  }

  if (options.includeTour !== false) {
    params.set('tour', intent.tourId)
  }

  const query = params.toString()
  return query ? `${intent.route}?${query}` : intent.route
}
