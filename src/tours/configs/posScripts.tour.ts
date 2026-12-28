import type { LocalizedText, TourConfig } from '../types'

/**
 * Runtime guardrail helpers for Section 8 ("لا تُعلّم الموظف سلوكًا مكسورًا").
 * Never execute payments, approvals, or DOM mutations — only inspect state
 * and return a clear stop notice when an unsafe/broken state is detected.
 */
function parseNumericInput(el: Element | null): number | null {
  if (!(el instanceof HTMLInputElement)) return null
  const cleaned = el.value
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/,/g, '')
    .trim()
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

function stopOnNegativeDiscount(root: ParentNode): LocalizedText | null {
  const containers = root.querySelectorAll('[data-tour="pos-discount"], [data-tour="pos-general-discount"]')
  for (const container of Array.from(containers)) {
    const inputs = container.querySelectorAll('input')
    for (const input of Array.from(inputs)) {
      const value = parseNumericInput(input)
      if (value !== null && value < 0) {
        return {
          ar: 'توقف: تم رصد قيمة خصم سالبة. لا تُكمل التعاقد ولا تتعامل مع القيمة السالبة كسلوك طبيعي — صحح الخصم أو بلّغ عن عطل.',
          en: 'Stop: a negative discount value was detected. Do not proceed — fix the discount or report the issue.',
        }
      }
    }
  }
  const summaryText = root.querySelector('[data-tour="pos-summary"]')?.textContent ?? ''
  if (summaryText.includes('-') && /-\s*[\d٠-٩]/.test(summaryText)) {
    return {
      ar: 'توقف: ظهر رقم سالب داخل ملخص التعاقد. راجع الخصم والمقدم والأقساط ولا تتمم قبل تصحيحه.',
      en: 'Stop: a negative number appeared in the contract summary. Do not submit until resolved.',
    }
  }
  return null
}

function stopOnWalletLabeledAsCash(root: ParentNode): LocalizedText | null {
  const methodSelect = root.querySelector('[data-tour="pos-payment-method"]')
  if (!(methodSelect instanceof HTMLSelectElement)) return null
  const method = methodSelect.value
  if (method === 'wallet' || method === 'instapay' || method === 'bank_transfer') {
    const resultText = root.querySelector('[data-tour="pos-result-status"]')?.textContent ?? ''
    if (resultText.includes('طباعة عقد كاش')) {
      return {
        ar: 'توقف: طريقة الدفع غير نقدية لكن التسمية الظاهرة تقول «كاش». لا تعتمد هذه التسمية كطبيعية وبلّغ عن العطل.',
        en: 'Stop: payment method is non-cash but a label displays "Cash". Do not treat this as normal and report it.',
      }
    }
  }
  return null
}

function stopOnUnsavedContractNotes(root: ParentNode): LocalizedText | null {
  const textarea = root.querySelector('#pos-contract-notes')
  if (textarea instanceof HTMLTextAreaElement && textarea.value.trim().length > 0) {
    return {
      ar: 'توقف: وُجدت ملاحظات في حقل «ملاحظات التعاقد»، وحاليًا التعليق لا يحفظ الملاحظات عند الاستئناف (عطل معروف قيد الإصلاح). انسخ ملاحظاتك خارجيًا قبل التعليق ولا تعتمد على استرجاعها تلقائيًا.',
      en: 'Stop: contract notes are entered, and suspend/resume currently drops notes (known bug under fix). Copy your notes before suspending.',
    }
  }
  return null
}

function stopOnActiveRenewalWithoutConfirm(root: ParentNode): LocalizedText | null {
  const alertBox = root.querySelector('[data-tour="pos-renewal-extension-confirm"]')
  if (!alertBox) return null
  const checkbox = alertBox.querySelector('input[type="checkbox"]')
  if (!checkbox) {
    return {
      ar: 'توقف: هذا الاشتراك سارٍ ولم يظهر مربع تأكيد التمديد الصريح. لا تتمم التجديد حتى يظهر التأكيد ويُفحص عدم تكرار السيريال.',
      en: 'Stop: active subscription extension confirmation checkbox is missing. Do not proceed until fixed and verified.',
    }
  }
  return null
}

/**
 * Primary Tour: تعاقد جهاز جديد (13 خطوة)
 */
export const tourPosContractCreate: TourConfig = {
  id: 'tour-pos-contract-create',
  route: '/pos',
  guideArticleId: 'pos-contract',
  steps: [
    {
      id: 'tab-devices',
      target: '[data-tour="pos-tab-devices"]',
      title: { ar: 'تبويب تعاقد جديد (أجهزة)', en: 'New contract (devices) tab' },
      content: {
        ar: 'تأكد إنك واقف على تبويب «تعاقد جديد (أجهزة)» قبل ما تبدأ إدخال بيانات العميل والجهاز.',
        en: 'Confirm you are on the "New contract (devices)" tab before entering customer and device details.',
      },
      placement: 'bottom',
      guideArticleId: 'pos-contract',
    },
    {
      id: 'work-branch',
      target: '[data-tour="pos-work-branch"]',
      title: { ar: 'فرع العمل النشط', en: 'Active working branch' },
      content: {
        ar: 'راجع فرع العمل في الشريط العلوي؛ الجهاز والسيريال والبيع بيتحسبوا من مخزون الفرع ده.',
        en: 'Verify the active working branch in the top bar; stock and sale deduct from this branch.',
      },
      placement: 'bottom',
      guideArticleId: 'pos-contract',
    },
    {
      id: 'customer',
      target: '[data-tour="pos-customer"]',
      title: { ar: 'اختيار العميل', en: 'Select customer' },
      content: {
        ar: 'ابحث بالاسم أو الموبايل الأول عشان تمنع التكرار، أو اضغط «إضافة عميل» لو مش موجود.',
        en: 'Search by name or phone first to avoid duplicates, or click Add Customer if missing.',
      },
      placement: 'top',
      waitForAction: { event: 'click' },
      validate: { selector: '[data-tour="pos-customer"]', rule: 'nonEmpty' },
      validationMessage: {
        ar: 'اختار العميل أو افتح إضافة عميل قبل الانتقال للخطوة التالية.',
        en: 'Select a customer or open Add Customer before continuing.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'customer-complete',
      target: '[data-tour="pos-customer-complete"]',
      title: { ar: 'استكمال بيانات العميل الناقصة', en: 'Complete missing customer data' },
      content: {
        ar: 'ظهر تحذير نقص بيانات؛ اضغط «إكمال البيانات الآن» وعدّل نفس العميل بدون إنشاء عميل مكرر.',
        en: 'A missing-data warning appeared; click Complete Data Now and edit the same customer without duplicating.',
      },
      placement: 'bottom',
      optional: true,
      validate: { selector: '[data-tour="pos-customer-complete"]', rule: 'absent' },
      validationMessage: {
        ar: 'أكمل بيانات العميل الناقصة حتى يختفي تحذير النقص قبل المتابعة.',
        en: 'Complete the missing customer fields until the warning disappears.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'source',
      target: '[data-tour="pos-source-type"]',
      title: { ar: 'مصدر التعاقد', en: 'Contract source' },
      content: {
        ar: 'اختار مصدر التعاقد الحقيقي (فرع، موظف، أو موزع) وحدد الطرف المطلوب بجانبه عشان الاحتساب يكون سليم.',
        en: 'Choose the real contract source (branch, sales rep, or distributor) and select the matching party.',
      },
      placement: 'top',
      guideArticleId: 'pos-contract',
    },
    {
      id: 'branch-date',
      target: '[data-tour="pos-contract-date"]',
      title: { ar: 'الفرع وتاريخ التعاقد', en: 'Branch and contract date' },
      content: {
        ar: 'راجع تاريخ التعاقد ولا تغيّره إلا لسبب عمل حقيقي وبصلاحية مناسبة.',
        en: 'Review the contract date and do not change it without a valid business reason and permission.',
      },
      placement: 'top',
      validate: { selector: '[data-tour="pos-contract-date"]', rule: 'nonEmpty' },
      validationMessage: {
        ar: 'تأكد من تحديد تاريخ تعاقد صحيح قبل المتابعة.',
        en: 'Ensure a valid contract date is set before continuing.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'device-count',
      target: '[data-tour="pos-device-count"]',
      title: { ar: 'عدد الأجهزة', en: 'Device count' },
      content: {
        ar: 'حدد عدد الأجهزة المطلوبة وتأكد إن كل جهاز له سيريال فريد ومتاح في مخزن الفرع.',
        en: 'Set the device count and make sure every device gets a unique available serial.',
      },
      placement: 'bottom',
      guideArticleId: 'pos-contract',
    },
    {
      id: 'device-serial',
      target: '[data-tour="pos-device-serial"]',
      title: { ar: 'السيريال والشريحة وبيانات المركبة', en: 'Serial, SIM, and vehicle details' },
      content: {
        ar: 'اختر أو امسح السيريال (أرقام فقط) وأكمل الشريحة وبيانات المركبة/التركيب المطلوبة. لا تستخدم سيريال مباع أو في صيانة.',
        en: 'Pick or scan the serial (digits only) and complete SIM and vehicle/installation fields.',
      },
      placement: 'top',
      validate: { selector: '[data-tour="pos-device-serial"]', rule: 'nonEmpty' },
      validationMessage: {
        ar: 'أدخل سيريال متاح وصحيح لكل جهاز قبل المتابعة.',
        en: 'Enter a valid available serial for each device before continuing.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'fees-discount',
      target: '[data-tour="pos-installation-fee"]',
      title: { ar: 'رسوم التركيب والتنقلات والخصم', en: 'Fees and discount' },
      content: {
        ar: 'راجع رسوم التركيب ورسوم التنقلات والخصم وتأكد إن مفيش قيم سالبة وإن الملخص اتحدث بالمبلغ نفسه.',
        en: 'Review installation/transport fees and discounts; confirm no negative values and totals match.',
      },
      placement: 'bottom',
      stopIf: stopOnNegativeDiscount,
      guardrailNotice: {
        ar: 'تحقق: الخصم 100% أو الأكبر من السعر يجب رفضه برسالة واضحة. إن ظهر قسط أو إجمالي سالب، أوقف الإتمام فورًا وبلّغ عن عطل.',
        en: 'Check: discounts >= 100% must be rejected clearly. If any negative installment or total appears, stop immediately.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'payment-method',
      target: '[data-tour="pos-payment"]',
      title: { ar: 'طريقة الدفع — كاش أو تقسيط', en: 'Payment term — cash or installment' },
      content: {
        ar: 'اختر كاش أو تقسيط لكل جهاز. في التقسيط الحالي بتدخل «قيمة القسط» والمقدم والنظام بيحسب «عدد الأقساط» تلقائيًا.',
        en: 'Pick cash or installment per device. Currently you enter installment amount and down payment, and count is auto-calculated.',
      },
      placement: 'bottom',
      stopIf: stopOnWalletLabeledAsCash,
      guideArticleId: 'pos-contract',
    },
    {
      id: 'summary',
      target: '[data-tour="pos-summary"]',
      title: { ar: 'مراجعة ملخص التعاقد', en: 'Review contract summary' },
      content: {
        ar: 'راجع بندًا بندًا مع العميل: العميل، المصدر، الفرع، التاريخ، الأجهزة والسيريالات، الرسوم، الخصم، الإجمالي، والمطلوب الآن.',
        en: 'Review line by line with the customer: customer, source, branch, date, serials, fees, discount, total, and due now.',
      },
      placement: 'left',
      stopIf: stopOnNegativeDiscount,
      guideArticleId: 'pos-contract',
    },
    {
      id: 'submit',
      target: '[data-tour="pos-submit"]',
      title: { ar: 'إتمام التعاقد يدويًا', en: 'Complete contract manually' },
      content: {
        ar: 'اضغط «إتمام التعاقد» بنفسك مرة واحدة فقط وانتظر النتيجة. لا تضغط Enter بديلًا عنه ولا تكرر الضغط.',
        en: 'Click Complete Contract manually once and wait. Do not press Enter instead or double-click.',
      },
      placement: 'top',
      sensitive: true,
      guideArticleId: 'pos-contract',
    },
    {
      id: 'result',
      target: '[data-tour="pos-result-status"]',
      title: { ar: 'نتيجة التعاقد والحالة والطباعة', en: 'Result, status, and printing' },
      content: {
        ar: 'سجّل رقم العقد وتأكد من حالته (بانتظار المراجعة أو معتمد). لا تقل للعميل «نشط» قبل الاعتماد واستيفاء شرط الدفع.',
        en: 'Note the contract number and check its status (pending review or approved). Do not call it Active before approval and payment.',
      },
      placement: 'top',
      optional: true,
      guideArticleId: 'pos-contract',
    },
  ],
}

/**
 * Sub-tour: إضافة واستكمال عميل
 */
export const tourPosCustomerAddComplete: TourConfig = {
  id: 'tour-pos-customer-add-complete',
  route: '/pos',
  guideArticleId: 'pos-contract',
  steps: [
    {
      id: 'search-first',
      target: '[data-tour="pos-customer"]',
      title: { ar: 'ابحث أولًا لمنع التكرار', en: 'Search first to prevent duplicates' },
      content: {
        ar: 'ابحث برقم الموبايل والاسم الأول للتأكد إن العميل مش متسجل قبل كده.',
        en: 'Search by phone and name first to confirm the customer does not already exist.',
      },
      placement: 'top',
      guideArticleId: 'pos-contract',
    },
    {
      id: 'add-btn',
      target: '[data-tour="pos-customer-add"]',
      title: { ar: 'إضافة عميل جديد', en: 'Add new customer' },
      content: {
        ar: 'لو العميل غير موجود اضغط «إضافة عميل» وأكمل الاسم الثلاثي والموبايل وصاحبه والرقم القومي والعنوان، ثم ارجع للتعاقد.',
        en: 'If missing, click Add Customer, complete required fields, and return to the contract without losing data.',
      },
      placement: 'bottom',
      waitForAction: { event: 'click' },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'complete-btn',
      target: '[data-tour="pos-customer-complete"]',
      title: { ar: 'إكمال بيانات عميل الإحالة الناقص', en: 'Complete referral customer data' },
      content: {
        ar: 'لو ظهر تحذير نقص بيانات، اضغط «إكمال البيانات الآن» وعدّل نفس العميل دون إنشاء سجل مكرر، ثم تأكد إن التحذير اختفى.',
        en: 'If a missing-data warning appears, click Complete Data Now and edit the same customer without duplicating.',
      },
      placement: 'bottom',
      optional: true,
      validate: { selector: '[data-tour="pos-customer-complete"]', rule: 'absent' },
      validationMessage: {
        ar: 'لا تتجاوز تحذير نقص البيانات — أكمل الحقول على نفس العميل أولًا.',
        en: 'Do not bypass the warning — complete the fields on the same customer first.',
      },
      guardrailNotice: {
        ar: 'تنبيه تحقق: مسار استكمال عميل الإحالة من نفس النافذة يحتاج تحققًا حيًا بعد التنفيذ للتأكد من عدم فقد بيانات التعاقد أو المُحيل.',
        en: 'Verification note: completing a referral customer in-place needs live verification to confirm no contract/referrer data is lost.',
      },
      guideArticleId: 'pos-contract',
    },
  ],
}

/**
 * Sub-tour: التقسيط والمقدم
 */
export const tourPosInstallments: TourConfig = {
  id: 'tour-pos-installments',
  route: '/pos',
  guideArticleId: 'pos-contract',
  steps: [
    {
      id: 'term-toggle',
      target: '[data-tour="pos-payment"]',
      title: { ar: 'تفعيل وضع التقسيط', en: 'Select installment term' },
      content: {
        ar: 'اختار «تقسيط» ثم حدد النظام (شهري أو أسبوعي) حسب الاتفاق مع العميل.',
        en: 'Choose "Installment" and select monthly or weekly schedule.',
      },
      placement: 'bottom',
      guideArticleId: 'pos-contract',
    },
    {
      id: 'down-payment',
      target: '[data-tour="pos-down-payment"]',
      title: { ar: 'المقدم', en: 'Down payment' },
      content: {
        ar: 'أدخل المقدم (أقل من صافي الجهاز وبحد أدنى وفق سياسة النظام). لا تُعلّم التقسيط بلا مقدم كمسار طبيعي.',
        en: 'Enter the down payment (below net price and meeting minimum %). Zero down payment is not a normal flow.',
      },
      placement: 'bottom',
      validate: { selector: '[data-tour="pos-down-payment"]', rule: 'nonNegative' },
      validationMessage: {
        ar: 'المقدم لا يمكن أن يكون سالبًا أو أكبر من صافي الجهاز.',
        en: 'Down payment cannot be negative or exceed net total.',
      },
      guardrailNotice: {
        ar: 'لا تُعلّم تقسيط/تجديد بلا مقدم كمسار طبيعي: أي مسار يسبب Deadlock في المراجعة/الدفع هو عطل يجب حسمه وإصلاحه قبل نشره.',
        en: 'Do not teach zero-down-payment as normal: any review/payment deadlock is a bug requiring fix first.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'installment-amount',
      target: '[data-tour="pos-installment-amount"]',
      title: { ar: 'قيمة القسط', en: 'Installment amount' },
      content: {
        ar: 'أدخل قيمة القسط المطلوبة؛ في الشاشة الحالية النظام بيحسب عدد الأقساط تلقائيًا من المتبقي ÷ قيمة القسط.',
        en: 'Enter the desired installment amount; the UI automatically calculates installment count.',
      },
      placement: 'bottom',
      validate: { selector: '[data-tour="pos-installment-amount"]', rule: 'nonNegative' },
      stopIf: stopOnNegativeDiscount,
      guideArticleId: 'pos-contract',
    },
    {
      id: 'installment-count',
      target: '[data-tour="pos-installment-count"]',
      title: { ar: 'مراجعة عدد الأقساط والحد الأقصى', en: 'Check calculated installment count' },
      content: {
        ar: 'راجع عدد الأقساط المحسوب والحد الأقصى المسموح وتاريخ أول استحقاق.',
        en: 'Verify the calculated count, max allowed limit, and first due date.',
      },
      placement: 'bottom',
      guideArticleId: 'pos-contract',
    },
    {
      id: 'summary-check',
      target: '[data-tour="pos-summary"]',
      title: { ar: 'مطابقة الإجمالي والمطلوب الآن', en: 'Reconcile total and due now' },
      content: {
        ar: 'تأكد إن المقدم + مجموع الأقساط = إجمالي التعاقد ومفيش أي قيمة سالبة قبل الإتمام.',
        en: 'Confirm down payment + sum of installments = total contract with no negative values.',
      },
      placement: 'left',
      stopIf: stopOnNegativeDiscount,
      sensitive: true,
      guideArticleId: 'pos-contract',
    },
  ],
}

/**
 * Sub-tour: الدفع بمحفظة / إنستا / تحويل بنكي
 */
export const tourPosWalletPayment: TourConfig = {
  id: 'tour-pos-wallet-payment',
  route: '/pos',
  guideArticleId: 'pos-contract',
  steps: [
    {
      id: 'method',
      target: '[data-tour="pos-payment-method"]',
      title: { ar: 'اختيار طريقة التحصيل الفعلية', en: 'Select actual collection method' },
      content: {
        ar: 'لو العميل هيدفع محفظة أو إنستا أو تحويل بنكي، اختار الطريقة الحقيقية — غير الكاش ليس كاش.',
        en: 'If paying via wallet, InstaPay, or bank transfer, pick the real method — never label it Cash.',
      },
      placement: 'bottom',
      stopIf: stopOnWalletLabeledAsCash,
      guardrailNotice: {
        ar: 'تحقق إلزامي: المحفظة/إنستا/التحويل ظهرت تاريخيًا كـ«كاش» في بعض المواضع. إذا ظهرت «كاش» في الملخص أو الطباعة أوقف الجولة وبلّغ عن العطل.',
        en: 'Mandatory check: wallet/InstaPay/transfer historically appeared as "Cash" in places. Stop if mislabeled.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'account',
      target: '[data-tour="pos-collection-account"]',
      title: { ar: 'حساب الاستلام المفعل', en: 'Collection account' },
      content: {
        ar: 'اختار حساب الاستلام (المحفظة/إنستا/البنك) اللي استلم التحويل فعلًا.',
        en: 'Select the active receiving account that actually received the transfer.',
      },
      placement: 'bottom',
      optional: true,
      validate: { selector: '[data-tour="pos-collection-account"]', rule: 'selectedValue' },
      validationMessage: {
        ar: 'اختار حساب الاستلام المفعل قبل المتابعة.',
        en: 'Select an active receiving account before continuing.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'reference',
      target: '[data-tour="pos-transfer-reference"]',
      title: { ar: 'رقم التحويل من العميل', en: 'Transfer reference' },
      content: {
        ar: 'أدخل رقم التحويل من العميل ولا تضغط Enter أثناء الكتابة؛ راجع الملخص ثم أتمم بزر «إتمام التعاقد».',
        en: 'Enter the sender/reference number without pressing Enter; review the summary then click Complete Contract.',
      },
      placement: 'bottom',
      optional: true,
      validate: { selector: '[data-tour="pos-transfer-reference"]', rule: 'nonEmpty' },
      validationMessage: {
        ar: 'أدخل رقم التحويل من العميل قبل المتابعة.',
        en: 'Enter the transfer reference number before continuing.',
      },
      sensitive: true,
      guideArticleId: 'pos-contract',
    },
  ],
}

/**
 * Sub-tour: تعليق واستئناف التعاقد (يتضمن تحذير إيقاف لفقد الملاحظات)
 */
export const tourPosSuspendResume: TourConfig = {
  id: 'tour-pos-suspend-resume',
  route: '/pos',
  guideArticleId: 'pos-contract',
  steps: [
    {
      id: 'notes-warning',
      target: '[data-tour="pos-contract-notes"]',
      title: { ar: 'تنبيه قبل التعليق — ملاحظات التعاقد', en: 'Warning before suspending — notes' },
      content: {
        ar: 'لا توجد مسودة تلقائية في POS؛ التعليق الصريح هو البديل الوحيد، لكن انتبه لوجود عطل حالي في حفظ الملاحظات.',
        en: 'POS has no auto-draft; explicit suspend is the only option, but note the current notes-loss bug.',
      },
      placement: 'top',
      stopIf: stopOnUnsavedContractNotes,
      guardrailNotice: {
        ar: 'إيقاف/تحذير (بند 8.6): حقل «ملاحظات التعاقد» غير محفوظ حاليًا في لقطة التعليق (deviceDraftSnapshot) وقد يضيع عند الاستئناف. لا تعتمد على حفظ الملاحظات عند التعليق قبل إصلاح العطل واختباره.',
        en: 'Warning (8.6): contract notes are not currently persisted in the suspend snapshot and will be lost on resume. Do not rely on notes preservation until fixed.',
      },
      guideArticleId: 'pos-contract',
    },
    {
      id: 'suspend-btn',
      target: '[data-tour="pos-suspend"]',
      title: { ar: 'تعليق التعاقد صراحةً', en: 'Suspend contract explicitly' },
      content: {
        ar: 'عند مقاطعة حقيقية اضغط «تعليق التعاقد» وأكد الحفظ؛ ستُفرّغ الشاشة لبدء عملية جديدة نظيفة.',
        en: 'On a real interruption, click Suspend Contract and confirm; the screen resets cleanly for a new sale.',
      },
      placement: 'bottom',
      sensitive: true,
      guideArticleId: 'pos-contract',
    },
    {
      id: 'suspended-list',
      target: '[data-tour="pos-suspended-list"]',
      title: { ar: 'التعاقدات المعلّقة والاستئناف', en: 'Suspended contracts & resume' },
      content: {
        ar: 'للرجوع افتح «التعاقدات المعلّقة»، اختر التعاقد بتوقيته وبياناته واضغط «استكمال»، ثم راجع كل الحقول قبل الإتمام. الحذف يحتاج تأكيدًا.',
        en: 'Open Suspended Contracts, select the entry by timestamp, click Resume, and re-verify every field before submitting.',
      },
      placement: 'bottom',
      guideArticleId: 'pos-contract',
    },
  ],
}

/**
 * Sub-tour: تجديد اشتراك (يتوقف برسالة واضحة بسبب القواعد غير المحسومة وبند 8.3/8.4)
 */
export const tourPosRenewal: TourConfig = {
  id: 'tour-pos-renewal',
  route: '/pos',
  guideArticleId: 'subscription-renewal',
  steps: [
    {
      id: 'renewal-kind',
      target: '[data-tour="pos-kind-subscription_renewal"]',
      title: { ar: 'وضع تجديد الاشتراك', en: 'Subscription renewal mode' },
      content: {
        ar: 'تأكد من اختيار «تجديد اشتراك». هذا المسار يتطلب مراجعة السعر وتاريخ الانتهاء قبل أي تأكيد.',
        en: 'Verify "Subscription renewal" is selected. Check pricing and expiry rules before confirming.',
      },
      placement: 'bottom',
      guardrailNotice: {
        ar: 'تنبيه إيقاف (بند 8.4): قاعدة سعر وتاريخ التجديد (من اليوم مقابل تاريخ الانتهاء، 825 ثابت مقابل 25%) غير محسومة نهائيًا بعد من العميل. لا تثبّت قاعدة سعر أو تاريخ نهائية للموظف قبل الحسم.',
        en: 'Guardrail (8.4): renewal price/date rule (today vs expiry, 825 fixed vs 25%) is not finalized by the client yet. Do not teach a final rule before sign-off.',
      },
      stopOnGuardrail: true,
      guideArticleId: 'subscription-renewal',
    },
    {
      id: 'renewal-device',
      target: '[data-tour="pos-renewal-device"]',
      title: { ar: 'الجهاز وتأكيد التمديد', en: 'Device and extension confirmation' },
      content: {
        ar: 'اختر الجهاز الموجود وتأكد من عدم تكرار السيريال. إن كان الاشتراك ساريًا يجب تأكيد التمديد صراحةً.',
        en: 'Select the existing device and ensure no duplicate serial. Active renewals require explicit confirmation.',
      },
      placement: 'bottom',
      stopIf: stopOnActiveRenewalWithoutConfirm,
      optional: true,
      guideArticleId: 'subscription-renewal',
    },
    {
      id: 'renewal-submit',
      target: '[data-tour="pos-submit"]',
      title: { ar: 'مراجعة قبل الإتمام', en: 'Review before submitting' },
      content: {
        ar: 'راجع السعر وتاريخ الانتهاء وطريقة الدفع قبل أي إتمام يدوي.',
        en: 'Verify price, expiry date, and payment method before manual submission.',
      },
      placement: 'top',
      sensitive: true,
      guideArticleId: 'subscription-renewal',
    },
  ],
}

/**
 * Sub-tour: بيع إكسسوار
 */
export const tourPosAccessory: TourConfig = {
  id: 'tour-pos-accessory',
  route: '/sales/accessories',
  guideArticleId: 'sales-accessories',
  steps: [
    {
      id: 'tab',
      target: '[data-tour="pos-tab-accessories"]',
      title: { ar: 'تبويب بيع إكسسوار', en: 'Accessories tab' },
      content: {
        ar: 'ده مسار بيع إكسسوار فقط: لا ينشئ عقد جهاز ولا مهمة تركيب ولا اشتراكًا.',
        en: 'This sells accessories only: it does not create a device contract, installation task, or subscription.',
      },
      placement: 'bottom',
      guideArticleId: 'sales-accessories',
    },
    {
      id: 'customer',
      target: '[data-tour="pos-customer"]',
      title: { ar: 'العميل (اختياري) والمخزن', en: 'Customer (optional) & warehouse' },
      content: {
        ar: 'اختر العميل لو لزم، وتأكد إنك اخترت المخزن الصحيح من الشريط العلوي.',
        en: 'Select a customer if needed and ensure the correct warehouse is selected in the header.',
      },
      placement: 'top',
      guideArticleId: 'sales-accessories',
    },
    {
      id: 'items',
      target: '[data-tour="pos-accessory-list"]',
      title: { ar: 'اختيار الإكسسوار والكمية', en: 'Pick accessory and quantity' },
      content: {
        ar: 'اضغط على الإكسسوار أو الباكدج لإضافته للسلة وعدّل الكمية من السلة.',
        en: 'Click an accessory or package to add it to the cart and adjust quantity there.',
      },
      placement: 'top',
      guideArticleId: 'sales-accessories',
    },
    {
      id: 'summary',
      target: '[data-tour="pos-summary"]',
      title: { ar: 'مراجعة السلة والإجمالي', en: 'Review cart and total' },
      content: {
        ar: 'راجع الأصناف والكميات والإجمالي في السلة قبل ما تتمم البيع.',
        en: 'Review items, quantities, and total in the cart before submitting.',
      },
      placement: 'left',
      guideArticleId: 'sales-accessories',
    },
    {
      id: 'submit',
      target: '[data-tour="pos-submit"]',
      title: { ar: 'إتمام البيع يدويًا', en: 'Complete sale manually' },
      content: {
        ar: 'لاحظ إن الشاشة الحالية مكتوب فيها «إتمام البيع نقداً». راجع طريقة الدفع واضغط بنفسك مرة واحدة.',
        en: 'Note that the current button reads "Complete cash sale". Review and click once yourself.',
      },
      placement: 'top',
      sensitive: true,
      guideArticleId: 'sales-accessories',
    },
  ],
}

/**
 * Sub-tour: نتيجة التعاقد والمراجعة والطباعة
 */
export const tourPosReviewResult: TourConfig = {
  id: 'tour-pos-review-result',
  route: '/pos',
  guideArticleId: 'pos-contract',
  steps: [
    {
      id: 'status',
      target: '[data-tour="pos-result-status"]',
      title: { ar: 'قراءة حالة العقد بعد الإتمام', en: 'Read contract status after submit' },
      content: {
        ar: 'راجع الحالة الظاهرة: «بانتظار المراجعة» تعني غير نشط بعد. لا تجتمع «غير مدفوع» و«بانتظار المراجعة» مع «نشط».',
        en: 'Check the status: Pending Review is not Active yet. Never tell the customer it is Active before approval.',
      },
      placement: 'top',
      optional: true,
      guideArticleId: 'pos-contract',
    },
    {
      id: 'print',
      target: '[data-tour="pos-print"]',
      title: { ar: 'طباعة مستند العقد الصحيح', en: 'Print the correct contract document' },
      content: {
        ar: 'افتح رابط الطباعة وتحقق من التاريخ وطريقة الدفع الحقيقية (المحفظة/إنستا/التحويل لا تُسمى كاش).',
        en: 'Open the print link and check date and actual payment method (wallet/InstaPay/transfer must not say Cash).',
      },
      placement: 'top',
      optional: true,
      guideArticleId: 'pos-contract',
    },
    {
      id: 'my-contracts',
      target: '[data-tour="pos-my-contracts"]',
      title: { ar: 'التحقق من «تعاقداتي»', en: 'Verify in My Contracts' },
      content: {
        ar: 'افتح «تعاقداتي» للتأكد من وجود عقد واحد فقط برقم واضح، وللتحقق من حالة المراجعة أو سبب الرفض/الاسترداد.',
        en: 'Open My Contracts to confirm only one contract exists and inspect review, rejection, or refund status.',
      },
      placement: 'bottom',
      guideArticleId: 'pos-contract',
    },
  ],
}
