---
id: crm-operations
locale: ar
section: crm
routes: ["/crm/referrals", "/crm/referrals/add", "/crm/referrals/list", "/crm/referrals/network", "/crm/referrals/:id", "/crm/call-logs", "/crm/reports", "/crm/reports/leaderboard", "/crm/reports/owner-detail", "/crm/reports/owner-pipeline", "/crm/reports/owners/:userId"]
roles: [super_admin, admin, crm]
permissions: [crm.referrals.pipeline, crm.referrals.list, crm.referrals.network, crm.view_own_call_log, crm.view_all_call_log, crm.reports.referrals, crm.reports.leaderboard, crm.reports.owner_detail, crm.reports.pipeline]
modules: [crm]
flags: []
title: "إدارة الترشيحات والمكالمات وتقارير المبيعات (CRM)"
summary: "متابعة لوحة الترشيحات، ربط العملاء الجدد، تسجيل المكالمات، عروض الترشيح، وتقارير أداء الملاك."
related: [ceo-dashboard, pricing-and-services, pos-contract, installation-support]
updatedAt: "2026-12-22"
---

## الهدف
إدارة دورة حياة الترشيح من التسجيل والمكالمات حتى جدولة التركيب وإصدار مكافأة العرض للعميل المُرشِّح.

## الخطوات
1. افتح **الترشيحات** (`/crm/referrals`) كلوحة Kanban، أو استخدم عرض **القائمة** (`/crm/referrals/list`) و**الشبكة** (`/crm/referrals/network`).
2. أضف ترشيحًا جديدًا عبر `/crm/referrals/add` واختر عرضًا نشطًا إن كان مصدر الترشيح عميلًا.
3. من ملف الترشيح (`/crm/referrals/:id`) يمكنك الضغط على **تسجيل مكالمة** أو زر **تعاقد جديد** (لمن يملك صلاحية POS) الذي ينشئ/يربط سجل العميل ويفتح `/pos` دون تغيير حالة الترشيح.
4. عند تحول الترشيح إلى `installation_scheduled` أو `installed` يُربط سجل `Customer` تلقائيًا، وعند اكتمال التركيب تُحتسب مكافأة العرض مرة واحدة.
5. راجع **سجل المكالمات** (`/crm/call-logs`) و**التقارير ولوحة المتصدرين وأداء المالك** (`/crm/reports*`).

## الأخطاء الشائعة وحلولها
- **القسم مخفي بالكامل:** تأكد أن وحدة `crm` مفعّلة في إعدادات النظام وأنك تملك صلاحية CRM المطلوبة (صلاحيات CRM تُفرض بدقة حتى للمديرين).
- **العرض غير متاح عند إضافة ترشيح:** يشترط أن يُحسم مصدر الترشيح إلى عميل فعلي.
- **نسبة تحويل الترشيحات لا تطابق:** تُحسب بقسمة `installed / total * 100`.
