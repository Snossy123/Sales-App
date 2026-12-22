---
id: accounting-module
locale: ar
section: accounting
routes: ["/accounting", "/accounting/chart-of-accounts", "/accounting/chart-of-accounts/:id/ledger", "/accounting/journal-entries", "/accounting/transfers", "/accounting/transactions", "/accounting/reports", "/accounting/budgets", "/accounting/settings"]
roles: [super_admin, admin, accountant]
permissions: [accounting.access_accounting_module, accounting.manage_accounts, accounting.view_journal, accounting.view_transfer, accounting.map_transactions, accounting.view_reports, accounting.manage_budget]
modules: [accounting]
flags: []
title: "المحاسبة ودليل الحسابات والقيود والتقارير"
summary: "إدارة دليل الحسابات ودفتر الأستاذ وقيود اليومية وربط المبيعات والميزانيات وتقارير تقادم الذمم."
related: [daily-reports-csv, payments-reversal, system-settings]
updatedAt: "2026-12-22"
---

## الهدف
ربط العمليات التشغيلية (المبيعات، التحصيل، الاسترداد) بدفاتر محاسبية متوازنة وتقارير مالية دقيقة.

## الخطوات
1. افتح **لوحة المحاسبة** (`/accounting`) لمراقبة الأرصدة وحالة الترحيل.
2. راجع **دليل الحسابات** (`/accounting/chart-of-accounts`) واضغط على أي حساب لفتح **دفتر الأستاذ** الخاص به.
3. استعرض **قيود اليومية** (`/accounting/journal-entries`) و**التحويلات** (`/accounting/transfers`)؛ يجب أن يتوازن كل قيد بهامش لا يتجاوز `0.0001`.
4. راجع **ربط المبيعات** (`/accounting/transactions`) للتأكد من توجيه `sell` و`sell_payment` و`sell_payment_refund` للحسابات الصحيحة.
5. افتح **التقارير** (`/accounting/reports`) لمراجعة تقادم الذمم المدينة (`AR Ageing`) والميزانية، وأدر **الميزانيات** (`/accounting/budgets`) و**الإعدادات** (`/accounting/settings`).

## الأخطاء الشائعة وحلولها
- **الوحدة مخفية:** تأكد أن `accounting` مفعّلة في إعدادات النظام وأن لديك الصلاحية المحاسبية المطلوبة.
- **قيد غير متوازن:** يُرفض القيد إذا كان الفرق بين المدين والدائن أكبر من `0.0001`.
- **تأخر الترحيل في الفرع الأوفلاين:** يُتخطى الترحيل المحاسبي محليًا أثناء العمل أوفلاين ويُنفّذ تلقائيًا عند المزامنة مع السحابة.
