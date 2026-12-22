---
id: installments-collection
locale: ar
section: installments
routes: ["/installments", "/installments/assignments", "/call-center/collections", "/admin/collection-accounts"]
roles: [super_admin, admin, collector, call_center]
permissions: [installments.view, installments.assign, external_collections.collect, collection_accounts.manage, collection_accounts.view]
modules: []
flags: []
title: "الأقساط والتحصيل والتصالح وغرامات التأخير"
summary: "تحصيل الأقساط، توزيع المحصلين، أولوية السداد، إدارة التصالح، إعفاء الغرامات، وحدود حسابات التحويل."
related: [payments-reversal, printing-receipt, contract-problems, contracts-list-detail]
updatedAt: "2026-12-22"
---

## الهدف
تنفيذ عمليات التحصيل بدقة وأمان مع احترام أولويات التوزيع وأيام السماح والتصالح وحسابات التحويل.

## الخطوات
1. افتح **تحصيل الأقساط** (`/installments`) وصفّي حسب حالة الاستحقاق (`overdue` متأخر، `due_soon` مستحق قريبًا، `upcoming`) أو العميل أو الفرع.
2. أدخل مبلغ التحصيل واختر طريقة الدفع (نقدي/محفظة/انستا/تحويل) مع تحديد حساب التحويل ورقم المحوّل عند الحاجة؛ يبدأ السداد من **رصيد عمولة الموزع أولًا** ثم النقدي/التحويل، وداخل القسط من **الأصل أولًا** ثم **غرامة التأخير**.
3. عند تفعيل توزيع الفائض (`apply_excess_to_following`) ينتقل المبلغ الزائد للأقساط التالية بالترتيب.
4. إن بقيت أقساط متأخرة أدخل تاريخ **تذكير المتابعة** (`> اليوم`)، وبعد النجاح اضغط **طباعة الإيصال**.
5. **التصالح وإعفاء الغرامة:** لمن يملك `installments.reconcile` يمكن فتح **تصالح** بسبب مكتوب (يوقف التحصيل مؤقتًا) ثم **إغلاق التصالح** (مع خيار إعفاء الغرامة إن كان مفعّلًا). ولمن يملك `installments.waive_late_fee` يمكن تصفير أيام التأخير وإعفاء الغرامة بسبب إلزامي.
6. استخدم **توزيع التحصيل** (`/installments/assignments`) لإسناد العقود للمحصلين، و**التحصيلات الخارجية** (`/call-center/collections`) لمركز الاتصال، و**حسابات التحويل** (`/admin/collection-accounts`) لمراقبة الحدود الشهرية.

## الأخطاء الشائعة وحلولها
- **خطأ تعارض 409 (`collection_action_active`):** يوجد إجراء تحصيل نشط على العقد؛ لا يمكن التحصيل إلا بعد مسحه أو تفعيل `clear_collection_action`.
- **التحصيل مرفوض أثناء التصالح:** التصالح المفتوح يعلّق التحصيل حتى يتم إغلاقه.
- **مبلغ التحصيل غير صالح:** يُرفض الصفر أو السالب أو أي مبلغ أكبر من الرصيد المتبقي للعقد.
- **حساب التحويل اختفى أو تعطّل:** عند بلوغ `collected_amount >= amount_limit` يتعطّل الحساب تلقائيًا ويُعاد تصفيره يوم 1 من كل شهر.
- **لا توجد بيانات أو بعض الأقساط معلّقة:** العقود ذات شارة **معلّق** تتوقف عن التحصيل حتى إرجاع الحالة من `/contracts/:id` أو `/problems`.
