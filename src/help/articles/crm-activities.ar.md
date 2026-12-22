---
id: crm-activities
locale: ar
section: crm
routes: ["/crm/activities"]
roles: [super_admin, admin, crm]
permissions: [crm.activities.view]
modules: [crm]
flags: [crm_activities_enabled]
title: "أنشطة المبيعات (CRM)"
summary: "استعراض المكالمات والاجتماعات والمهام اليومية المجمّعة (تظهر فقط عند تفعيلها للإدارة)."
related: [crm-operations, crm-tasks]
updatedAt: "2026-12-22"
---

## الهدف
مراقبة سجل أنشطة فريق المبيعات الموحّد ونسبة إنجاز الأنشطة عبر المكالمات والاجتماعات والمهام.

## الخطوات
1. افتح **أنشطة CRM** (`/crm/activities`) واختر النوع أو المالك أو الفترة.
2. راجع حالة كل نشاط وتأكد من تسجيل النتائج والملاحظات العامة فقط.
3. تحسب نسبة إنجاز الأنشطة كـ `done_activities / (calls + meetings + tasks) * 100`.

## الأخطاء الشائعة وحلولها
- **الصفحة أو المقال غير ظاهر:** قد تكون `crm_activities_enabled` موقوفة على مستوى إدارتك أو وحدة `crm` معطلة.
- **صلاحية الوصول مرفوضة:** تأكد من امتلاك صلاحية `crm.activities.view`.
