---
id: review-operations
locale: ar
section: review
routes: ["/review/collections", "/review/collections/:id", "/review/daily-reconciliation", "/review/daily-reconciliation/:branchId/:date", "/review/branch-inventory", "/review/expenses", "/review/expenses/:id", "/expenses/new", "/review/evaluation-queue", "/review/evaluation-queue/:id", "/review/evaluation-questions"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_collections, review.daily_reconciliation.view, review.view_branch_inventory, review.view_expenses, expenses.submit, review.view_evaluation_queue, review.manage_evaluation_questions]
modules: []
flags: []
title: "عمليات المراجعة والمصروفات والإقفال والتقييم"
summary: "مراجعة التحصيلات وإقفال اليومية المالية والمصروفات ومخزون الفرع وتقييمات العملاء بعد الخدمة."
related: [invoice-review, installments-collection, daily-reports-csv]
updatedAt: "2026-12-22"
---

## الهدف
تدقيق التحصيلات اليومية، إقفال اليومية المالية لكل فرع، مراجعة طلبات المصروفات والسلف، ومراقبة جودة التركيب عبر تقييمات العملاء.

## الخطوات
1. **مراجعة التحصيلات** (`/review/collections`): راجع الدفعات المعلقة وأكد مطابقتها أو سجل ملاحظة المراجعة.
2. **مراجعة وإقفال اليومية المالية** (`/review/daily-reconciliation`): اختر الفرع والتاريخ وطابق النقدي والتحويلات والمصروفات ثم نفّذ الإقفال.
3. **المصروفات** (`/expenses/new` و`/review/expenses`): سجّل طلب المصروف أو السلفة مع تحديد النوع والمبلغ؛ يبدأ بحالة `pending` وينفّذ الأثر المالي فور التقديم ثم يتحول إلى `paid` بعد الاعتماد.
4. **مراجعة مخزون الفرع** (`/review/branch-inventory`): تحقق من أرصدة الأجهزة والعهد داخل الفرع.
5. **تقييم العملاء** (`/review/evaluation-queue` و`/review/evaluation-questions`): افتح طلب التقييم المُنشأ بعد إتمام التركيب وسجل إجابات العميل؛ عدّل الأسئلة من شاشة أسئلة التقييم لمن يملك الصلاحية.

## الأخطاء الشائعة وحلولها
- **عقود لا تظهر في مراجعة التحصيلات:** الأنشطة من نوع «لم يتم الرد» أو «مواعيد لم يتم الرد» فقط لا تتطلب تأكيد مراجعة وبالتالي لا تُعرض في القائمة.
- **منع تعديل أو حذف مصروف سلفة موظف (422):** لا يمكن تعديل السلفة بعد خصم جزء منها من مسير راتب الموظف.
- **رفض نوع `distributor_payout`:** طلبات المصروف الجديدة لا تقبل هذا النوع؛ استخدم صرف عمولة العميل (`customer_reward_payout`) عند الحاجة.
- **صرف عمولة العميل لا يخصم الرصيد:** خيار «السحب من رصيد العميل» يخصم الرصيد عند **اعتماد** المصروف فقط (الأقدم صدورًا أولًا).
