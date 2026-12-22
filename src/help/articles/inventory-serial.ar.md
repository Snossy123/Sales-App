---
id: inventory-serial
locale: ar
section: inventory
routes: ["/inventory", "/inventory/branch", "/inventory/add", "/inventory/transfers", "/inventory/returns", "/inventory/warehouses", "/inventory/settings", "/inventory/accessories", "/inventory/accessory-packages", "/inventory/accessory-stock"]
roles: [super_admin, admin, sales]
permissions: [inventory.gps.view, inventory.branch.view, inventory.stock.add, stock.distribute.view, stock.return.view, warehouses.view, inventory.product.view, accessories.view, accessory_packages.view, accessory_stock.view]
modules: []
flags: []
title: "المخزون والسيريال والمخازن والإكسسوارات"
summary: "إدارة مخزون GPS المركزي ومخزون الفروع وتوليد أرقام المخزون والتوزيع والاسترجاع والإكسسوارات."
related: [device-movements, pos-contract, contract-problems, branches-and-switching]
updatedAt: "2026-12-22"
---

## الهدف
ضبط كميات وهوية وحدات GPS والإكسسوارات بين المخزن المركزي ومخازن الفروع دون تكرار أو فقدان للسيريال.

## الخطوات
1. راجع **مخزون GPS** (`/inventory`) أو **مخزون الفرع** (`/inventory/branch`) للاطلاع على المتاح والمباع والمحجوز وفي العهدة.
2. لتسجيل وارد جديد (لمن يملك الصلاحية) افتح **تسجيل مخزون** (`/inventory/add`)؛ ينشئ النظام إيصال وارد ويولّد وحدات بمعرّف مخزون مؤقت يبدأ بـ `356` (17 رقمًا) حتى يُكتب السيريال الحقيقي عند البيع أو الاستبدال.
3. لتوزيع الوحدات إلى الفروع افتح **توزيع المخزون** (`/inventory/transfers`)، ولإرجاعها إلى المركزي افتح **استرجاع مخزون** (`/inventory/returns`) برقم تحويل `TRF-`.
4. أدر المخازن من `/inventory/warehouses` وإعدادات المنتج وحدود التنبيه من `/inventory/settings`.
5. استخدم شاشات **الإكسسوارات** (`/inventory/accessories`، الباكدجات، والمخزون) لإدارة الكميات المرتبطة بنقطة البيع.
6. استخدم **تصدير CSV** لتنزيل أرصدة المخزون حسب فلاتر الشاشة.

## الأخطاء الشائعة وحلولها
- **ظهور أرقام تبدأ بـ `356` بدل السيريال:** هذا معرّف مخزون افتراضي لوحدات لم تُبع بعد؛ يُستبدل بالسيريال الحقيقي عند إنشاء العقد أو الاستبدال.
- **الاستبدال أو البيع يرفض المخزون:** تأكد من وجود وحدات متاحة (`available`) في **مخزن الفرع النشط** بلا سيريال حقيقي.
- **تنبيه انخفاض المخزون في اللوحة:** راجع الحد الأدنى في إعدادات المنتج أو وزّع وحدات إضافية من المخزن المركزي.
