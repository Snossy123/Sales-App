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
  // 26 POS sales-page intents from docs/gps-pos-sales-chatbot-guide-tour-script-2026-12-28.md
  | 'pos.contract.create'
  | 'pos.contract.cash'
  | 'pos.contract.installments'
  | 'pos.contract.no_down_payment'
  | 'pos.customer.add'
  | 'pos.customer.complete'
  | 'pos.customer.duplicate'
  | 'pos.source.choose'
  | 'pos.referral.reward'
  | 'pos.device.add'
  | 'pos.device.unavailable'
  | 'pos.fees'
  | 'pos.discount'
  | 'pos.payment.wallet'
  | 'pos.summary.check'
  | 'pos.suspend'
  | 'pos.suspended.resume'
  | 'pos.clear'
  | 'pos.submit'
  | 'pos.review.status'
  | 'pos.contract.correct_customer'
  | 'pos.service.renew'
  | 'pos.accessory.sell'
  | 'pos.print'
  | 'pos.my_contracts'
  | 'pos.branch.switch'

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
  /** Optional specific step ID inside the tour for deep linking (`&step=<id>`). */
  tourStepId?: string
  guideArticleId: string
  guideAnchor?: string
  guideSection?: 'goal' | 'beforeStart' | 'steps' | 'verify' | 'impactWarning' | 'errors'
  startConditionAr?: string
  expectedResultAr?: string
  /**
   * Section 8 guardrail ("لا تُعلّم الموظف سلوكًا مكسورًا"):
   * - 'blocked': do NOT present as a normal flow or auto-launch tour from chat.
   * - 'verify_required': show prominent warning reminding staff to verify before proceeding.
   */
  guardrailStatus?: 'blocked' | 'verify_required'
  guardrailWarningAr?: string
  guardrailWarningEn?: string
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
  // =========================================================================
  // 26 POS sales-page intents (docs/gps-pos-sales-chatbot-guide-tour-script-2026-12-28.md)
  // =========================================================================
  {
    id: 'pos.contract.create',
    titleAr: 'تعاقد جهاز جديد (POS)',
    titleEn: 'New POS Device Contract',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← جولة كاملة',
    suggestedQuestionAr: 'أعمل تعاقد جديد إزاي؟',
    keywords: [
      'اعمل تعاقد جديد ازاي',
      'اعمل تعاقد اجهزه',
      'العميل واقف قدامي',
      'ادخله ازاي',
      'اقفل العقد',
      'اخلص التعاقد',
      'تعاقد عميل',
      'افتح عقد',
      'تعاقد اجهزه',
      'بيع جهاز جديد',
      'pos contract create',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'صلاحية البيع الجديدة وتحديد فرع العمل النشط وتوفر جهاز متاح في الفرع.',
    expectedResultAr: 'عقد واحد برقم واضح وحالة مراجعة/دفع غير متناقضة دون تكرار.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.customer.add', 'pos.device.add', 'pos.summary.check'],
  },
  {
    id: 'pos.contract.cash',
    titleAr: 'بيع كاش كامل',
    titleEn: 'Cash Contract',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← الدفع كاش',
    suggestedQuestionAr: 'العميل هيدفع كاش كله إزاي؟',
    keywords: [
      'بيع كاش',
      'العميل هيدفع كله',
      'عقد نقدي',
      'دفع كاش كامل',
      'كاش كامل',
      'تعاقد كاش',
      'cash contract',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'payment-method',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'اختيار العميل والسيريال المتاح وتحديد كاش للجهاز.',
    expectedResultAr: 'لا أقساط ولا متبقي بعد التحصيل الصحيح، وطريقة الدفع تظهر باسمها الحقيقي.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.payment.wallet', 'pos.summary.check', 'pos.print'],
  },
  {
    id: 'pos.contract.installments',
    titleAr: 'بيع تقسيط بمقدم وأقساط',
    titleEn: 'Installment Contract',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← التقسيط',
    suggestedQuestionAr: 'القسط هيبقى كام؟',
    keywords: [
      'بيع تقسيط',
      'مقدم واقساط',
      'اقسم المبلغ',
      'عدد الاقساط',
      'القسط هيبقي كام',
      'يدفع مقدم كام',
      'احسب القسط',
      'تقسيط بمقدم',
      'installment plan',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-installments',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'اختيار عميل وجهاز وتفعيل وضع «تقسيط» مع مقدم مستوفٍ للحد الأدنى.',
    expectedResultAr: 'المقدم + مجموع الأقساط = إجمالي التعاقد ومواعيد استحقاق واضحة.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.contract.no_down_payment', 'pos.discount', 'pos.summary.check'],
  },
  {
    id: 'pos.contract.no_down_payment',
    titleAr: 'تقسيط أو تجديد بلا مقدم',
    titleEn: 'Zero Down Payment',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← تنبيه المقدم الصفري',
    suggestedQuestionAr: 'ينفع تقسيط من غير مقدم؟',
    keywords: [
      'من غير مقدم',
      'صفر مقدم',
      'بلا مقدم',
      'بدون مقدم',
      'اول قسط امتي',
      'تقسيط بدون مقدم',
      'تجديد بلا مقدم',
      'zero down payment',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-installments',
    tourStepId: 'down-payment',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'هذا المسار متوقف للتوثيق كطبيعي حتى يُحسم سلوك المراجعة والدفع.',
    expectedResultAr: 'إيقاف التوضيح كمسار طبيعي وإبلاغ الموظف بالتحقق من شرط أول دفعة.',
    guardrailStatus: 'blocked',
    guardrailWarningAr:
      'تنبيه إيقاف (بند 8.2): لا يُعلَّم التقسيط أو التجديد بلا مقدم كمسار طبيعي لأن مسار التجديد بلا مقدم سبّب تاريخيًا حالة Deadlock (لا اعتماد ولا دفع أثناء المراجعة). إذا سمح النموذج بالإتمام بلا مقدم ثم تعذر الاعتماد فهذا عطل يُبلّغ عنه.',
    guardrailWarningEn:
      'Safety stop (8.2): Zero-down-payment installment/renewal must not be taught as normal due to historical review/payment deadlock.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.contract.installments', 'pos.review.status'],
  },
  {
    id: 'pos.customer.add',
    titleAr: 'إضافة عميل من صفحة البيع',
    titleEn: 'Add Customer in POS',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← إضافة عميل',
    suggestedQuestionAr: 'أضيف عميل مش موجود إزاي؟',
    keywords: [
      'اضيف عميل مش موجود',
      'عميل مش موجود',
      'اسجل عميل جديد',
      'اضافه عميل من البيع',
      'اضافة عميل في pos',
      'add customer in pos',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-customer-add-complete',
    tourStepId: 'add-btn',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'البحث بالهاتف والاسم أولًا للتأكد من عدم وجود العميل.',
    expectedResultAr: 'تسجيل عميل جديد واختياره تلقائيًا داخل التعاقد دون فقد البيانات.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.customer.duplicate', 'pos.customer.complete'],
  },
  {
    id: 'pos.customer.complete',
    titleAr: 'استكمال بيانات العميل الناقصة',
    titleEn: 'Complete Customer Data',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← إكمال البيانات الآن',
    suggestedQuestionAr: 'بيقولي بيانات العميل ناقصة أعمل إيه؟',
    keywords: [
      'بيانات العميل ناقصه',
      'اكمال البيانات',
      'الرقم القومي ناقص',
      'العنوان ناقص',
      'بيقولي بيانات ناقصه',
      'عميل احاله ناقص',
      'اكمال بيانات العميل',
      'complete customer data',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-customer-add-complete',
    tourStepId: 'complete-btn',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'ظهور تحذير «بيانات العميل غير مكتملة» أو «بيانات عميل الترشيح ناقصة».',
    expectedResultAr: 'استكمال نفس العميل واختفاء التحذير دون إنشاء عميل مكرر أو فقد بيانات التعاقد.',
    guardrailStatus: 'verify_required',
    guardrailWarningAr:
      'تحقق حي مطلوب (بند 8.7): استكمال عميل الإحالة من نفس النافذة وعلى نفس السجل يحتاج تحققًا حيًا للتأكد من عدم فقد بيانات التعاقد أو المُحيل.',
    guardrailWarningEn:
      'Live verification required (8.7): confirm in-place referral customer completion preserves contract and referrer data.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.customer.add', 'pos.referral.reward'],
  },
  {
    id: 'pos.customer.duplicate',
    titleAr: 'تجنّب تكرار العميل والبحث بالهاتف',
    titleEn: 'Prevent Duplicate Customer',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← بحث العملاء',
    suggestedQuestionAr: 'العميل موجود مرتين أو مش لاقيه؟',
    keywords: [
      'العميل موجود مرتين',
      'الاقي العميل',
      'بحث بالهاتف',
      'عميل مكرر',
      'ادور علي عميل',
      'duplicate customer',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-customer-add-complete',
    tourStepId: 'search-first',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'فتح خانة البحث عن العميل داخل صفحة التعاقد.',
    expectedResultAr: 'العثور على العميل الأصلي بالهاتف أو الاسم قبل التفكير في إنشاء سجل جديد.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.customer.add', 'pos.customer.complete'],
  },
  {
    id: 'pos.source.choose',
    titleAr: 'اختيار مصدر التعاقد',
    titleEn: 'Choose Contract Source',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← مصدر التعاقد',
    suggestedQuestionAr: 'مصدر التعاقد يعني إيه؟',
    keywords: [
      'مصدر التعاقد يعني ايه',
      'مصدر التعاقد',
      'فرع ولا موظف ولا موزع',
      'اختار موظف المبيعات',
      'مصدر البيع',
      'احتساب التعاقد',
      'contract source',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'source',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'تحديد العميل أولًا (إن كان تابعًا لموظف قد يُحدد تلقائيًا — راجعه).',
    expectedResultAr: 'اختيار المصدر الحقيقي والطرف المقابل بدون احتساب مزدوج.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.referral.reward', 'pos.contract.create'],
  },
  {
    id: 'pos.referral.reward',
    titleAr: 'عرض الإحالة ومكافآت التركيب',
    titleEn: 'Referral Rewards',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← عروض الإحالة',
    suggestedQuestionAr: 'عرض الإحالة بيتحسب إزاي؟',
    keywords: [
      'عرض الاحاله',
      'العميل جاب عميل',
      'مكافاه تركيب',
      'رصيد عروض',
      'عروض الترشيح',
      'خصم عرض الاحاله',
      'referral reward',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'source',
    guideArticleId: 'pos-contract',
    guideAnchor: 'beforeStart',
    guideSection: 'beforeStart',
    startConditionAr: 'معرفة أن العروض مكافآت إحالة وليست خصمًا مباشرًا على سعر العقد.',
    expectedResultAr: 'توضيح أولوية الأقساط ورصيد 30 يومًا وعدم ربط العرض عند إنشاء الإحالة.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.source.choose', 'pos.customer.complete'],
  },
  {
    id: 'pos.device.add',
    titleAr: 'إضافة جهاز أو أكثر والسيريال والشريحة',
    titleEn: 'Add Devices & Serials',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← الأجهزة',
    suggestedQuestionAr: 'أضيف أكتر من جهاز وسيريال إزاي؟',
    keywords: [
      'اضيف جهاز',
      'اكتر من جهاز',
      'اختار سيريال',
      'سيريال وشريحه',
      'عدد الاجهزه',
      'مسح السيريال',
      'add device serial',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'device-count',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'تحديد فرع العمل وتوفر وحدات متاحة بعدد الأجهزة المطلوب.',
    expectedResultAr: 'عدد الأجهزة يطابق السيريالات الفريدة والمتاحة والملخص محدّث فورًا.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.device.unavailable', 'pos.fees'],
  },
  {
    id: 'pos.device.unavailable',
    titleAr: 'السيريال غير ظاهر أو مرفوض',
    titleEn: 'Unavailable Serial Troubleshooting',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← تشخيص السيريال',
    suggestedQuestionAr: 'الجهاز مش طالع أو السيريال مرفوض؟',
    keywords: [
      'السيريال مش ظاهر',
      'السيريال مش متاح',
      'الجهاز مش طالع',
      'السريال مرفوض',
      'السيريال مباع',
      'السيريال في الصيانه',
      'serial unavailable',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'device-serial',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'عدم ظهور السيريال أو رفضه عند الإدخال.',
    expectedResultAr: 'التحقق من الفرع وحالة الوحدة (مباع/عهدة/صيانة/نقل) دون أي تجاوز غير مصرح.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.branch.switch', 'pos.device.add'],
  },
  {
    id: 'pos.fees',
    titleAr: 'رسوم التركيب ورسوم التنقلات',
    titleEn: 'Installation & Transport Fees',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← الرسوم',
    suggestedQuestionAr: 'أعدّل أو ألغي رسوم التركيب والتنقلات إزاي؟',
    keywords: [
      'رسوم تركيب',
      'رسوم تنقلات',
      'الغي الرسوم',
      'مصاريف تركيب',
      'مصاريف انتقال',
      'installation fee',
      'transport fee',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'fees-discount',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'إضافة جهاز واحد على الأقل داخل النموذج.',
    expectedResultAr: 'تحديث ملخص التعاقد بنفس المبلغ (رسوم التنقلات خارج إجمالي التعاقد).',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.discount', 'pos.summary.check'],
  },
  {
    id: 'pos.discount',
    titleAr: 'تطبيق خصم والتحقق منه',
    titleEn: 'Apply & Verify Discount',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← الخصم',
    suggestedQuestionAr: 'أعمل خصم عام أو على الجهاز إزاي؟',
    keywords: [
      'اعمل خصم',
      'خصم عام',
      'خصم علي الجهاز',
      'السعر بعد الخصم',
      'خصم سالب',
      'نسبه خصم',
      'apply discount',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'fees-discount',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'إدخال سعر صحيح قبل إدخال أي خصم والتأكد من عدم ظهور قيم سالبة.',
    expectedResultAr: 'صافي موجب أو مرفوض بوضوح عند 100%/أكبر، وتطابق الملخص والحقول.',
    guardrailStatus: 'verify_required',
    guardrailWarningAr:
      'تحقق إلزامي (بند 8.1): خصومات POS ظهرت تاريخيًا بقيم سالبة وملخصات متناقضة. إن ظهر أي قسط أو إجمالي سالب رغم خصم صحيح، أوقف الإتمام وبلّغ فورًا ولا تتعامل معه كسلوك طبيعي.',
    guardrailWarningEn:
      'Mandatory check (8.1): stop immediately if any negative installment or inconsistent summary appears after applying a discount.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.fees', 'pos.summary.check', 'pos.contract.installments'],
  },
  {
    id: 'pos.payment.wallet',
    titleAr: 'الدفع محفظة أو إنستا أو تحويل بنكي',
    titleEn: 'Wallet, InstaPay & Bank Transfer',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← طريقة التحصيل',
    suggestedQuestionAr: 'أسجل دفع محفظة أو إنستا إزاي؟',
    keywords: [
      'دفع محفظه',
      'فودافون كاش',
      'دفع فودافون',
      'حول انستا',
      'انستا باي',
      'تحويل بنكي',
      'رقم التحويل',
      'wallet payment',
      'instapay',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-wallet-payment',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'وجود مبلغ مطلوب عند التعاقد وتحديد طريقة تحصيل غير نقدية.',
    expectedResultAr: 'اختيار حساب الاستلام ورقم التحويل وظهور التسمية الحقيقية (ليس «كاش»).',
    guardrailStatus: 'verify_required',
    guardrailWarningAr:
      'تحقق إلزامي (بند 8.5): ظهرت المحفظة تاريخيًا باسم «كاش» في بعض المواضع، والملغي باسم «غير مدفوع». راجع التسمية في الملخص والطباعة، وإن ظهرت «كاش» أوقف الشرح وبلّغ عن العطل.',
    guardrailWarningEn:
      'Mandatory check (8.5): verify wallet/InstaPay/bank transfer never displays as Cash in summary or print.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.print', 'pos.summary.check'],
  },
  {
    id: 'pos.summary.check',
    titleAr: 'مراجعة ملخص التعاقد والإجمالي',
    titleEn: 'Verify Contract Summary',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← ملخص التعاقد',
    suggestedQuestionAr: 'الإجمالي غلط أو عايز أعرف المتبقي؟',
    keywords: [
      'الاجماالي غلط',
      'الاجمالي غلط',
      'المطلوب عند التعاقد',
      'المتبقي كام',
      'ملخص التعاقد',
      'مراجعه الاجمالي',
      'check summary',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'summary',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'استكمال بيانات العميل والجهاز والرسوم والخصم والدفع.',
    expectedResultAr: 'تطابق الأجهزة بعد الخصم + التركيب + المطلوب الآن + الإجمالي دون قيم سالبة.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.discount', 'pos.submit'],
  },
  {
    id: 'pos.suspend',
    titleAr: 'تعليق التعاقد صراحةً',
    titleEn: 'Suspend Contract',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← تعليق التعاقد',
    suggestedQuestionAr: 'أعلّق التعاقد وأكمل بعدين إزاي؟',
    keywords: [
      'اعلق التعاقد',
      'اعلقه لبكره',
      'اكمل بعدين',
      'العميل مشي ويرجع',
      'تعليق العقد',
      'تعليق مؤقت',
      'suspend contract',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-suspend-resume',
    tourStepId: 'notes-warning',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'وجود بيانات فعلية في النموذج (لا توجد مسودة تلقائية).',
    expectedResultAr: 'حفظ صريح في قائمة «التعاقدات المعلّقة» وتفريغ الشاشة لعملية نظيفة.',
    guardrailStatus: 'verify_required',
    guardrailWarningAr:
      'تحذير عطل معروف (بند 8.6): حقل «ملاحظات التعاقد» غير محفوظ حاليًا في لقطة التعليق وقد يُفقد عند الاستئناف. انسخ أي ملاحظات مهمة خارجيًا قبل التعليق حتى يتم إصلاح العطل واختباره.',
    guardrailWarningEn:
      'Known bug warning (8.6): contract notes are currently not persisted in the suspend snapshot and are lost on resume.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.suspended.resume', 'pos.clear'],
  },
  {
    id: 'pos.suspended.resume',
    titleAr: 'استئناف أو حذف تعاقد معلّق',
    titleEn: 'Resume Suspended Contract',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← التعاقدات المعلّقة',
    suggestedQuestionAr: 'أرجع للتعاقد المعلّق إزاي؟',
    keywords: [
      'ارجع للتعاقد المعلق',
      'ارجع للي كنت بعمله',
      'التعليق اختفي',
      'احذف تعليق',
      'التعاقدات المعلقه',
      'استئناف تعاقد',
      'resume suspended',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-suspend-resume',
    tourStepId: 'suspended-list',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'التحقق من نفس المستخدم والمتصفح داخل قائمة «التعاقدات المعلّقة».',
    expectedResultAr: 'استرجاع التعاقد ومراجعة كافة الحقول والمخزون والأسعار والملاحظات قبل الإتمام.',
    guardrailStatus: 'verify_required',
    guardrailWarningAr:
      'تحذير عطل معروف (بند 8.6): عند الاستئناف تحقق من الملاحظات لأنها غير محفوظة حاليًا في لقطة التعليق؛ إذا اختفى تعليق تلقائيًا فهذا عطل يجب الإبلاغ عنه.',
    guardrailWarningEn:
      'Known bug warning (8.6): verify notes on resume as they are currently missing from the suspend snapshot.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.suspend', 'pos.submit'],
  },
  {
    id: 'pos.clear',
    titleAr: 'مسح البيانات وبدء نموذج جديد',
    titleEn: 'Clear Current Form',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← مسح البيانات',
    suggestedQuestionAr: 'أمسح البيانات وأبدأ من الأول إزاي؟',
    keywords: [
      'امسح البيانات',
      'ابدا من الاول',
      'نموذج جديد',
      'تصفير الفورم',
      'مسح الفورم',
      'clear form',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'tab-devices',
    guideArticleId: 'pos-contract',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'الضغط على «مسح البيانات» وتأكيد نافذة التأكيد.',
    expectedResultAr: 'تفريغ النموذج الحالي فقط دون مسح أي تعليق محفوظ أو عقد منشأ.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.suspend', 'pos.contract.create'],
  },
  {
    id: 'pos.submit',
    titleAr: 'إتمام التعاقد وسبب تعطّل الزر',
    titleEn: 'Submit Contract',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← إتمام التعاقد',
    suggestedQuestionAr: 'زرار الإتمام مش شغال أو مقفول؟',
    keywords: [
      'اتمم التعاقد',
      'زرار الاتمام مش شغال',
      'الزرار مقفول',
      'زر الاتمام معطل',
      'اضغط enter',
      'ضغطت مرتين',
      'submit disabled',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'submit',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'إزالة كل رسائل التحقق الحمراء ومراجعة الملخص.',
    expectedResultAr: 'الضغط مرة واحدة فقط وعدم استخدام Enter؛ إنشاء عقد واحد فقط برقم واضح.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.summary.check', 'pos.review.status', 'pos.my_contracts'],
  },
  {
    id: 'pos.review.status',
    titleAr: 'حالة المراجعة ومتى يصبح العقد نشطًا',
    titleEn: 'Contract Review Status',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← نتيجة التعاقد والمراجعة',
    suggestedQuestionAr: 'العقد بانتظار المراجعة — إمتى يبقى نشط؟',
    keywords: [
      'بانتظار المراجعه',
      'امتي يبقي نشط',
      'اعرف اتقبل',
      'حاله العقد',
      'سبب الرفض',
      'review status',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-review-result',
    tourStepId: 'status',
    guideArticleId: 'pos-contract',
    guideAnchor: 'verify',
    guideSection: 'verify',
    startConditionAr: 'بعد إرسال التعاقد وظهور رقم الفاتورة/العقد.',
    expectedResultAr: 'تمييز واضح بين «بانتظار المراجعة» و«معتمد/نشط» وعدم الخلط مع «غير مدفوع».',
    roles: ['super_admin', 'admin', 'sales', 'reviewer'],
    permissions: ['sales.invoices.view', 'review.view_contracts', 'review.view_queue', 'sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.my_contracts', 'pos.print', 'pos.contract.correct_customer'],
  },
  {
    id: 'pos.contract.correct_customer',
    titleAr: 'تصحيح عميل خاطئ بعد الإتمام',
    titleEn: 'Correct Wrong Customer',
    breadcrumbAr: 'المراجعة والتعاقدات ← تصحيح العميل',
    suggestedQuestionAr: 'اخترت عميل غلط بعد ما عملت العقد؟',
    keywords: [
      'اخترت عميل غلط',
      'اغير العميل بعد الاتمام',
      'تصحيح عميل خاطئ',
      'عميل خطا في العقد',
      'correct customer',
    ],
    route: '/invoices/review',
    tourId: 'tour-pos-review-result',
    tourStepId: 'my-contracts',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'وجود صلاحية مراجعة/تعديل مصرح بها وسبب إلزامي.',
    expectedResultAr: 'نقل العقد والسندات والأقساط والمدفوعات ذريًا دون حذف وإعادة إنشاء يدويًا.',
    roles: ['super_admin', 'admin', 'reviewer'],
    permissions: ['sales.invoices.edit', 'review.view_queue', 'review.view_detail'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.review.status', 'pos.my_contracts'],
  },
  {
    id: 'pos.service.renew',
    titleAr: 'تعاقد خدمات / تجديد اشتراك',
    titleEn: 'POS Service Renewal',
    breadcrumbAr: 'تعاقد جديد ← تجديد اشتراك (معلّق لحسم القواعد)',
    suggestedQuestionAr: 'أجدد اشتراك ساري أو منتهي إزاي؟',
    keywords: [
      'اجدد اشتراك ساري',
      'تجديد اشتراك منتهي',
      'تعاقد خدمات تجديد',
      'سعر التجديد',
      '825',
      'تمديد اشتراك ساري',
      'pos renew service',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'subscription_renewal' },
    tourId: 'tour-pos-renewal',
    guideArticleId: 'pos-contract',
    guideAnchor: 'errors',
    guideSection: 'errors',
    startConditionAr: 'هذا الشرح متوقف للنشر الكامل حتى تُحسم قاعدة السعر وتاريخ التجديد ويُتحقق من التمديد حيًا.',
    expectedResultAr: 'إظهار تنبيه إيقاف واضح دون تثبيت قاعدة 825 مقابل 25% كحقيقة نهائية.',
    guardrailStatus: 'blocked',
    guardrailWarningAr:
      'تنبيه إيقاف (بند 8.3 و8.4): قاعدة تاريخ وسعر التجديد (من اليوم مقابل الانتهاء، 825 ثابت مقابل 25%) غير محسومة نهائيًا من العميل، والتمديد النشط يحتاج تحققًا حيًا لعدم تكرار السيريال. لا يُنشر هذا المسار كدليل نهائي قبل الحسم والاختبار.',
    guardrailWarningEn:
      'Safety stop (8.3 & 8.4): renewal price/date rule is not finalized and active extension needs live verification against duplicates.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos.services', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.payment.wallet', 'pos.review.status'],
  },
  {
    id: 'pos.accessory.sell',
    titleAr: 'بيع إكسسوار بدون جهاز',
    titleEn: 'Sell Accessory',
    breadcrumbAr: 'التعاقدات ← بيع إكسسوار',
    suggestedQuestionAr: 'أبيع إكسسوار من غير جهاز إزاي؟',
    keywords: [
      'ابيع اكسسوار',
      'بيع اكسسوار',
      'بيع من غير جهاز',
      'اكسسوارات',
      'باكدج اكسسوار',
      'sell accessory',
    ],
    route: '/sales/accessories',
    tourId: 'tour-pos-accessory',
    guideArticleId: 'sales-accessories',
    guideAnchor: 'steps',
    guideSection: 'steps',
    startConditionAr: 'صلاحية بيع الإكسسوارات واختيار المخزن من الشريط العلوي.',
    expectedResultAr: 'إتمام بيع إكسسوار فقط دون إنشاء عقد جهاز أو مهمة تركيب أو اشتراك.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.accessories', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.contract.create', 'pos.my_contracts'],
  },
  {
    id: 'pos.print',
    titleAr: 'طباعة العقد والتأكد من طريقة الدفع والتاريخ',
    titleEn: 'Print Contract Document',
    breadcrumbAr: 'تعاقد جديد (أجهزة) ← طباعة العقد',
    suggestedQuestionAr: 'أطبع العقد إزاي؟ والتاريخ أو نوع الدفع غلط؟',
    keywords: [
      'اطبع العقد',
      'طباعه كاش',
      'طباعه محفظه',
      'طباعه تقسيط',
      'التاريخ غلط في الطباعه',
      'print contract',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-review-result',
    tourStepId: 'print',
    guideArticleId: 'pos-contract',
    guideAnchor: 'verify',
    guideSection: 'verify',
    startConditionAr: 'إتمام التعاقد وظهور رابط الطباعة لكل جهاز.',
    expectedResultAr: 'فتح مستند العقد الصحيح بالتاريخ الفعلي واسم طريقة الدفع الحقيقي.',
    guardrailStatus: 'verify_required',
    guardrailWarningAr:
      'تحقق قبل تسليم العميل (بند 8.5): تأكد أن المحفظة/إنستا/التحويل لا تظهر باسم «كاش» في المطبوع وأن تاريخ العقد صحيح.',
    guardrailWarningEn:
      'Check before handing to customer (8.5): confirm non-cash methods do not print as Cash.',
    roles: ['super_admin', 'admin', 'sales', 'reviewer'],
    permissions: ['sales.invoices.view', 'review.view_contracts', 'sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.payment.wallet', 'pos.review.status'],
  },
  {
    id: 'pos.my_contracts',
    titleAr: 'تعاقداتي (عقود الموظف)',
    titleEn: 'My Contracts',
    breadcrumbAr: 'تعاقد جديد ← تعاقداتي',
    suggestedQuestionAr: 'أشوف تعاقداتي اللي عملتها إزاي؟',
    keywords: [
      'تعاقداتي',
      'العقود اللي عملتها',
      'عقودي',
      'فواتيري',
      'my contracts',
    ],
    route: '/invoices/mine',
    tourId: 'tour-pos-review-result',
    tourStepId: 'my-contracts',
    guideArticleId: 'pos-contract',
    guideAnchor: 'verify',
    guideSection: 'verify',
    startConditionAr: 'تسجيل الدخول بحساب الموظف بصلاحية عرض التعاقدات.',
    expectedResultAr: 'عرض عقود الموظف الحالي للتحقق من عدم التكرار والحالة والطباعة.',
    roles: ['super_admin', 'admin', 'sales', 'reviewer'],
    permissions: ['sales.invoices.view', 'review.view_contracts'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.review.status', 'pos.print'],
  },
  {
    id: 'pos.branch.switch',
    titleAr: 'تغيير فرع العمل قبل البيع',
    titleEn: 'Switch Working Branch',
    breadcrumbAr: 'الشريط العلوي ← فرع العمل',
    suggestedQuestionAr: 'أغير فرع العمل إزاي؟ الجهاز في فرع تاني',
    keywords: [
      'اغير فرع العمل',
      'تبديل فرع العمل',
      'الجهاز في فرع تاني',
      'فرع تاني',
      'مخزون فرع تاني',
      'switch work branch',
    ],
    route: '/pos',
    routeParams: { contract_kind: 'new_contract' },
    tourId: 'tour-pos-contract-create',
    tourStepId: 'work-branch',
    guideArticleId: 'pos-contract',
    guideAnchor: 'beforeStart',
    guideSection: 'beforeStart',
    startConditionAr: 'امتلاك صلاحية الوصول للفرع المطلوب من قائمة فرع العمل أعلى الشاشة.',
    expectedResultAr: 'تحديث عدّادات الأجهزة والمخزون المتاح لتعكس الفرع المختار قبل أي بيع.',
    roles: ['super_admin', 'admin', 'sales'],
    permissions: ['sales.pos.new', 'sales.pos'],
    permissionMode: 'any',
    modules: [],
    relatedIntentIds: ['pos.device.unavailable', 'pos.contract.create'],
  },
] as const

const INTENT_BY_ID = new Map<string, HelpIntent>(
  HELP_INTENT_REGISTRY.map((intent) => [intent.id, intent]),
)

const INTENT_BY_TOUR_ID = new Map<string, HelpIntent>()
for (const intent of HELP_INTENT_REGISTRY) {
  if (!INTENT_BY_TOUR_ID.has(intent.tourId)) {
    INTENT_BY_TOUR_ID.set(intent.tourId, intent)
  }
}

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
  includeStep?: boolean
  branchId?: number | null
  departmentId?: number | null
}

/**
 * Builds a safe deep link preserving static mode params, tour/step params, and whitelisted context params.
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
    if (options.includeStep !== false && intent.tourStepId) {
      params.set('step', intent.tourStepId)
    }
  }

  const query = params.toString()
  return query ? `${intent.route}?${query}` : intent.route
}
