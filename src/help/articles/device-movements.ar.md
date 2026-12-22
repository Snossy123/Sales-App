---
id: device-movements
locale: ar
section: inventory
routes: ["/inventory/movements", "/inventory/movements/new", "/inventory/movements/:id"]
roles: [super_admin, admin, sales]
permissions: [device_movements.view, device_movements.create, device_movements.confirm, device_movements.reject, device_movements.cancel, device_movements.transfer_quantity, device_movements.transfer_branch]
modules: []
flags: []
title: "حركات الأجهزة والعهد والصيانة"
summary: "تحويل الأجهزة بين المخازن/الفروع بموافقة المستلم وتتبع حالات النقل وإذون العهدة والصيانة."
related: [inventory-serial, installation-support, contract-problems]
updatedAt: "2026-12-22"
---

## الهدف
توثيق حركة كل جهاز GPS عند نقله بين الفروع أو استلامه في العهدة/الصيانة مع ضمان موافقة المستلم ومنع فقدان الأجهزة.

## الخطوات
1. افتح **حركات الأجهزة** (`/inventory/movements`) لمتابعة الحركات المعلقة والمؤكدة والمرفوضة والملغاة.
2. لإنشاء حركة جديدة افتح `/inventory/movements/new` واختر المخزن المصدر والوجهة والمستلم والوحدات المطلوبة (ينشئ النظام رقم `DM-` وتصبح الحالة `in_transfer`).
3. يجب على **المستلم** فتح `/inventory/movements/:id` والضغط على **تأكيد الاستلام** لإتمام النقل، أو **رفض** مع ذكر السبب.
4. يمكن للمرسل إلغاء الحركة المعلقة لإعادة الوحدات فورًا إلى حالتها الأصلية بمخزن المصدر.
5. في عمليات العهدة والصيانة تُنشأ إذون `CV-` وتُسجل زيارات الصيانة (دخول/خروج) دون حذف سجل الزيارات السابقة.

## الأخطاء الشائعة وحلولها
- **محاولة إنشاء حركة لنفسك (422):** يجب اختيار مستلم آخر غير حسابك الحالي.
- **الجهاز لا يظهر متاحًا للبيع:** تأكد أنه ليس بحالة `in_transfer` في حركة معلقة لم تُؤكد أو تُرفض بعد.
- **صرف يدوي من العهدة مرفوض:** الصرف اليدوي يتطلب وجود إذن استلام مسبق للوحدة.
