---
id: hrm-core
locale: ar
section: hrm
routes: ["/hrm", "/hrm/employees", "/hrm/employees/:id", "/hrm/sales-targets", "/hrm/jobs", "/hrm/settings"]
roles: [super_admin, admin, hr_manager]
permissions: [hrm.dashboard.view, hr.employees.manage, hrm.sales_target.manage, hrm.jobs.manage, hrm.settings.manage]
modules: [hrm]
flags: []
title: "الموارد البشرية: الموظفون والوظائف والأهداف"
summary: "إدارة ملفات الموظفين والمسميات الوظيفية وأهداف المبيعات وإعدادات وحدة الموارد البشرية."
related: [hrm-attendance-payroll, users-roles-permissions]
updatedAt: "2026-12-22"
---

## الهدف
مركزة بيانات الموظفين وهيكل الوظائف وربط أهداف المبيعات بالإنجازات المؤكدة للعقود.

## الخطوات
1. افتح **لوحة الموارد البشرية** (`/hrm`) لمراجعة المؤشرات اليومية وحالة الحضور والمسيرات.
2. أضف أو حدّث ملفات الموظفين عبر `/hrm/employees`، وافتح `/hrm/employees/:id` لمتابعة البيانات والمديونيات والسلف وسجل الحضور.
3. عرّف المسميات الوظيفية في `/hrm/jobs` واضبط أهداف المبيعات في `/hrm/sales-targets` (تُحدَّث الأهداف تلقائيًا مع العقود المؤكدة).
4. اضبط قواعد الورديات والحسابات الافتراضية من **إعدادات الموارد البشرية** (`/hrm/settings`).

## الأخطاء الشائعة وحلولها
- **القسم مخفي بالكامل:** تأكد أن وحدة `hrm` مفعّلة في إعدادات النظام وأن المستخدم يملك صلاحية `hrm.*` أو `hr.employees.manage` المطلوبة.
- **حذف وظيفة أو موظف مرفوض:** قد توجد سجلات مرتبطة (موظفين/رواتب/مهام) تمنع الحذف.
