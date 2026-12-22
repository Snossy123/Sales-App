---
id: printing-contracts
locale: ar
section: printing
routes: ["/invoices/:id/contract-print", "/invoices/:id/service-contract", "/invoices/:id/service-contract/:lineId", "/invoices/:id/warranty-card", "/contract-templates", "/contract-templates/:key/preview"]
roles: [super_admin, admin, reviewer, sales]
permissions: [sales.invoices.view, review.view_contracts, contract_templates.view]
modules: []
flags: []
title: "طباعة العقود وكارت الضمان ونماذج العقود"
summary: "معاينة وطباعة عقد البيع/التقسيط وبيان فك وتركيب وكارت الضمان وإدارة نماذج العقود."
related: [ownership-transfer, printing-receipt, contracts-list-detail]
updatedAt: "2026-12-22"
---

## الهدف
طباعة مستندات رسمية مطابقة لبيانات التعاقد والأقساط والسيريال دون تداخل من واجهة النظام أو زر المساعدة.

## الخطوات
1. من صفحة تفاصيل العقد اختر المستند المطلوب: **عقد البيع/التقسيط** (`/invoices/:id/contract-print`)، **بيان فك وتركيب** (`/invoices/:id/service-contract`)، أو **كارت الضمان** (`/invoices/:id/warranty-card`).
2. راجع البيانات المعروضة قبل الطباعة (السيريال، اسم المستخدم، رقم الشريحة، المركبة، وجدول الأقساط وتواريخ الاستحقاق).
3. اضغط **طباعة**؛ يُخفى الشريط الجانبي والعلوي وزر **؟** تلقائيًا أثناء الطباعة (`print:hidden`).
4. لتعديل أو معاينة القوالب (لمن يملك `contract_templates.view`) افتح **نماذج العقود** (`/contract-templates`).

## الأخطاء الشائعة وحلولها
- **البيانات الكاملة تظهر في الطباعة رغم إخفائها في القائمة:** عقود الطباعة الرسمية تعرض بيانات العميل الكاملة بينما تُخفى في القوائم لمن لا يملك `customers.view_sensitive`.
- **عمود «سداد» فارغ في بيان فك وتركيب:** يعرض هذا العمود تاريخ الدفع فقط عند اكتمال سداد القسط بالكامل.
- **مطبوع التقسيط لا يطابق جدول الأقساط:** كلاهما يعتمد نفس قاعدة عدم تجاوز نهاية الشهر؛ حدّث الصفحة أو راجع تعديلات العقد.
