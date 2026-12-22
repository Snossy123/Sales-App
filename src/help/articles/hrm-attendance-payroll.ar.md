---
id: hrm-attendance-payroll
locale: ar
section: hrm
routes: ["/hrm/attendance", "/hrm/zk-devices", "/hrm/leaves", "/hrm/leave-types", "/hrm/shifts", "/hrm/holidays", "/hrm/allowances", "/hrm/payroll", "/hrm/payroll-groups", "/hrm/reports"]
roles: [super_admin, admin, hr_manager]
permissions: [hrm.attendance.manage, hrm.leave.manage, hrm.shift.manage, hrm.holiday.manage, hrm.allowance.manage, hrm.payroll.manage, hrm.reports.view]
modules: [hrm]
flags: []
title: "الحضور والبصمة والإجازات والرواتب"
summary: "متابعة الحضور وأجهزة ZKTeco والورديات والإجازات والسلف ومعاينة وصرف مسيرات الرواتب والتقارير."
related: [hrm-core, review-operations]
updatedAt: "2026-12-22"
---

## الهدف
أتمتة تسجيل الحضور وحساب الإجازات والبدلات والخصومات ومديونيات الموظفين بدقة قبل صرف الرواتب.

## الخطوات
1. راجع **الحضور** (`/hrm/attendance`) وحالة **أجهزة البصمة** (`/hrm/zk-devices`)؛ يُدمج أقدم بصمة كحضور وأحدث بصمة كانصراف مع منع التكرار (`crc32`).
2. اضبط **الورديات** (`/hrm/shifts`) وفترات السماح (افتراضيًا 15 دقيقة قبل/بعد) و**العطلات** (`/hrm/holidays`).
3. أدر **الإجازات** (`/hrm/leaves`) و**أنواع الإجازة** (`/hrm/leave-types`) حيث يُحسب الرصيد بالأيام المعتمدة داخل الفترة.
4. راجع **البنود المالية والسلف** (`/hrm/allowances`) قبل إنشاء المسير.
5. في **الرواتب** (`/hrm/payroll`) و**مسيرات الرواتب** (`/hrm/payroll-groups`) استخدم معاينة الراتب (الدورة الافتراضية من 21 الشهر السابق حتى 20 الحالي) للتأكد من الإجمالي والصافي والخصومات قبل الاعتماد والصرف.
6. استخدم **التقارير المالية للموارد البشرية** (`/hrm/reports`) لتصدير ومراجعة الملخصات.

## الأخطاء الشائعة وحلولها
- **«يوجد راتب مسجّل لهذا الموظف في نفس الشهر»:** يمنع النظام تكرار سجل راتب شهري لنفس الموظف.
- **انقسام الوردية الليلية العابرة لمنتصف الليل:** قيد معروف في تجميع بصمات ZKTeco حسب اليوم الميلادي؛ راجع الحضور يدويًا لهذه الحالات.
- **خصم السلفة لم يتوقف:** يُخصم قسط المديونية النشطة تلقائيًا عند تعليم المسير كمدفوع (`paid`) حتى يصل المتبقي لصفر (`settled`).
