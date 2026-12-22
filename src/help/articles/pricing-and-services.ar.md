---
id: pricing-and-services
locale: ar
section: sales
routes: ["/pricing/catalog", "/pricing/promotions", "/sales/accessories", "/sales/maintenance", "/services", "/services/add", "/services/:id/edit"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.catalog, sales.pos, promotions.view, sales.pos.accessories, sales.pos.services, services.view, services.add, services.edit]
modules: []
flags: []
title: "الأسعار والعروض والخدمات والإكسسوارات"
summary: "إدارة دليل الأسعار وعروض مكافآت الترشيح وبيع الإكسسوارات وخدمات الصيانة والخدمات القابلة لإعادة الاستخدام."
related: [pos-contract, inventory-serial, crm-operations]
updatedAt: "2026-12-22"
---

## الهدف
ضبط أسعار الأجهزة والخدمات وإدارة العروض الترويجية (كمكافآت للعميل المُرشِّح) وتنفيذ مبيعات الإكسسوارات والصيانة السريعة.

## الخطوات
1. راجع **دليل الأسعار** (`/pricing/catalog`) لمعرفة أسعار الكاش والتقسيط المعتمدة قبل إنشاء التعاقد.
2. في **العروض الترويجية** (`/pricing/promotions`) راجع العروض النشطة (مكافأة مالية، خدمة مجانية، أو هدية) التي تُمنح للعميل المُرشِّح بعد إتمام التركيب — وليست خصمًا مباشرًا على الفاتورة.
3. لإجراء بيع فوري للإكسسوارات افتح **بيع إكسسوارات** (`/sales/accessories`) واختر الصنف والكمية وطريقة الدفع.
4. لخدمات الصيانة والتركيب السريع افتح **خدمات الصيانة** (`/sales/maintenance`)؛ تؤكد فواتير الخدمات والإكسسوارات مباشرة دون انتظار مراجعة التعاقدات.
5. لإضافة أو تعديل خدمة جديدة (لمن يملك صلاحية `services.add`/`services.edit`) استخدم شاشات **الخدمات** (`/services`).

## الأخطاء الشائعة وحلولها
- **العرض لا يخصم من قيمة الفاتورة:** العروض الجديدة هي مكافآت ترشيح تُصدر بعد تحول حالة الترشيح إلى `installed` (صلاحية المكافأة 30 يومًا)؛ العروض القديمة بنسب/مبالغ خصم متوقفة.
- **كوبون أو هدية مرفوضة:** تأكد أن المكافأة غير منتهية الصلاحية ومطابقة لنوع الخدمة أو التجديد المطلوب.
- **زر إضافة/حذف الخدمة غير ظاهر:** إدارة الخدمات مفصولة بصلاحيات مستقلة (`services.view` / `services.add` / `services.edit` / `services.delete`).
