import type { TourConfig } from '../types'
import { posTour } from './pos.tour'

/**
 * 10 priority task-guided tours mapped 1:1 from HELP_INTENT_REGISTRY.
 * Every sensitive action (save / collect / approve / delete / submit) only highlights
 * and warns the user — tours NEVER execute actions on behalf of the user.
 */

export const contractCreateTour: TourConfig = {
  id: 'contract-create',
  route: '/pos',
  guideArticleId: 'pos-contract',
  steps: [
    {
      id: 'kind',
      target: '[data-tour="pos-contract-kind"]',
      title: { ar: 'تأكد من نوع الخدمة', en: 'Confirm contract type' },
      content: {
        ar: 'تأكد أن خيار «تعاقد جديد» محدد قبل البدء في إدخال بيانات العميل والأجهزة.',
        en: 'Make sure "New contract" is selected before entering customer and device details.',
      },
      placement: 'bottom',
      optional: true,
    },
    ...posTour.steps.map((step) => ({
      ...step,
      guideArticleId: 'pos-contract',
      ...(step.id === 'customer'
        ? {
            waitForAction: { event: 'click' as const },
          }
        : {}),
      ...(step.id === 'submit'
        ? {
            sensitive: true,
            content: {
              ar: 'راجع العميل والسيريال والمقدم وتواريخ الأقساط جيداً. عند التأكد اضغط «إتمام البيع» بنفسك — يخصم الجهاز من المخزون فوراً.',
              en: 'Review customer, serial, down payment, and schedule carefully. When ready, click Complete Sale yourself — this deducts stock immediately.',
            },
          }
        : {}),
    })),
  ],
}

export const subscriptionRenewTour: TourConfig = {
  id: 'subscription-renew',
  route: '/pos',
  guideArticleId: 'subscription-renewal',
  steps: [
    {
      id: 'renewal-kind',
      target: '[data-tour="pos-kind-subscription_renewal"]',
      title: { ar: 'وضع تجديد الاشتراك', en: 'Subscription renewal mode' },
      content: {
        ar: 'أنت الآن في وضع «تجديد اشتراك». هذا الوضع لا يخصم جهازاً جديداً من المخزون.',
        en: 'You are in "Subscription Renewal" mode. This does not deduct a new device from stock.',
      },
      placement: 'bottom',
      optional: true,
    },
    {
      id: 'renewal-customer',
      target: '[data-tour="pos-customer"]',
      title: { ar: 'اختر العميل', en: 'Select customer' },
      content: {
        ar: 'ابحث عن العميل بالاسم أو رقم الموبايل (أو اضغط إضافة عميل إن لم يكن مسجلاً).',
        en: 'Search for the customer by name or phone (or add a new customer if missing).',
      },
      placement: 'bottom',
      waitForAction: { event: 'click' },
    },
    {
      id: 'renewal-device',
      target: '[data-tour="pos-renewal-device"]',
      title: { ar: 'اختيار أو تسجيل الجهاز', en: 'Select or register device' },
      content: {
        ar: 'اختر جهاز العميل المسجل، أو اضغط «تسجيل جهاز غير موجود في السيستم» لإدخال السيريال والشريحة واسم المستخدم مرة واحدة.',
        en: 'Pick a registered device, or register an external/legacy device once with its serial, SIM, and username.',
      },
      placement: 'bottom',
      waitTimeoutMs: 3000,
    },
    {
      id: 'renewal-submit',
      target: '[data-tour="pos-submit"]',
      title: { ar: 'مراجعة وتأكيد التجديد', en: 'Review and confirm renewal' },
      content: {
        ar: 'راجع نوع الاشتراك (سنوي / مدى الحياة) والكوبونات إن وجدت، ثم اضغط تأكيد الحفظ بنفسك.',
        en: 'Review the renewal plan and any valid coupon, then confirm saving manually.',
      },
      placement: 'top',
      sensitive: true,
    },
  ],
}

export const ownershipTransferTour: TourConfig = {
  id: 'ownership-transfer',
  route: '/pos',
  guideArticleId: 'ownership-transfer',
  steps: [
    {
      id: 'transfer-kind',
      target: '[data-tour="pos-kind-ownership_transfer"]',
      title: { ar: 'وضع نقل الملكية', en: 'Ownership transfer mode' },
      content: {
        ar: 'تم تفعيل وضع «نقل ملكية». سيُنقل الجهاز والأقساط المتبقية من المالك السابق إلى المالك الجديد.',
        en: '"Ownership Transfer" mode is active. Remaining installments transfer to the new owner.',
      },
      placement: 'bottom',
      optional: true,
    },
    {
      id: 'transfer-source',
      target: '[data-tour="pos-transfer-source"]',
      title: { ar: 'تحديد العقد المصدر', en: 'Select source contract' },
      content: {
        ar: 'ابحث عن العقد الأصلي بالسيريال أو العميل أو رقم الفاتورة (أو أدخل بيانات الجهاز القديم إن لم يكن مسجلاً).',
        en: 'Search for the original contract by serial, customer, or invoice number.',
      },
      placement: 'bottom',
      optional: true,
      waitTimeoutMs: 3000,
    },
    {
      id: 'transfer-new-owner',
      target: '[data-tour="pos-customer"]',
      title: { ar: 'اختيار المالك الجديد', en: 'Select new owner' },
      content: {
        ar: 'العميل الذي تختاره هنا هو «المالك الجديد» الذي ستنتقل إليه ملكية الجهاز والأقساط المتبقية.',
        en: 'The customer selected here is the new owner receiving the device and remaining installments.',
      },
      placement: 'bottom',
      waitForAction: { event: 'click' },
    },
    {
      id: 'transfer-submit',
      target: '[data-tour="pos-submit"]',
      title: { ar: 'مراجعة واعتماد نقل الملكية', en: 'Review and approve transfer' },
      content: {
        ar: 'راجع رسوم النقل والأقساط المرحّلة جيداً. التنفيذ يجمد العقد المصدر — اضغط الاعتماد بنفسك فقط بعد التأكد.',
        en: 'Double-check transfer fees and carried installments. Confirming freezes the source contract — submit manually.',
      },
      placement: 'top',
      sensitive: true,
    },
  ],
}

export const installmentCollectTour: TourConfig = {
  id: 'installment-collect',
  route: '/installments',
  guideArticleId: 'installments-collection',
  steps: [
    {
      id: 'filters',
      target: '[data-tour="installments-filters"]',
      title: { ar: 'البحث وتصفية الأقساط', en: 'Search & filter installments' },
      content: {
        ar: 'ابحث باسم العميل أو رقم العقد أو صفِّ حسب الحالة (متأخر، مستحق قريباً، قادم).',
        en: 'Search by customer or contract, or filter by status (overdue, due soon, upcoming).',
      },
      placement: 'bottom',
      waitTimeoutMs: 3000,
    },
    {
      id: 'list',
      target: '[data-tour="installments-list"]',
      title: { ar: 'اختر القسط المطلوب تحصيله', en: 'Choose installment to collect' },
      content: {
        ar: 'اضغط زر «تحصيل» بجانب القسط لفتح لوحة التحصيل. تأكد أن العقد غير معلق بسبب مشكلة أو تصالح مفتوح.',
        en: 'Click "Collect" next to an installment to open the collection panel.',
      },
      placement: 'top',
      waitForAction: { event: 'click' },
      waitTimeoutMs: 3500,
    },
    {
      id: 'panel',
      target: '[data-tour="installments-panel"]',
      title: { ar: 'إدخال المبلغ وطريقة السداد', en: 'Enter amount & payment method' },
      content: {
        ar: 'راجع المتبقي والغرامة، ثم أدخل المبلغ واختر طريقة التحصيل (نقدي/محفظة/انستا/تحويل مع حساب التحويل).',
        en: 'Check remaining balance and late fee, then enter amount and payment method.',
      },
      placement: 'left',
      optional: true,
      waitTimeoutMs: 4000,
    },
    {
      id: 'confirm',
      target: '[data-tour="installments-confirm"]',
      title: { ar: 'تأكيد التحصيل بنفسك', en: 'Confirm collection manually' },
      content: {
        ar: 'النظام لا ينفذ التحصيل نيابةً عنك. بعد مراجعة المبلغ وطريقة الدفع اضغط تأكيد التحصيل واطبع الإيصال.',
        en: 'The tour never executes payment. Review details, click Confirm Collection yourself, then print the receipt.',
      },
      placement: 'top',
      sensitive: true,
      optional: true,
      waitTimeoutMs: 4000,
    },
  ],
}

export const customerCreateTour: TourConfig = {
  id: 'customer-create',
  route: '/customers/add',
  guideArticleId: 'customers',
  steps: [
    {
      id: 'basic',
      target: '[data-tour="customer-form-basic"]',
      title: { ar: 'بيانات العميل الأساسية', en: 'Basic customer details' },
      content: {
        ar: 'أدخل اسم العميل الثلاثي ورقم الهاتف والرقم القومي والعنوان. تأكد من عدم تكرار العميل مسبقاً.',
        en: 'Enter customer full name, phone, national ID, and address. Verify no duplicate exists.',
      },
      placement: 'bottom',
      validate: {
        selector: '[data-tour="customer-form-basic"] input[required]',
        rule: 'nonEmpty',
      },
      validationMessage: {
        ar: 'أدخل اسم العميل في الحقل المطلوب قبل الانتقال للخطوة التالية.',
        en: 'Please enter the customer name before moving to the next step.',
      },
    },
    {
      id: 'guarantor',
      target: '[data-tour="customer-form-guarantor"]',
      title: { ar: 'الضامن (اختياري)', en: 'Guarantor (optional)' },
      content: {
        ar: 'إذا كان التعاقد يتطلب ضامناً اختر «ضامن» وأكمل بياناته، أو اتركها «بدون ضامن».',
        en: 'If a guarantor is required, toggle "Guarantor" and fill in details, or keep "No Guarantor".',
      },
      placement: 'top',
      optional: true,
    },
    {
      id: 'submit',
      target: '[data-tour="customer-form-submit"]',
      title: { ar: 'حفظ بيانات العميل', en: 'Save customer' },
      content: {
        ar: 'راجع رقم الهاتف والبيانات المطلوبة ثم اضغط «حفظ العميل» بنفسك لفتح ملفه.',
        en: 'Review the phone number and required fields, then click Save Customer yourself.',
      },
      placement: 'top',
      sensitive: true,
    },
  ],
}

export const deviceExchangeReturnTour: TourConfig = {
  id: 'device-exchange-return',
  route: '/problems',
  guideArticleId: 'contract-problems',
  steps: [
    {
      id: 'quick',
      target: '[data-tour="problems-quick-filters"]',
      title: { ar: 'متابعة الحالات المفتوحة', en: 'Track open cases' },
      content: {
        ar: 'استخدم بطاقات الملخص للوصول السريع لحالات الاستبدال والاسترجاع المفتوحة أو التي تجاوزت 48 ساعة.',
        en: 'Use summary cards to jump quickly to open exchange/return cases or SLA alerts.',
      },
      placement: 'bottom',
      waitTimeoutMs: 3000,
    },
    {
      id: 'filters',
      target: '[data-tour="problems-filters"]',
      title: { ar: 'تصفية الاستبدال والاسترجاع', en: 'Filter exchange & return' },
      content: {
        ar: 'اختر «النوع» (استبدال أو استرجاع) وابحث باسم العميل أو رقم العقد أو السيريال.',
        en: 'Choose "Type" (exchange or return) and search by customer, contract, or serial.',
      },
      placement: 'bottom',
      waitForAction: { event: 'input' },
      optional: true,
    },
    {
      id: 'table',
      target: '[data-tour="problems-table"]',
      title: { ar: 'مراجعة الحالة وإتمامها', en: 'Review & finalize case' },
      content: {
        ar: 'افتح قائمة «إجراءات» بجانب الحالة لاستكمال الاستبدال بالسيريال الجديد أو تسوية الاسترجاع. القرار المالي والمخزني يتم بتأكيدك فقط.',
        en: 'Open "Actions" next to a case to finalize exchange or return settlement. Financial/stock impact requires your confirmation.',
      },
      placement: 'top',
      sensitive: true,
      waitTimeoutMs: 3500,
    },
  ],
}

export const problemMaintenanceTour: TourConfig = {
  id: 'problem-maintenance',
  route: '/problems',
  guideArticleId: 'contract-problems',
  steps: [
    {
      id: 'quick',
      target: '[data-tour="problems-quick-filters"]',
      title: { ar: 'لوحة متابعة المشاكل', en: 'Problems overview' },
      content: {
        ar: 'راجع عدد المشاكل المفتوحة والحالات المتأخرة لتحديد أولوية الدعم الفني والصيانة.',
        en: 'Review open issues and overdue cases to prioritize technical support and maintenance.',
      },
      placement: 'bottom',
      waitTimeoutMs: 3000,
    },
    {
      id: 'filters',
      target: '[data-tour="problems-filters"]',
      title: { ar: 'البحث حسب السبب أو الحالة', en: 'Filter by reason or status' },
      content: {
        ar: 'صفِّ حسب «السبب الفرعي» (مثل: عطل جهاز، تركيب، شريحة/شبكة) أو ابحث برقم العقد/السيريال.',
        en: 'Filter by sub-reason (device fault, installation, SIM/network) or search by contract/serial.',
      },
      placement: 'bottom',
      optional: true,
    },
    {
      id: 'table',
      target: '[data-tour="problems-table"]',
      title: { ar: 'متابعة حالة العقد والدعم', en: 'Follow up contract case' },
      content: {
        ar: 'راجع آخر ملاحظة وعمر المشكلة، واستخدم إجراءات الصف لتحديث الحالة أو تسجيل مكالمة مع العميل.',
        en: 'Check the latest note and age, then use row actions to update status or log a customer call.',
      },
      placement: 'top',
      sensitive: true,
      waitTimeoutMs: 3500,
    },
  ],
}

export const inventoryAddTour: TourConfig = {
  id: 'inventory-add',
  route: '/inventory/add',
  guideArticleId: 'inventory-add-stock',
  steps: [
    {
      id: 'steps',
      target: '[data-tour="inventory-add-steps"]',
      title: { ar: 'دورة إضافة وتوزيع المخزون', en: 'Stock workflow overview' },
      content: {
        ar: 'تُسجَّل الأجهزة أولاً في المخزون المركزي للإدارة، ثم تُوزَّع على الفروع قبل البيع من POS.',
        en: 'Devices are added to central administration stock first, then distributed to branches before POS sales.',
      },
      placement: 'bottom',
    },
    {
      id: 'form',
      target: '[data-tour="inventory-add-form"]',
      title: { ar: 'اختيار الإدارة والكمية', en: 'Choose department & quantity' },
      content: {
        ar: 'اختر الإدارة المستهدفة وأدخل عدد الأجهزة الصحيح (قيمة موجبة).',
        en: 'Pick the target department and enter a valid positive quantity.',
      },
      placement: 'bottom',
      validate: {
        selector: '#add-stock-department',
        rule: 'selectedValue',
      },
      validationMessage: {
        ar: 'اختر الإدارة من القائمة أولاً قبل المتابعة.',
        en: 'Please select a department before continuing.',
      },
    },
    {
      id: 'submit',
      target: '[data-tour="inventory-add-submit"]',
      title: { ar: 'تأكيد تسجيل المخزون', en: 'Confirm adding stock' },
      content: {
        ar: 'تسجيل الوارد يزيد رصيد المخزون المركزي فوراً. راجع الكمية واضغط «تسجيل المخزون» بنفسك.',
        en: 'Adding stock immediately increases central balance. Verify quantity and submit manually.',
      },
      placement: 'top',
      sensitive: true,
    },
  ],
}

export const leaveRequestTour: TourConfig = {
  id: 'leave-request',
  route: '/hrm/leaves',
  guideArticleId: 'hrm-attendance-zk',
  steps: [
    {
      id: 'create-btn',
      target: '[data-tour="leaves-create-btn"]',
      title: { ar: 'إنشاء طلب إجازة', en: 'Create leave request' },
      content: {
        ar: 'اضغط زر «طلب إجازة» لفتح نافذة تسجيل طلب جديد للموظف.',
        en: 'Click "Leave Request" to open the new leave request modal.',
      },
      placement: 'bottom',
      waitForAction: { event: 'click' },
    },
    {
      id: 'filters',
      target: '[data-tour="leaves-filters"]',
      title: { ar: 'تصفية طلبات الإجازة', en: 'Filter leave requests' },
      content: {
        ar: 'صفِّ الطلبات حسب الحالة: بانتظار الموافقة، معتمدة، مرفوضة، أو ملغاة.',
        en: 'Filter requests by status: pending, approved, rejected, or cancelled.',
      },
      placement: 'bottom',
      optional: true,
    },
    {
      id: 'table',
      target: '[data-tour="leaves-table"]',
      title: { ar: 'مراجعة واعتماد الإجازات', en: 'Review & approve leaves' },
      content: {
        ar: 'اعتماد أو رفض الإجازة يؤثر على الحضور ومسير الرواتب — نفّذ الاعتماد أو الرفض بنفسك بعد مراجعة الرصيد.',
        en: 'Approving or rejecting leave affects attendance and payroll — review balance and confirm manually.',
      },
      placement: 'top',
      sensitive: true,
      waitTimeoutMs: 3000,
    },
  ],
}

export const payrollMonthlyTour: TourConfig = {
  id: 'payroll-monthly',
  route: '/hrm/reports',
  guideArticleId: 'hrm-payroll-reports',
  steps: [
    {
      id: 'period',
      target: '[data-tour="payroll-period"]',
      title: { ar: 'اختيار شهر أو نطاق الرواتب', en: 'Select payroll period' },
      content: {
        ar: 'اختر الشهر والسنة (أو فعّل «نطاق مخصص») لضبط فترة حساب الرواتب بدقة.',
        en: 'Choose month and year (or custom range) to set the payroll calculation period.',
      },
      placement: 'bottom',
    },
    {
      id: 'tabs',
      target: '[data-tour="payroll-tabs"]',
      title: { ar: 'خطوات مسير الرواتب', en: 'Payroll workspace tabs' },
      content: {
        ar: 'تنقّل بين الحساب والمعاينة وسجل الرواتب وصرف المسيرات والدفتر اليومي.',
        en: 'Switch between calculation/preview, records, pay runs, and daily ledger.',
      },
      placement: 'bottom',
    },
    {
      id: 'content',
      target: '[data-tour="payroll-content"]',
      title: { ar: 'معاينة قبل الاعتماد والصرف', en: 'Preview before approval' },
      content: {
        ar: 'راجع الأساسي والبدلات والخصومات والسلف لكل موظف. اعتماد المسير وصرفه خطوة مالية حساسة لا تتم إلا بتأكيدك.',
        en: 'Review base salary, allowances, deductions, and loans. Approval and payout are sensitive actions you confirm manually.',
      },
      placement: 'top',
      sensitive: true,
      waitTimeoutMs: 3500,
    },
  ],
}
