# المرجع التفصيلي الشامل لنظام GPS للمبيعات (Exhaustive System Specification)

> **الإصدار والمرجعية:** مستخرج مباشرة من الكود الفعلي للنظام (`Sales-API` + `Sales-App`) ووثائق التشغيل المعتمدة لشركة **العراقي للتجارة (Eleraqy Trading)**.
> **الغرض:** مرجع وظيفي وتقني شامل لاختبار 100% من حالات النظام الوظيفية، السلبية، الصلاحيات، تحوّلات الحالات، والحالات الحدية (`Functional`, `Negative`, `RBAC`, `State-Transition`, `Edge-Case`).
> **قاعدة التوثيق:** كل سلوك مذكور هنا موثّق من المصدر الفعلي؛ وأي قاعدة غير محددة صراحة في المصدر تُوسم بـ `[معلومة غير محددة في المصدر / تحتاج تحقق]`.

---

## 1. نظرة عامة على النظام والبيئة

### 1.1 الهدف الأساسي للنظام: ما يفعله وما لا يفعله

#### السلوك الطبيعي
- **ما يفعله النظام:** نظام ERP/CRM مؤسسي (**نظام GPS للمبيعات**) مخصص لشركة **العراقي للتجارة (Eleraqy Trading)**، يغطي دورة العمل التجارية والمالية والإدارية بالكامل:
  1. إدارة الهيكل التنظيمي متعدد المنظمات (`Organizations`)، الإدارات (`Administrations`)، الفروع (`Branches`)، والأقسام (`Sections/Departments`).
  2. إدارة العملاء والموزعين والضامنين وسجل الأجهزة المملوكة والملف العام للعميل (`/c/:token`) وبوابة العميل (`/portal`).
  3. نقاط البيع والتعاقدات (`POS`, `POS Services`, `Accessories Sales`, `POS Flow`): بيع وتقسيط أجهزة تتبع GPS، الخدمات، الإكسسوارات والباكدجات، تجديد الاشتراكات، ونقل الملكية، مع طباعة قوالب العقود والإيصالات.
  4. المخزون: المخزن المركزي للإدارة، مخازن الفروع، التوزيع والإرجاع، حركات الأجهزة (`DeviceMovements`) بتأكيد مزدوج، عهدة الموظفين والعملاء والسوفت والصيانة (`CustodyVouchers`)، الإكسسوارات والباكدجات.
  5. الأقساط والتحصيل والمدفوعات: توليد الجداول، التحصيل الداخلي والخارجي (مركز الاتصال)، توزيع التحصيل، حسابات التحويل، التصالح (`Reconciliation`)، التعليق والاستئناف والترحيل، إجراءات التحصيل، الاسترداد والإلغاء في نفس اليوم.
  6. المراجعة: مراجعة التعاقدات، مراجعة التحصيلات، مراجعة مخزون الفرع، مراجعة المصروفات، طابور تقييم العملاء بعد التنفيذ، وطابور تجديد الاشتراكات.
  7. قسم المشاكل / حالات العقود (`ContractCases`): دعم فني، استرجاع، استبدال، إلغاء تعاقد، والتراجع عن الحالة.
  8. الـ CRM: خط وقائمة الترشيحات (`ReferralLeads`)، شجرة الترشيحات، المهام، الأنشطة، سجل المكالمات وإفاداتها، لوحة المدير التنفيذي (`CEO Dashboard`)، تقارير الموظفين ولوحة المتصدرين.
  9. المحاسبة (`Accounting`): دليل الحسابات الشجري، قيود اليومية والأرصدة الافتتاحية، التحويلات، الترحيل التلقائي (`TransactionMap`)، الميزانيات، و9 تقارير مالية.
  10. الموارد البشرية (`HRM`): الموظفون، الوظائف، أهداف المبيعات والعمولات، الورديات، الحضور والانصراف، تكامل أجهزة البصمة `ZKTeco` (عبر `UDP Pull` و `ADMS/PUSH`)، الإجازات والعطلات، البدلات والخصومات ومديونيات الموظفين، والرواتب ومسيراتها.
  11. الدعم الفني (`SupportTasks`)، الدردشة الداخلية (`Chat`)، الرسائل التلقائية عبر واتساب (`Messaging`)، الأسئلة الشائعة والمساعد الذكي (`FAQ`)، الملاحظات (`Feedback`)، سلة المهملات (`Trash`)، سجل التدقيق (`Activity Log`)، والعمل الأوفلاين للفروع (`Offline Branch Sync`).
- **ما لا يفعله النظام:**
  - **ليس نظام تتبع أسطول حي على الخريطة (Live Fleet Tracking)**؛ مصطلح «GPS» يشير إلى بيع أجهزة التتبع وتركيبها وإدارة عقودها وأقساطها وصيانتها واشتراكاتها.
  - **لا يحتوي على فواتير مشتريات أو تقادم ذمم دائنة فعلي**. تبويب **أعمار الذمم الدائنة (AP)** في `/accounting/reports` يعرض رسالة `accounting.accounts_payable_not_applicable` ونتيجة فارغة.

#### المعمارية وأوضاع التشغيل
- **الخلفية (`Sales-API`):** Laravel 12 (PHP 8.2)، MySQL 8، مصادقة `Laravel Sanctum` (Bearer tokens)، صلاحيات `spatie/laravel-permission`، سجل تدقيق `spatie/laravel-activitylog`، توثيق OpenAPI على `/docs/api` عبر `dedoc/scramble`.
- **الواجهة (`Sales-App`):** React 19 + TypeScript + Vite 8 + React Router 7 + Zustand + TanStack Query + React Hook Form + Zod + Tailwind CSS v4 + Axios + Recharts + Shepherd.js.
- **وضعان للتشغيل (`ERP_MODE`):**
  - `cloud` (السحابي — الافتراضي): يعمل بكامل الموديولات والترحيل المحاسبي.
  - `branch` (خادم فرع محلي أوفلاين): يعتمد على بوابة `BranchSetupGate` (`GET /api/v1/setup/status`)؛ إذا كان `needs_setup === true` يُعاد التوجيه إجبارياً إلى `/setup`، وإذا اكتمل الإعداد وحاول المستخدم فتح `/setup` يُعاد توجيهه إلى `/login`.
### 1.2 اللغة واتجاه الواجهة وتطبيع الأرقام
- **اتجاه الصفحة واللغة:** واجهة عربية أولاً (`<html dir="rtl" lang="ar">`)، Locale افتراضي `ar` / `ar_SA`، العملة الافتراضية `EGP`، المنطقة الزمنية `Africa/Cairo`، صيغة التاريخ `Y/m/d`، صيغة الوقت `12h`.
- **الخطوط والأيقونات:** `Noto Sans Arabic`، `Noto Naskh Arabic`، `IBM Plex Sans Arabic`، مع `Material Symbols Outlined` و `Font Awesome 6.5`.
- **تطبيق لغة المنظمة (`SetAppLocale`):** يقرأ `settings.general.default_locale` (`ar` أو `en`) ويضبط `app()->setLocale()` لكل طلب API.
- **تطبيع الأرقام (`NormalizeLatinDigits`):** يحوّل تلقائياً الأرقام العربية/الهندية/الفارسية في الـ Query و JSON Body و Form Inputs إلى أرقام لاتينية قبل تنفيذ أي قاعدة تحقق (`Validation`).

### 1.3 سلوك الشاشات الصغيرة والموبايل والقوائم الثابتة والمختصرة

#### القائمة الجانبية (`AppShell.tsx` + `SidebarNav.tsx`)
- مثبتة يمين الشاشة (`fixed right-0 z-[70] h-full`). على الشاشات الكبيرة المحتوى بهامش `lg:mr-[4.5rem]` يساوي عرض شريط الأيقونات.
- **الشاشات الصغيرة (`< 1024px` / `max-lg`):** تعمل كـ **Drawer** منزلق بالنصوص (`max-lg:w-64`, مخفية بـ `max-lg:translate-x-full`) بدون شريط أيقونات. عند الفتح تغطي الصفحة طبقة `bg-black/20 backdrop-blur-md` (`aria-label="إغلاق القائمة"`). تُغلق بالنقر على الطبقة أو تلقائياً عند تغيير المسار `location.pathname`.
- **الشاشات الكبيرة (`>= 1024px` / `lg`):** شريط أيقونات دائم بعرض `lg:w-[4.5rem]` (الشعار ومجموعات القائمة و«تعاقد جديد» وتسجيل الخروج، عبر `collapsed`). التمرير على الشريط أو زر القائمة في الشريط العلوي يوسّعه إلى `lg:w-64` فوق الصفحة مع البلور، والهامش يبقى `4.5rem`. خروج المؤشر يرجع للشريط الضيق إن لم تكن القائمة مثبتة. النقر على البلور أو تغيير المسار يلغي التوسيع والتثبيت. النقر على أيقونة مجموعة والشريط ضيق يفتح القائمة الموسعة والمجموعة معاً. لا يُحفظ الوضع في `localStorage`.
- **نظام الأكورديون:** مجموعة واحدة فقط مفتوحة في آن واحد (`openGroupId`)؛ تفتح تلقائياً المجموعة التي ينتمي لها المسار النشط، والافتراضي عند الدخول هو `'management'` لدوري `super_admin`/`admin` و `null` لباقي الأدوار. المجموعات الفرعية لا تظهر في شريط الأيقونات.

#### الشريط العلوي المثبت (`sticky top-0 z-40`) والأشرطة المساعدة
- **زر القائمة:** يفتح/يغلق الـ Drawer على `< 1024px`، ويثبّت القائمة أو يلغي تثبيتها على `>= 1024px`.
- **`BranchSwitcher` (الإدارة وفرع العمل):** تبديل **فرع العمل** النشط للمستخدم لعمليات البيع والتعاقد والمخزون (`persistActiveBranch`)، وهو مستقل تماماً عن **نطاق العرض** في لوحة التحكم. ولمستخدمي نطاق كل الشركة (`scope.organization` / `super_admin`) تظهر قائمة **الإدارة** بجانب **فرع العمل** لتصفية قائمة الفروع النشطة حسب الإدارة المختارة.
- **`SyncStatusIndicator`:** يظهر **فقط** في وضع `mode === 'branch'`؛ يستعلم كل 15 ثانية ويعرض نقطة نابضة تربط إلى `/sync-debug` بالحالات: `ONLINE / SYNCED` (أخضر)، `SYNCING` (برتقالي)، `OFFLINE` أو `SYNC ERROR` (أحمر)، مع آخر مزامنة وعدد العمليات المعلقة والفاشلة.
- **`ChatWidget`:** نافذة الدردشة الداخلية السريعة.
- **`IncompleteProceduresBanner`:** أيقونة سجل مع شارة عدد المسودات غير المكتملة للمستخدم (عدا الصفحة الحالية) تفتح قائمة بأزرار **متابعة** و **تجاهل** (بعد تأكيد `window.confirm`).
- **مساعد الأسئلة الذكي (`ChatbotWidget`):** أيقونة مدمجة في الشريط العلوي (`placement="header"`) تفتح نافذة المساعد أسفل الشريط العلوي دون تغطية الجداول عند الإغلاق، وتُغلق بزر الإغلاق أو النقر خارجها أو زر `Escape`.
- **أدوات العرض والإعدادات السريعة:** زر موحّد في الشريط العلوي يجمع التحكم في **حجم الخط** (90% حتى 130% مع حفظ الاختيار في `localStorage['gps-ui-zoom']` وزر **عادي** للعودة إلى 100%) وزر **تفعيل إشعارات المتصفح** عند بقاء إذن المتصفح على الحالة الافتراضية (`default`).
- **الإشعارات:** جرس مع عداد `unread_count` (يستعلم `/notifications` كل 20 ثانية)، زر **تعليم الكل كمقروء** (`POST /notifications/read-all`)، وإشعارات حركات الأجهزة (`device_movement_pending` / `device_movement_confirmed` / `device_movement_rejected`) تنقل مباشرة إلى `/inventory/movements/{device_movement_id}`.
- **بطاقة الحساب:** الحرف الأول + الاسم (رابط إلى `/profile`) + تسمية الدور + تسمية نطاق البيانات (`data_scope_label`).
- **عروض الترشيح النشطة (`ActiveRewardsBar`):** يظهر تحت الشريط العلوي لكل مستخدم داخل النظام، ويعرض ملخص العروض السارية مثل المبلغ عن كل تركيبة أو عدد التركيبات مقابل التجديد أو الهدية.
- **شريط مخزون الفرع المتحرك (`BranchStockTickerBar`):** يظهر أسفل الشريط العلوي **فقط** في المسارات `/pos*` و `/sales/accessories*` و `/invoices*`، ويعرض عدد الأجهزة المتاحة للبيع والإكسسوارات المتاحة في المخزن النشط.

#### شريط التنقل السفلي للموبايل (`MobileBottomNav.tsx`) والقوائم المختصرة
- **الشريط السفلي (`md:hidden`, `h-16`, `aria-label="التنقل السريع"`):**
  - **الرئيسية** (`/`): `super_admin`, `admin`, `sales`, `reviewer`, `collector`, `call_center`, `crm`, `accountant`, `hr_manager`.
  - **المخزون** (`/inventory`): `super_admin`, `admin`, `sales`.
  - **المبيعات** (`/pos`): `super_admin`, `admin`, `sales`.
  - **الأقساط** (`/installments`): `collector`.
  - **التقارير** (`/accounting/reports`): `super_admin`, `admin`, `accountant`.
  - **التقارير** (`/crm/reports`): `crm`.
  - *حالة استثنائية:* دور `support` لا يملك أي عناصر في `MOBILE_NAV_ITEMS` فيُخفى الشريط له بالكامل.
- **الاختصارات الثابتة:**
  - زر **«تعاقد جديد»** (`/pos`) أسفل القائمة الجانبية: يظهر لأدوار `super_admin`, `admin`, `sales` فقط، مع نقطة مؤشر عند وجود مسودة غير مكتملة (`posDevice`, `posService`, `posFlow`, `accessories`).
  - زر **«تسجيل الخروج»** في ذيل القائمة الجانبية (`POST /auth/logout` ثم `/login`).
  - **مساعد الأسئلة الذكي (`ChatbotWidget`):** مدمج في الشريط العلوي (`placement="header"`) في كل صفحات `AppShell` عدا صفحات طباعة العقود.
- **وضع الطباعة (`isContractPrintPath`):** مسارات العقود المطابقة لـ `/\/(contract-print|ownership-transfer-contract|service-contract|warranty-card)(\/|$)/` ومسار `/daily-reports/:id/print` تخفي القائمة الجانبية، الشريط العلوي، `ChatbotWidget`، و `MobileBottomNav` وتزيل الهوامش.
- **تخطيط بوابة العميل (`PortalLayout.tsx`):** قائمة جانبية ثابتة يمين الشاشة (`w-56`) ومحتوى بـ `mr-56` بدون Drawer متجاوب للموبايل؛ تحتوي 3 روابط فقط (`/portal`, `/portal/invoices`, `/portal/ledger`) + تسجيل الخروج (بينما `/portal/order-requests` موجود كمسار غير مدرج في القائمة).

#### تفعيل/تعطيل الوحدات (`enabled_modules`)
- القيم المسموحة في `organizations.enabled_modules`: `['crm', 'hrm', 'accounting']` (الافتراضي: الثلاثة مفعّلة).
- **قيد/ملاحظة فعلية من الكود:** رغم وجود `ModuleGate::allows($module)` و `ModuleSettingsService::isModuleEnabled($module)` وإمكانية التبديل من `/admin/settings`، لا يوجد حالياً Middleware على `routes/api.php` ولا شرط في `permissions.ts` أو `SidebarNav.tsx` يمنع الوصول أو يخفي القائمة بناءً على `enabled_modules`.

---

## 2. الأدوار والصلاحيات وسياق البيانات (RBAC & Scope)

### 2.1 الأدوار النظامية المحمية (11 دوراً في `SystemRoleCatalog`)

| # | Slug (Backend) | الاسم العربي | ربط الواجهة (`DemoRole`) | النطاق الافتراضي (Seeder) | الصفحة الافتراضية (`getDefaultRoute`) |
|---|---|---|---|---|---|
| 1 | `Admin` | مدير النظام | `super_admin` | `scope.organization` | `/` |
| 2 | `AdministrationManager` | مدير الإدارة | `admin` | `scope.administration` | `/crm/ceo` |
| 3 | `BranchManager` | مدير الفرع | `admin` | `scope.branch` | `/crm/ceo` |
| 4 | `Reviewer` | المراجعة | `reviewer` | `scope.branch` | `/sales/mission` |
| 5 | `Sales` | المبيعات | `sales` | `scope.branch` | `/sales/mission` |
| 6 | `Collector` | التحصيل | `collector` | `scope.branch` | `/installments` |
| 7 | `CallCenter` | مركز الاتصال | `call_center` | `scope.administration` | `/call-center/collections` |
| 8 | `Accountant` | المحاسبة | `accountant` | `scope.branch` | `/accounting` |
| 9 | `HrManager` | الموارد البشرية | `hr_manager` | `scope.branch` | `/hrm` |
| 10 | `CrmSpecialist` | مبيعات CRM | `crm` | `scope.branch` | `/crm/referrals` |
| 11 | `SupportEmployee` | الدعم الفني | `support` | `scope.branch` | `/support/my-tasks` |

- **موظف بلا دور (`StaffAuthorization::ensureStaffRole`):** أي موظف (`user_type !== 'customer_portal'`) لا يملك أي دور يُرفض بـ `403 Forbidden` (تسجيل الدخول وكل الطلبات) حتى يعيّن له مدير النظام دوراً يدوياً. لا يوجد إسناد تلقائي لأي دور.
- **تسلسل استنتاج `DemoRole` في الواجهة (`access.ts::getUserRole`):** `user.demo_role` ← `Admin` (`super_admin`) ← `AdministrationManager`/`BranchManager`/`Department Admin` (`admin`) ← `SupportEmployee` (`support`) ← `Reviewer` أو اسم عربي يحتوي «مراجعة» أو أي صلاحية `review.*` (`reviewer`) ← مطابقة جزئية لاسم الدور الأول ← مطابقة صلاحيات أساسية ← الافتراضي `'sales'`.

### 2.2 قوائم الحظر والاستثناءات (Denylists & Assignment Exclusions)
1. **نموذج القائمة السوداء للمديرين (`MANAGER_DENIED_PERMISSIONS`):**
   - يرث `AdministrationManager` صلاحيات الأدوار التشغيلية في إدارته، بما فيها الأدوار المخصصة وتخصيصات الصلاحيات، مع نطاق `scope.administration`. وتُستثنى صلاحيات `scope.*` الأخرى والصلاحيات الحصرية لـ `Admin`:
     - `system.settings.manage`
     - `sync.manage`
     - `scope.organization`
     - `roles.manage`
     - `payments.refund`
     - `sales.invoices.delete`
     - `trash.force_delete`
2. **صلاحيات مستبعدة من التعيين (`PERMISSION_ASSIGNMENT_EXCLUDED`):**
   - لا تُعرض ولا يمكن تعيينها لغير ذوي `scope.organization`:
     - `scope.organization`
     - `roles.manage`
     - `settings.manage`
     - `system.settings.manage`
     - `sync.manage`
     - `trash.force_delete`
     - `sales.invoices.delete`
3. **أدوار مستبعدة من التعيين (`ROLE_ASSIGNMENT_EXCLUDED`):**
   - في الخلفية: `Admin`، `AdministrationManager`، وأي دور يحتوي على صلاحية من `PERMISSION_ASSIGNMENT_EXCLUDED`.
   - في الواجهة: `Admin`، `AdministrationManager`، `Super Admin`.
4. **صلاحيات حصرية لـ `Admin`:** `scope.organization` و `system.settings.manage` و `roles.manage` و `sync.manage` و `trash.force_delete` و `sales.invoices.delete` و `payments.refund`. صلاحية `sales.invoices.edit` متاحة للأدوار التشغيلية التي مُنحت لها.

### 2.3 تخصيص صلاحيات الأدوار على مستوى الإدارة (`administration_role_permission_overrides`)
- **السلوك الطبيعي:** عندما يعدّل `AdministrationManager` دوراً محمياً من `PROTECTED_SLUGS` عبر `PUT /api/v1/admin/roles/{role}`، لا يتغير الدور العام في Spatie، بل يُحفظ تجاوز خاص بزوج `(administration_id, role_id)` في `administration_role_permission_overrides` بعد تصفية `PERMISSION_ASSIGNMENT_EXCLUDED`.
- **إعادة التعيين:** عبر `DELETE /api/v1/admin/roles/{role}/administration-permissions` (متاح فقط لـ `isAdministrationManager`).
- **متى يُتخطى التخصيص:** إذا لم يكن للمستخدم `administration_id`، أو كان يحمل دور `Admin`، أو يملك أي دور لديه `scope.organization`.
- **إنشاء دور مخصص:** غير ذوي `scope.organization` لا يمكنهم تعديل تعريف دور محمي (`403`)، وعند إنشاء دور جديد يتم توليد الـ `name` (slug) تلقائياً (`custom_xxxxxxxxxx`).

### 2.4 الكتالوج الكامل لمفاتيح الصلاحيات (من `RolePermissionSeeder` و `InventoryPermissionMap`)

| المجموعة | مفاتيح الصلاحيات الدقيقة |
|---|---|
| **Dashboard (16)** | `dashboard.view` (تمنح تلقائياً الـ 15 التالية في Seeder): `dashboard.sales_today`, `dashboard.invoices_today`, `dashboard.customers_count`, `dashboard.available_units`, `dashboard.pending_reviews`, `dashboard.overdue_installments`, `dashboard.due_this_week`, `dashboard.outstanding_balance`, `dashboard.recent_invoices`, `dashboard.overdue_installments_list`, `dashboard.pending_review_invoices`, `dashboard.previous_period`, `dashboard.sales_by_payment_term`, `dashboard.sales_by_source`, `dashboard.last_3_months` |
| **Daily Reports & Structure (3)** | `daily_reports.view`, `daily_reports.manage`, `branches.manage` |
| **Inventory — GPS & Stock (5)** | `inventory.gps.view`, `inventory.product.view`, `inventory.product.edit`, `inventory.stock.add`, `inventory.stock.receipts.view` |
| **Inventory — Branch & Custody (13)** | `inventory.branch.view`, `inventory.branch.add`, `inventory.branch.edit`, `inventory.branch.delete`, `inventory.branch.receive.view`, `inventory.branch.receive.add`, `inventory.branch.receive.edit`, `inventory.branch.receive.delete`, `inventory.branch.issue.view`, `inventory.branch.issue.add`, `inventory.branch.issue.edit`, `inventory.branch.issue.delete`, `inventory.branch.maintenance` |
| **Inventory — Transfers & Warehouses (8)** | `stock.distribute.view`, `stock.distribute`, `stock.return.view`, `stock.return`, `warehouses.view`, `warehouses.add`, `warehouses.edit`, `warehouses.sync` |
| **Inventory — Device Movements (7)** | `device_movements.view`, `device_movements.create`, `device_movements.confirm`, `device_movements.reject`, `device_movements.cancel`, `device_movements.transfer_quantity`, `device_movements.transfer_branch` |
| **Inventory — Accessories (12)** | `accessories.view`, `accessories.add`, `accessories.edit`, `accessories.delete`, `accessory_packages.view`, `accessory_packages.add`, `accessory_packages.edit`, `accessory_packages.delete`, `accessory_stock.view`, `accessory_stock.add`, `accessory_stock.distribute`, `accessory_stock.return` |
| **Customers & Distributors (9)** | `customers.manage`, `customers.view`, `customers.add`, `customers.edit`, `customers.delete`, `distributors.view`, `distributors.add`, `distributors.edit`, `distributors.delete` |
| **Promotions & Services (9)** | `promotions.view`, `promotions.add`, `promotions.edit`, `promotions.delete`, `services.view`, `services.add`, `services.edit`, `services.delete`, `contract_templates.view` |
| **Sales & POS (10)** | `sales.pos`, `sales.pos.new`, `sales.pos.services`, `sales.pos.accessories`, `sales.pos.catalog`, `sales.invoices.view`, `sales.invoices.change_action_branch`, `sales.invoices.edit`, `sales.invoices.delete`, `sales.daily_mission` |
| **Review (15)** | `review.view_queue`, `review.view_contracts`, `review.view_detail`, `review.approve`, `review.reject`, `review.print`, `review.manage_evaluation_questions`, `review.view_evaluation_queue`, `review.view_subscription_renewals`, `review.record_evaluation`, `review.view_collections`, `review.confirm_collections`, `review.view_branch_inventory`, `review.view_expenses`, `review.approve_expenses` |
| **Expenses (3)** | `expenses.submit`, `expenses.edit`, `expenses.delete` |
| **Installments & Payments (12)** | `installments.collect`, `installments.view`, `installments.reconcile`, `installments.assign`, `external_collections.collect`, `collection_accounts.manage`, `collection_accounts.view`, `collection_accounts.add`, `collection_accounts.edit`, `collection_accounts.delete`, `payments.view`, `payments.refund` |
| **Contract Cases (2)** | `contract_cases.manage`, `contract_cases.disburse` |
| **Admin, Trash, Audit & Help (12)** | `trash.view`, `trash.restore`, `trash.force_delete`, `faq.manage`, `feedback.view`, `users.manage`, `roles.manage`, `audit.view`, `settings.manage`, `system.settings.manage`, `sync.manage`, `reports.financial` |
| **CRM (25)** | `crm.access_all_leads`, `crm.access_own_leads`, `crm.access_all_schedule`, `crm.access_own_schedule`, `crm.access_all_campaigns`, `crm.access_own_campaigns`, `crm.access_contact_login`, `crm.access_sources`, `crm.access_life_stage`, `crm.access_proposal`, `crm.view_all_call_log`, `crm.view_own_call_log`, `crm.access_b2b_marketplace`, `crm.leads.manage`, `crm.activities.manage`, `crm.referrals.pipeline`, `crm.referrals.list`, `crm.tasks.view`, `crm.activities.view`, `crm.reports.referrals`, `crm.reports.owner_detail`, `crm.reports.leaderboard`, `crm.referrals.network`, `crm.reports.pipeline`, `crm.ceo.view` |
| **HRM (10)** | `hrm.leave.manage`, `hrm.leave.approve`, `hrm.attendance.manage`, `hrm.payroll.manage`, `hrm.shift.manage`, `hrm.holiday.manage`, `hrm.allowance.manage`, `hrm.sales_target.manage`, `hr.employees.manage` *(أُزيل المفتاح المكرر `hr.attendance.manage` ورُحّل إلى `hrm.attendance.manage`)* |
| **Accounting (13)** | `accounting.access_accounting_module`, `accounting.manage_accounts`, `accounting.view_journal`, `accounting.add_journal`, `accounting.edit_journal`, `accounting.delete_journal`, `accounting.map_transactions`, `accounting.view_transfer`, `accounting.add_transfer`, `accounting.edit_transfer`, `accounting.delete_transfer`, `accounting.manage_budget`, `accounting.view_reports` |
| **Support (4)** | `support.view_assigned_tasks`, `support.update_assigned_tasks`, `support.view_all_tasks`, `support.assign_tasks` |
| **Data Scope (4)** | `scope.organization`, `scope.administration`, `scope.branches`, `scope.branch` |

*(المفاتيح القديمة التي تم إزالتها واستبدالها في `InventoryPermissionMap`: `inventory.manage`, `inventory.branch.receive`, `inventory.branch.issue`, `stock.transfer`, `warehouses.manage`, `device_movements.manage`.)*

### 2.5 سياق ونطاق البيانات (Data Scoping Rules)
1. **عزل المنظمات (`OrganizationScope`):** Global Eloquent Scope يقيّد تلقائياً كل جدول يحتوي `organization_id` أو `business_id` بقيمة `OrganizationContext::id()` (في وضع `branch` يفرض `config('erp.branch.organization_id')`؛ في `cloud` يأخذ `user->organization_id` أولاً ولا يقبل `X-Organization-Id` إلا كـ fallback).
2. **أولوية `DataScopeResolver`:**
   - `organization` (`scope.organization`) → وصول كامل لكل الإدارات والفروع.
   - `administration` (`scope.administration` + `administration_id`) → كل فروع الإدارة.
   - `branches` (`scope.branches` + `administration_id`) → الفروع المسموحة في `user_branches` (وإن كانت فارغة فكل فروع الإدارة)، ويُحفظ الفرع النشط في `user.preferences['active_branch_id']`.
   - `branch` (`scope.branch` + `branch_id` أو `active_branch_id`، أو fallback عند وجود `branch_id` بلا scope) → فرع واحد فقط.
   - `none` → لا وصول (`whereRaw('1 = 0')`).
3. **نطاق كل فئة كيانات:**
   - **الكيانات المرتبطة بفرع (`BranchScope::apply`):** تصفية صارمة على `branch_id`.
   - **التعاقدات والفواتير (`BranchScope::applyInvoice`):** مسموح إذا كان `branch_id` **أو** `action_branch_id` (فرع التنفيذ) ضمن `branchIds`؛ وللقراءة فقط يُسمح أيضاً إذا كان المستخدم مخولاً برؤية العميل.
   - **العملاء والموزعون (`applyCustomerScope`):** نطاقها هو **كامل الإدارة (`administration_id`)** حتى لو كان المستخدم بنطاق `scope.branch`.
   - **المستخدمون (`applyUserScope`):** مقيدون بـ `administration_id`، ويُخفى ذوو `scope.organization` عن غيرهم، وتُفرض هرمية الفاعل عند الإنشاء/التعديل.
   - **المخازن (`assertWarehouseAccess`):** المركزي يُفحص بـ `administration_id`، ومخزن الفرع بـ `branch_id`.
   - **CRM والدعم الفني:** في CRM فصل بين `*_own_*` (`created_by` أو `assigned_to`) و `*_all_*`؛ في الدعم الفني بدون `support.view_all_tasks` يرى الموظف المهام المسندة لـ `employee_id` الخاص به فقط (`403` لغيرها).
   - **سجل المدفوعات (`/payments`):** فلتر **المصدر** متعدد الاختيار على `payment_source` (قسط، مقدم، دفعة تعاقد كاش، أوامر دفع، …). بجانب **إجمالي المدفوعات** يظهر مؤشر **1% من الإجمالي** حسب نفس الفلاتر/الفترة. دور المبيعات (`Sales`) يرى المدفوعات ذات `payment_method = 'cash'` فقط.

### 2.6 الاستثناءات والقواعد الخاصة بالصلاحيات
- **إجراءات مقيدة بصلاحية صريحة حتى لـ `admin` (`STRICT_ACTION_PERMISSIONS`):** `payments.refund`, `roles.manage`, `trash.force_delete`, `sales.invoices.delete`, `sales.invoices.edit`، وأي مفتاح يبدأ بـ `inventory.branch.receive.` أو `inventory.branch.issue.`، ومفاتيح `services.*` و `contract_templates.view` و `hrm.*` و `hr.employees.manage`. كما أن `/admin/settings` محصور بدور `Admin` مع صلاحية `system.settings.manage`.
- **توافق `.manage` القديم في الواجهة (`userCanCrud`):** `customers.manage` و `distributors.manage` و `collection_accounts.manage` تمنح `view/add/edit` فقط (لا تمنح أي مفتاح `.manage` صلاحية `delete`؛ الحذف يتطلب `.delete` الصريحة). والخدمات تعتمد `services.*` فقط دون `settings.manage`.
- **مسارات مسموحة بدون صلاحية إضافية:**
  - طباعة العقود (`/invoices/:id/contract-print`, `/invoices/:id/ownership-transfer-contract`, `/invoices/:id/service-contract/:lineId?`, `/invoices/:id/warranty-card`)، و `/profile`، و `/contracts/:id`: طباعة كارت الضمان بنفس صلاحية عرض العقود (`sales.invoices.view` أو `review.view_contracts`) مع فحص الـ API. `/profile` و `/contracts/:id` متاحة لأي مستخدم موظف مسجل (مع فحص الـ API).
  - `GET /me/sales-target`: الموظف يرى تارجت المبيعات الساري لحسابه (الفترة، المحقق/المطلوب، العمولة، والعقود المحتسبة) بدون `hrm.sales_target.manage`. إنشاء الأهداف وتعديلها يبقى على `/hrm/sales-targets`.
  - `/help/faq`, `/feedback`, `/sync-debug`: تتطلب `dashboard.view` فقط.
  - `/messages`: متاحة لكل مستخدمي الموظفين المسجلين دون صلاحية إضافية.
- **حذف العقود الكامل (`DeleteContractAction` / `bulk-delete`):** يتطلب الصلاحية `sales.invoices.delete` (لـ `Admin` افتراضياً، ومحجوبة عن المديرين) بدل فحص اسم الدور.
- **مهمة اليوم (`/sales/mission`):** ممنوعة على أدوار المديرين (`403`).
- **تعديل العقد بعد الاعتماد والعقود المغلقة:**
  - زر **تعديل العقد** متاح لكل أنواع البيع النشطة: تعاقد جديد، تجديد اشتراك، نقل ملكية، وخدمات مجمّعة (`mixed`) — بنفس صلاحيات التعديل قبل/بعد المراجعة. التجديد ونقل الملكية يُعدَّلان من شاشة POS؛ الخدمات المجمّعة من شاشة تعاقد الخدمات.
  - `review_status` = `pending` أو `rejected` ← يتطلب `sales.invoices.edit`.
  - `review_status` = `approved` ← يتطلب `sales.invoices.edit`.
  - العقود المغلقة (`returned` / `cancelled`) ← يُمنع التعديل العادي؛ يُسمح فقط بـ `PATCH /sales-invoices/{id}/corrections` للحقول التاريخية فقط (`CLOSED_LINE_FIELDS` + `invoice_date`, `notes`)؛ وتغيير `action_branch_id` يتطلب `sales.invoices.change_action_branch`.
  - تغيير فرع التنفيذ وحده يبقى متاحًا عبر `PATCH /sales-invoices/{id}/execution-branch` للأنواع التي لا تستبدل مخزون (`mixed` / تجديد / نقل ملكية)، بينما التعاقد الجديد يغيّر الفرع من شاشة التعديل مع اختيار جهاز المخزن البديل.
  - الاسترداد والإلغاء المالي (`refund`/`void`) ← يتطلب `payments.refund` المحجوبة عن مدير الإدارة ومدير الفرع.

---

## 3. خريطة الشاشات والمسارات (Routes & Navigation)

### 3.1 المسارات الظاهرة في الشريط الجانبي (Sidebar-Visible Routes)

| المجموعة | التسمية العربية | المسار | الأدوار (`permissions.ts`) | الصلاحية المطلوبة |
|---|---|---|---|---|
| **مستقل** | مهمة اليوم | `/sales/mission` | `sales, collector, reviewer` | `sales.daily_mission` |
| **مستقل** | لوحة التحكم | `/` | `super_admin, admin, sales, reviewer, collector` | `dashboard.view` |
| **مستقل** | العملاء | `/customers` | `super_admin, admin, sales, collector` | `customers.manage \| customers.view` |
| **مستقل** | الموزعين | `/distributors` | `super_admin, admin, sales, collector` | `customers.manage \| distributors.view` |
| **الإدارة** | الإدارات | `/departments` | `super_admin` | `branches.manage` |
| **الإدارة** | كل الفروع / فروع الإدارة | `/branches` | `super_admin, admin` | `branches.manage` |
| **الإدارة** | الأقسام | `/sections` | `super_admin, admin` | `branches.manage` |
| **الإدارة** | لوحة الإدارة | `/gps/management` | `admin` | `branches.manage` |
| **الإدارة** | البيان اليومي | `/daily-reports` | `super_admin, admin, sales, reviewer, collector` | `daily_reports.view` |
| **الإدارة** | تشخيص المزامنة | `/sync-debug` | `super_admin, admin` *(ومسموح في routeRoles لـ `sales, reviewer, collector`)* | `dashboard.view` |
| **قسم التعاقدات** | تعاقد جديد | `/pos` | `super_admin, admin, sales` | `sales.pos.new \| sales.pos` |
| **قسم التعاقدات** | تعاقد خدمات | `/pos/services` | `super_admin, admin, sales` | `sales.pos.services \| sales.pos` |
| **قسم التعاقدات** | بيع إكسسوارات | `/sales/accessories` | `super_admin, admin, sales` | `sales.pos.accessories \| sales.pos` |
| **قسم التعاقدات** | تعاقد تجريبي | `/pos/flow` | `super_admin, admin, sales` | `sales.pos.*` |
| **قسم التعاقدات** | سجل المدفوعات | `/payments` | `super_admin, admin, sales, collector, reviewer` | `payments.view` |
| **قسم التعاقدات** | دليل الأسعار | `/pricing/catalog` | `super_admin, admin, sales` | `sales.pos.catalog \| sales.pos` |
| **قسم التعاقدات** | العروض | `/pricing/promotions` | `super_admin, admin, sales` | `promotions.view` |
| **قسم التعاقدات** | تجديد الاشتراكات | `/review/subscription-renewals` | `super_admin, admin, reviewer` | `review.view_subscription_renewals` |
| **قسم التعاقدات** | طلب مصروف | `/expenses/new` | `super_admin, admin` | `expenses.submit` |
| **قسم الأقساط** | تحصيل الأقساط | `/installments` | `super_admin, admin, collector` | `installments.view` |
| **قسم الأقساط** | توزيع التحصيل | `/installments/assignments` | `super_admin, admin` | `installments.assign` |
| **قسم الأقساط** | التحصيلات الخارجية | `/call-center/collections` | `super_admin, admin, call_center` | `external_collections.collect` |
| **قسم الأقساط** | حسابات التحويل | `/admin/collection-accounts` | `super_admin, admin` | `collection_accounts.manage \| view` |
| **المبيعات (CRM)** | خط الترشيحات | `/crm/referrals` | `super_admin, admin, crm` | `crm.referrals.pipeline` |
| **المبيعات (CRM)** | قائمة الترشيحات | `/crm/referrals/list` | `super_admin, admin, crm` | `crm.referrals.list` |
| **المبيعات (CRM)** | المهام | `/crm/tasks` | `super_admin, admin, crm` | `crm.tasks.view` |
| **المبيعات (CRM)** | سجل المكالمات | `/crm/call-logs` | `super_admin, admin, crm` | `crm.view_own_call_log \| crm.view_all_call_log` |
| **المبيعات (CRM)** | الأنشطة | `/crm/activities` | `super_admin, admin, crm` | `crm.activities.view` |
| **المبيعات (CRM)** | تقارير الترشيحات | `/crm/reports` | `super_admin, admin, crm` | `crm.reports.referrals` |
| **المبيعات (CRM)** | أداء الموظف | `/crm/reports/owner-detail` | `super_admin, admin, crm` | `crm.reports.owner_detail` |
| **المبيعات (CRM)** | لوحة المتصدرين | `/crm/reports/leaderboard` | `super_admin, admin, crm` | `crm.reports.leaderboard` |
| **المبيعات (CRM)** | شجرة الترشيحات | `/crm/referrals/network` | `super_admin, admin, crm` | `crm.referrals.network` |
| **المبيعات (CRM)** | حالات الترشيح | `/crm/reports/owner-pipeline` | `super_admin, admin, crm` | `crm.reports.pipeline` |
| **المبيعات (CRM)** | لوحة المدير | `/crm/ceo` | `super_admin, admin, crm` | `crm.ceo.view` |
| **المراجعة** | مراجعة التعاقدات | `/invoices/review` | `super_admin, admin, reviewer` | `review.view_queue \| view_detail` |
| **المراجعة** | مراجعة التحصيلات | `/review/collections` | `super_admin, admin, reviewer` | `review.view_collections` |
| **المراجعة** | مراجعة مخزون الفرع | `/review/branch-inventory` | `super_admin, admin, reviewer` | `review.view_branch_inventory` |
| **المراجعة** | مراجعة المصروفات | `/review/expenses` | `super_admin, admin, reviewer` | `review.view_expenses` |
| **المراجعة** | كل التعاقدات | `/invoices` | `super_admin, admin, reviewer, sales` | `review.view_contracts \| sales.invoices.view` |
| **المراجعة** | تقييم العملاء | `/review/evaluation-queue` | `super_admin, admin, reviewer` | `review.view_evaluation_queue` |
| **المراجعة** | أسئلة التقييم | `/review/evaluation-questions` | `super_admin, admin, reviewer` | `review.manage_evaluation_questions` |
| **قسم المشاكل** | قائمة المشاكل | `/problems` | `super_admin, admin, reviewer, collector` | `contract_cases.manage` |
| **الموارد البشرية** | نظرة عامة / الموظفون / الوظائف / التقارير | `/hrm`, `/hrm/employees`, `/hrm/jobs`, `/hrm/reports` | `super_admin, admin, hr_manager` | `hr.employees.manage` |
| **الموارد البشرية** | أهداف المبيعات | `/hrm/sales-targets` | `super_admin, admin, hr_manager` | `hrm.sales_target.manage` |
| **الموارد البشرية** | الحضور / أجهزة البصمة | `/hrm/attendance`, `/hrm/zk-devices` | `super_admin, admin, hr_manager` | `hrm.attendance.manage` |
| **الموارد البشرية** | الإجازات / أنواع الإجازة | `/hrm/leaves`, `/hrm/leave-types` | `super_admin, admin, hr_manager` | `hrm.leave.manage` |
| **الموارد البشرية** | الورديات / العطلات / البدلات | `/hrm/shifts`, `/hrm/holidays`, `/hrm/allowances` | `super_admin, admin, hr_manager` | `hrm.shift/holiday/allowance.manage` |
| **الموارد البشرية** | الرواتب / مسيرات الرواتب | `/hrm/payroll`, `/hrm/payroll-groups` | `super_admin, admin, hr_manager` | `hrm.payroll.manage` |
| **الموارد البشرية** | إعدادات HRM | `/hrm/settings` | `super_admin, admin, hr_manager` | `hrm.settings.manage` |
| **المحاسبة** | نظرة عامة / الإعدادات | `/accounting`, `/accounting/settings` | `super_admin, admin, accountant` | `accounting.access_accounting_module` |
| **المحاسبة** | دليل الحسابات / القيود / التحويلات / الربط / التقارير / الميزانيات | `/accounting/chart-of-accounts`, `/journal-entries`, `/transfers`, `/transactions`, `/reports`, `/budgets` | `super_admin, admin, accountant` | `accounting.manage_accounts / view_journal / view_transfer / map_transactions / view_reports / manage_budget` |
| **الدعم الفني** | مهامي | `/support/my-tasks` | `super_admin, admin, support` | `support.view_assigned_tasks` |
| **الدعم الفني** | إدارة المهام | `/support/tasks` | `super_admin, admin` | `support.view_all_tasks \| assign_tasks` |
| **المخزون** | مخزون GPS / مخزون الفرع / حركات الأجهزة / تسجيل / توزيع / استرجاع / المخازن / الإكسسوارات / الباكدجات / مخزون الإكسسوارات / إعدادات المنتج | `/inventory`, `/inventory/branch`, `/inventory/movements`, `/inventory/add`, `/inventory/transfers`, `/inventory/returns`, `/inventory/warehouses`, `/inventory/accessories`, `/inventory/accessory-packages`, `/inventory/accessory-stock`, `/inventory/settings` | `super_admin, admin` *(و `sales` لأول 3 مسارات)* | صلاحيات المخزون المناظرة لكل شاشة |
| **الخدمات** | الخدمات / إضافة خدمة / نماذج العقود | `/services`, `/services/add`, `/contract-templates` | `super_admin, admin` | `services.view \| services.add \| contract_templates.view` |
| **الإعدادات** | المستخدمون / الأدوار / سجل التدقيق / سلة المهملات / إدارة الأسئلة / ملاحظات المستخدمين | `/admin/users`, `/admin/roles`, `/admin/activity-log`, `/admin/trash`, `/admin/faq`, `/admin/feedback` | `super_admin, admin` | `users.manage`, `roles.manage`, `audit.view`, `trash.view`, `faq.manage`, `feedback.view` |
| **الإعدادات** | إعدادات النظام | `/admin/settings` | `super_admin` فقط | `system.settings.manage` *(مع دور `Admin`)* |
| **الإعدادات** | دليل الاستخدام | `/help/manual` | `super_admin, admin` | — |
| **الإعدادات** | المساعدة / ملاحظات | `/help/faq`, `/feedback` | جميع الأدوار عدا `support` | `dashboard.view` |
| **الإعدادات** | الرسائل | `/messages` | جميع أدوار الموظفين | لا توجد صلاحية إضافية بعد تسجيل الدخول |

- **إخفاء المهام والأنشطة لإدارة:** من إعدادات النظام ← تبويب **المبيعات والتقسيط** ← بطاقة **صفحات المبيعات حسب الإدارة**. إلغاء **إظهار صفحة المهام** أو **إظهار صفحة الأنشطة** يخفي المسار `/crm/tasks` أو `/crm/activities` من الشريط ومن الدخول المباشر طالما الإدارة الحالية هي تلك الإدارة. نفس الإعداد يطبَّق على شاشة **أداء الموظف** (`/crm/reports/owner-detail` و `/crm/reports/owners/:userId`) حسب إدارة فرع الموظف: إلغاء الأنشطة يخفي بطاقة **النشاط اليومي** ومؤشر **إجمالي الأنشطة**، وإلغاء المهام يخفي بطاقة **المهام** ورابط فتح المهام. إن لم تُعرف إدارة الفرع تُستخدم الإدارة الحالية. الحفظ يكتب `settings.crm_tasks_enabled` و `settings.crm_activities_enabled` دون مسح باقي إعدادات الإدارة.

### 3.2 المسارات المخفية والمباشرة والطباعة والبوابة وإعادة التوجيه
- **مسارات التفاصيل والإنشاء والتعديل المباشرة:**
  - `/departments/:id` (`super_admin` فقط)، `/branches/:id`
  - `/inventory/movements/new`، `/inventory/movements/:id`
  - `/sales/maintenance`، `/services/:id/edit`، `/contract-templates/:key/preview`
  - `/distributors/add`، `/distributors/:id`
  - `/customers/add`، `/customers/:id/edit`، `/customers/:id`
  - `/invoices/mine` (تعاقداتي — تُفتح من شاشة POS)، `/invoices/:id/edit`، `/invoices/:id`، `/contracts/:id`
  - `/invoices/review/:id`، `/review/collections/:id`، `/review/expenses/:id`، `/review/evaluation-queue/:id`
  - `/profile` (حسابي من الشريط العلوي): بيانات الموظف، وبطاقة هدف المبيعات الساري، وقائمة العقود المحتسبة عليه.
  - `/accounting/chart-of-accounts/:id/ledger`، `/hrm/employees/:id`، `/admin/roles/:roleId/permissions`
  - `/crm/referrals/add`، `/crm/referrals/:id`، `/crm/reports/owners/:userId`
- **مسارات الطباعة:**
  - `/payments/:id/receipt` (خارج `AppShell`, تتطلب `payments.view`)
  - `/daily-reports/:id/print` (`daily_reports.view`)
  - `/invoices/:id/contract-print`، `/invoices/:id/ownership-transfer-contract`، `/invoices/:id/service-contract/:lineId`، `/invoices/:id/service-contract`، `/invoices/:id/warranty-card?line=` (كارت الضمان لتعاقد جديد فقط: وش وضهر بمقاس 85.6×54 مم لماكينة الكارت، بنفس صلاحية طباعة العقود).
- **المسارات العامة والبوابة والإعداد:**
  - `/setup` (إعداد سيرفر الفرع)، `/c/:token` (ملف العميل العام بدون دخول)، `/login`
  - `/portal/login`، `/portal`، `/portal/invoices`، `/portal/ledger`، `/portal/order-requests` (غير مدرج في قائمة `PortalLayout`).
- **إعادة التوجيه التلقائي (Redirects):**
  - `/crm` → `/crm/referrals`
  - `/crm/reports/owner-summary` → `/crm/reports`
  - `/crm/reports/employees/:userId` → `/crm/reports/owners/:userId` (مع الحفاظ على query string)
  - `*` → `/`
- **خريطة الـ Backend API الرئيسية:**
  - `/api/v1/*`: المسارات العامة (`setup/*`, `auth/login`, `portal/auth/login`, `public/customer-profile/{token}` بـ `throttle:60,1`, `offline/*` بمصادقة `X-Branch-Key/Secret`)، مسارات الموظفين المحمية بـ `['auth:sanctum', 'organization.context', 'portal.block']`، ومسارات البوابة `/api/v1/portal/*` المحمية بـ `['auth:sanctum', 'portal.only']`.
  - `/iclock/*`: مسارات ZKTeco ADMS/PUSH (`GET/POST /iclock/cdata`, `GET /iclock/getrequest`, `POST /iclock/devicecmd`) بدون مصادقة مع `throttle:120,1`.
  - `/devs/*`: لوحة المطورين (معطلة افتراضياً عبر `ENABLE_DEV_DASHBOARD=false` وتُرجع `404`، وبـ Guard مستقل `developer`) + `/telegram/webhook`.

---

## 4. الكيانات والبيانات والحقول وقواعد التحقق (Entities, Fields & Validation Rules)

**ترقية الـ API:** تُقرأ الأقسام وتدار عبر `/api/v1/sections`، ويشير `section_id` لدى الموظف والمستخدم إلى القسم. تستخدم عمليات المخزون المركزي `/api/v1/administration-stock/{add|distribute|return}` مع `administration_id`، وتظهر ملخصاتها في `administration_stock`.

قبل نشر الـ API والواجهة معاً، خذ نسخة احتياطية من قاعدة البيانات وملفات التسجيل. شغّل `php artisan entities:validate-cutover` وعالج الصفوف الواردة في التقرير، ثم افحص الملفات بـ `php artisan crm:privatize-call-recordings`. أثناء نافذة الصيانة، أوقف عمليات الكتابة والمزامنة، طبّق الترحيلات، وشغّل `php artisan crm:privatize-call-recordings --apply` لنقل النسخ العامة بعد التحقق من مطابقة الملفات الخاصة. تحقّق من تشغيل تسجيل قديم بحساب مخوّل قبل إعادة فتح النظام.

### 4.1 الهيكل التنظيمي والإعدادات (`Core / Admin`)
- **الإدارة (`Administration`):**
  - **إلزامي:** `name_ar` (`max:255`). **اختياري:** `address` (`max:500`), `phone` (`max:50`), `is_active` (bool).
  - **تلقائي:** `code = ADM-XXXXXX` + إنشاء مخزن مركزي (`WH-HQ-{id}`, `is_central = true`).
  - **إعدادات الإدارة (`settings`):** `reconciliation_enabled`, `overdue_grace_days` (0..90), `late_fee_mode` (`daily_fixed|percent`), `late_fee_daily_amount` (>=0), `late_fee_percent` (0..100), `waive_late_fee_on_close`, `crm_tasks_enabled`, `crm_activities_enabled` (الغياب أو `true` يُبقي الصفحة ظاهرة؛ `false` يخفيها عن هذه الإدارة فقط)، و `messaging.*` (`whatsapp_enabled`, `driver: inherit|twilio|http|log`, `follow_up_phone(30)`, `follow_up_label(255)`, `append_follow_up_link`, `twilio.*`, `http.*`).
  - **الأرشفة:** `DELETE /api/v1/administrations/{id}` يضبط `is_active=false` للإدارة وفروعها ومخازنها ويحفظ سجلاتها ومخزونها.
- **الفرع (`Branch`):**
  - **إلزامي:** `name_ar` (`max:255`). **اختياري:** `administration_id`, `address`, `phone`, `is_active`. **تلقائي:** `code = BR-XXXXXX` + مخزن فرع + أقسام افتراضية.
  - **رسائل المنع عند الحذف:** `"لا يمكن حذف فرع له مخزون أو حركات"` | `"لا يمكن حذف فرع مرتبط بفواتير"`.
- **القسم (`Section`):**
  - **إلزامي:** `branch_id`, `name_ar` (`max:255`). **تلقائي:** `code = SEC-XXXXXX`.
  - **رسالة المنع عند الحذف:** `"لا يمكن حذف قسم مرتبط بموظفين"`.
- **المستخدم (`User`):**
  - **إلزامي:** `name` (`max:255`), `email` (`unique:users`), `password` عند الإنشاء (الحد الأدنى هو الأكبر من 8 وإعداد المنظمة، والحد الأقصى 128). حقل كلمة المرور اختياري عند التعديل.
  - **اختياري/شرطي:** `administration_id`, `branch_id` (`required_if:create_employee,true`), `branch_ids[]`, `section_id`, `user_type` (`in:staff`), `create_employee`, `role_names[]`.
  - **رسائل التحقق الهرمي والحذف:** `"الفرع المحدد غير موجود."` | `"الفرع لا يتبع الإدارة المحددة."` | `"القسم المحدد غير موجود."` | `"القسم لا يتبع الفرع المحدد."` | `"لا يمكن حذف حسابك الحالي."`.
- **الدور (`Role`):**
  - **إلزامي:** `name_ar` (`max:255`). **اختياري:** `name` (`regex:/^[A-Za-z][A-Za-z0-9_]*$/`, `unique:roles`), `permissions[]`.
- **إعدادات المنظمة (`OrganizationSettings`):**
  - `general`: `theme_color` (`^#[0-9A-Fa-f]{6}$`), `currency`(10), `timezone`(64), `default_locale` (`ar|en`), `date_format`, `time_format` (`12h|24h`), `fiscal_year_start_month` (1..12)، والشعار `logo` (`image|max:2048`).
  - `sales`: `invoice_prefix` (`INV`), `require_invoice_review` (`true`), `review_installment_order` (`before_installments|after_installments`), `block_contract_on_review`, `allow_negative_inventory`, `default_payment_term` (`cash|credit|installment`), `max_installment_months` (1..120, افتراضي 24), `installment_interval_days` (1..365, افتراضي 30), `cash_to_installment_grace_days` (0..365, افتراضي 7), `overdue_grace_days` (0..90), `late_fee_mode`, `late_fee_daily_amount`, `late_fee_percent`, `min_down_payment_percent` (0..100), `enable_installation_fee`, `allow_disable_installation_fee_in_sale`.
  - `security`: `session_timeout_minutes` (5..1440), `password_min_length` (8..128), `force_password_change_on_first_login`, `audit_log_retention_days` (30..3650), `log_ip_addresses`.
  - `messaging`: `whatsapp_enabled`, `reminder_days_before` (0..30), مفاتيح التفعيل وقوالب الرسائل (`max:2000`).

### 4.2 العملاء والموزعون (`Customers & Distributors`)
- **العميل (`Customer`):**
  - **إلزامي:** `name` (`max:255`), `phone` (`max:50`).
  - **اختياري/شرطي:** `administration_id`, `branch_id`, `sales_user_id` (إلزامي عند تحديد `acquisition_source`), `phone_2`, `phone_3`, `extra_phones` (`*.number` إلزامي معها), `national_id`(50), `address`, `distinctive_mark`, `city`(100), `status` (`active|blocked`), `credit_score` (0..100), `email`, `dob`, `guarantors` (`*.name` و `*.phone` إلزاميان), `acquisition_source` (`customer_referral|social`), `referred_by_customer_id`, صورة `photo` (`jpeg/jpg/png/webp|max:2048`).
  - **قواعد المنع:** عند `customer_referral` يجب أن يكون المرشح موزّعاً (`"العميل المرشح يجب أن يكون موزّعاً."`) ويُربط العميل تلقائياً بـ `distributor_id` و `branch_id` الخاص بالمرشح؛ عند `social` يُصفّر `referred_by_customer_id` و `distributor_id`. يمنع حذف عميل لديه فواتير مؤكدة (`"لا يمكن حذف عميل لديه تعاقدات مؤكدة."`).
  - **الملف العام في بروفايل العميل (`/customers/:id`):** يظهر رابط `/c/{public_token}` بجانب **نسخ رابط البروفايل**، وزر **عرض ما يراه العميل** يفتح نفس الصفحة العامة في تبويب جديد بدون تسجيل دخول حتى يراجع الدعم ما يراه العميل. تبويب **الضمان** يعرض كارت أجهزة **التعاقد الجديد** فقط وزر **طباعة الكارت**. قسم **مكافآت الترشيح** يعرض الرصيد الصالح والكوبونات والهدايا، وزر **تم التسليم** يظهر لمن يعدّل العميل بعد التحقق من صلاحية الهدية.
  - **تسجيل جهاز للعميل (`RegisterCustomerDevice`):** إلزامي: `origin` (`legacy|external`), `serial_number` (السريال السوفت — أرقام لاتينية), `sim_number` (أرقام لاتينية), `username`. في **عميل قديم (أجهزة قبل السيستم)** عند إضافة/تعديل عميل وفي شاشات تجديد الاشتراك والخدمات عند اختيار **تسجيل جهاز غير موجود في السيستم** يُطلب أيضًا **السريال الفعلي** (`physical_serial`) جنب السريال السوفت قبل إكمال التسجيل. اختياري/شرطي عبر الـ API فقط: `physical_serial` (إن لم يُرسل يُساوي `serial_number`), `product_model_id`, `renewal_type` (`annual|permanent`), `subscription_renewal_date`, `remaining_installment_count` (>=1, `required_with:installment_amount`), `installment_amount` (>=0.01), `first_due_date`. رسائل المنع: `"هذا الجهاز مسجل لعميل آخر. استخدم نقل الملكية."` | `"الجهاز موجود في المخزن ويجب بيعه بعقد جديد."`. يُمنع الاسم المحجوز `Eleraqy` والأسماء المكررة داخل المنظمة بعد إزالة الفراغات ومقارنة الحروف دون تمييز حالتها.
- **الموزع (`Distributor`):**
  - **إلزامي:** `branch_id`, `code` (`max:50`, فريد بالمنظمة), `name` (`max:255`).
  - **اختياري/شرطي:** `name_ar`, `phone` (إلزامي عند عدم تمرير `customer_id`: `"رقم الهاتف مطلوب لإنشاء العميل المرتبط بالموزع."`), `type` (`center|free`), `customer_id`, `status` (`active|inactive`), `agreed_amount` (>=0), `commission_percent` (0..100), `commission_tier_threshold` (int >=0), `commission_tier_increment` (0..100).
  - **رسائل المنع:** `"العميل يجب أن يكون في نفس إدارة الموزع."` | `"هذا العميل مرتبط بموزع آخر بالفعل."` | `"لا يمكن حذف موزّع مرتبط بعملاء."` | `"لا يمكن حذف موزّع لديه تعاقدات."`.

### 4.3 المخزون والأجهزة وحركات الأجهزة والعهد والإكسسوارات (`Inventory`)
- **المخزن (`Warehouse`):** إلزامي: `branch_id`, `name`, `code`. يُنشأ بـ `is_central = false`. تعديل المركزي ممنوع (`"لا يمكن تعديل المخزن المركزي من هنا."`).
- **منتج GPS (`ProductModel` — `GPS-PRO`):** حقول التسعير (`cash_price`, `installment_price`, `sell_price` >=0.01؛ أسعار السنوي ومدى الحياة الداخلي والخارجي؛ `annual_renewal_price`, `device_debt_price`, `monthly_interest_amount`, `installation_commission` >=0؛ `min_stock_level` >=0).
- **وحدة الجهاز (`ProductUnit`):**
  - في مخزون الفرع: إلزامي `warehouse_id` (مخزن فرع وإلا `"اختر مخزن فرع"`), `serial_number` (فريد في `serial_number` و `imei`), `inventory_bucket` (`new` أو أحد `custodyBuckets`), و `custody_customer_id` عند `custody_customer`.
  - منع تغيير المخزن من التعديل (`"استخدم حركة الأجهزة لتغيير المخزن"`), ومنع حذف وحدة مرتبطة بعقد/عهدة/حركة (`"لا يمكن حذف جهاز مرتبط بعقد أو سجل عهدة أو حركة نقل"`).
- **إضافة/توزيع/إرجاع المخزون (`AdministrationStock`):** `administration_id`, `branch_id` (للتوزيع والإرجاع), `quantity` (1..500). رسائل المنع: `"الفرع غير تابع لهذه الإدارة."` | `"الكمية المعلقة المتاحة {n} قطعة فقط."` | `"المخزون المتاح في الفرع {n} قطعة فقط."` | `"مخزن المصدر والوجهة يجب أن يكونا مختلفين."`.
- **حركة الأجهزة (`DeviceMovement` — `DM-000001`):**
  - إلزامي: `from_warehouse_id`, `to_warehouse_id`, `recipient_user_id` + (`product_unit_ids[]` أو `quantity >= 1` مع `product_model_id`).
  - رسائل المنع: `"يجب أن يكون المستلم شخصاً غير المرسل."` | `"المستلم غير صالح."` | `"الحركة ليست بانتظار التأكيد."` | `"غير مصرح لك بتأكيد أو رفض هذه الحركة."` | `"غير مصرح لك بإلغاء هذه الحركة."` | `"واحدة أو أكثر من الأجهزة لم تعد في مخزن المصدر."`.
- **إذن العهدة (`CustodyVoucher` — `CV-000001`):**
  - استلام: `product_unit_id` أو `serial_code`، `employee_id`، `branch_id`، `inventory_bucket`، و `customer_id` عند `custody_customer`. إذا لم يُسجل السيريال بلا `register`: `"الجهاز غير مسجل — يرجى إدخال بياناته أولاً."`. عند تمرير `customer_id` (سوفت/صيانة/عهدة عميل) يُضبط أيضاً `owner_customer_id` إذا كان الجهاز بلا مالك سابق، فيظهر ضمن **الأجهزة الحالية** في صفحة العميل؛ لا يُستبدل مالك موجود بعميل مختلف.
  - صرف: `recipient_type` (`employee` | `customer`) مع `employee_id` (`"الموظف مطلوب عند الصرف لموظف."`) أو `customer_id` (`"العميل مطلوب عند الصرف لعميل."`). يتحقق النظام من فرع الجهاز ومن العهدة المفتوحة، ويغلق الإذن السابق ويربطه بالإذن الجديد داخل المعاملة نفسها.
  - **خلص صيانة** (في `/inventory/branch` على تصنيف صيانة): لكل جهاز محدد يُدخل `مبلغ الصيانة` (≥ 0) و`ملاحظات على ما حصل في الصيانة` مع تاريخ الخروج. **راح الصيانة** يصفّر المبلغ والملاحظات ورابط فاتورة الصيانة إن وُجدت. في **سجل الجهاز** لأجهزة تصنيف صيانة تظهر أيضاً **رسوم الصيانة** و**ملاحظات الصيانة** مع حالة الزيارة وتواريخ الدخول/الخروج.
  - عند **إذن صرف لعميل** وجهاز خلص صيانة بمبلغ أكبر من صفر ولم يُحصَّل بعد: تظهر تكلفة الصيانة (للقراءة)، سكشن **طريقة الدفع** (كاش أو تقسيط مثل باقي عقود الخدمات، مع مقدم/قيمة القسط عند التقسيط)، ثم **طريقة تحصيل المبلغ عند التعاقد** (نقدي / محفظة / انستا / تحويل بنكي) للمبلغ المحصّل الآن (كامل الكاش أو المقدم). الحفظ ينشئ إذن الصرف + تعاقد خدمات مجمّعة (`contract_kind = mixed`) بمبلغ الصيانة، ينسخ اسم المستخدم والسريال ورقم الشريحة من الجهاز إلى بند العقد، يسجّل الدفعة في سجل المدفوعات، ويرسل التعاقد للمراجعة. في تفاصيل الإذن يظهر **رقم العقد** كرابط يفتح صفحة العقد؛ عقد الخدمة يعرض رقم العقد وبيانات الجهاز. مبلغ صفر أو الصرف لموظف = إذن صرف عادي بلا عقد.
- **الإكسسوارات والباكدجات ومخزونها:**
  - الإكسسوار: إلزامي `name_ar`, `sell_price` (>=0.01). منع الحذف إن استُخدم في فاتورة (`"لا يمكن حذف الإكسسوار لأنه مستخدم في فواتير بيع."`) أو باكدج (`"لا يمكن حذف الإكسسوار لأنه مستخدم في باكدج."`).
  - الباكدج: إلزامي `name_ar`, `sell_price` (>=0.01), `items[]` (`kind = accessory` فقط: `"مكونات الباكدج يجب أن تكون إكسسوارات فقط."`).
  - مخزون الإكسسوار: `quantity` (1..10000)، وXOR بين `product_model_id` و `accessory_package_id` (`"اختر إكسسوار أو باكدج، وليس الاثنين معاً."`). نقص الرصيد: `"رصيد الإكسسوار «:name» غير كافٍ (متاح: :available، مطلوب: :required)."`.

### 4.4 التسعير والعروض والخدمات والتعاقدات ومشاكل العقود (`Pricing, Sales, Contracts & Cases`)
- **دليل الأسعار (`PriceCatalogItem`):** `item_type` (`product|service|accessory`), `reference_id`, `name_ar`, `base_price` (>=0.01), `cost_price` (>=0), `is_active`.
- **العرض الترويجي (`Promotion`):** مكافأة للعميل المُرشِّح. إلزامي `name_ar`, `promotion_type` (`cash_or_installment|free_service|gift`), `start_date`, `end_date` (`>= start_date`). عرض الفلوس يلزم `discount_value` (>0). عرض الخدمة أو الهدية يلزم `required_installations` (>=1). عرض الخدمة يلزم خدمة واحدة على الأقل في `reward_service_ids` أو `includes_subscription_renewal`. عرض الهدية يلزم `gift_name`. العروض القديمة `percent|fixed|bundle` تبقى متوقفة ولا تُخصم من فاتورة التعاقد.
- **الخدمة (`Service`):** إلزامي `name`. اختياري: `code` (فريد بالمنظمة), `name_ar`, `category` (13 فئة منها `maintenance, software, subscription, installation, uninstall, user_transfer, ownership_transfer...`), `default_price`, `cash_price`, `installment_price`, `contract_template_key`.
- **التعاقد / الفاتورة (`SalesInvoice`):**
  - إلزامي `customer_id` و`lines[]` (`min:1`). لبيع مخزون، يلزم `warehouse_id` لمخزن فرع نشط ويُشتق `branch_id` منه. يجب أن يوافقه الفرع المرسل والموزع والمندوب. في العقود بلا مخزون يلزم أحد `branch_id` أو `distributor_id` أو `sales_user_id`.
  - شرط التحويلات (`wallet|instapay|bank_transfer`): `collection_payment_account_id` و `sender_transfer_number` (max:50) إلزاميان (`"اختر حساب التحصيل وأدخل رقم التحويل من العميل."`).
  - **كارت الضمان:** تبويب **كارت الضمان** في `/contracts/:id` يظهر لتعاقد جديد فقط، لكل سطر جهاز. يفتح `/invoices/:id/warranty-card?line=` لطباعة الوش والضهر. التجديد والجهاز الخارجي ونقل الملكية والخدمات المجمّعة لا تطبع الكارت. الوش يطبع الاسم واسم المستخدم وكلمة المرور `#####` والشريحة ورقم العميل وتاريخ التركيب وتاريخ التجديد، وQR يفتح الملف العام `/c/{public_token}`. الضهر هو قالب الضمان كما هو.
  - رسائل المنع الحرجة: `"اختار الجهاز أو سجّله وربطه بالعميل"` (تجديد الاشتراك يتطلب جهازًا مختارًا أو مسجّلًا على العميل) | `"تجديد مدى الحياة لا يُضاف على عقد الخدمات المجمّع."` | `"يجب تحديد التعاقد الأصلي أو الجهاز لنقل الملكية."` | `"فرع الموزع يجب أن يطابق فرع التعاقد."` | `"يجب اختيار وحدات من المخزون أو تفعيل المخزون السالب من الإعدادات."` | `"اختر جهاز العميل وأدخل اسم المستخدم الجديد."` (لخدمة `user_transfer` مع منع `'Eleraqy'` أو التكرار) | `"اختر جهاز العميل وأدخل رقم شريحة جديدًا مختلفًا عن الحالي."` / `"رقم الشريحة الجديد يجب أن يختلف عن الحالي."` (لخدمة البرمجة `programming` / `SRV-SIM`).
- **مشكلة / حالة العقد (`ContractCase`):**
  - الأنواع: `support`, `return`, `exchange`, `cancel`.
  - شروط الفتح والمنع: `"لا يمكن فتح مشكلة إلا لعقد معتمد."` (عدا `exchange` يقبل `pending`) | `"حالة العقد لا تسمح بفتح مشكلة جديدة."` | `"لا يمكن إلغاء التعاقد بعد تنفيذ الفني — استخدم الاسترجاع."`.
  - **أزرار الشاشة:** على العقد الساري يظهر **تحويل للمشاكل** مع اختصاري **استبدال** و**استرجاع**. بعد ما الحالة تصبح `in_problem` يختفي **تحويل للمشاكل** وتظهر أزرار الحل: **دعم فني**، **استبدال**، **استرجاع**، و**إلغاء التعاقد** (الإلغاء يُمنع بعد تنفيذ التركيب). نفس الأزرار في تفاصيل العقد وقائمة التعاقدات وعقود العميل.
  - **الاستبدال من التفاصيل أو القائمة:** بعد كتابة السبب والضغط على **متابعة** تفتح الحالة وتظهر خطوة سيريال الجهاز الجديد. الحالة تفضل مفتوحة لحد **إكمال الاستبدال**. لو الاستبدال اتفتح قبل كده ولسه مفتوح، زر **استبدال** يرجّع لنفس خطوة السيريال ويكمل الحالة المفتوحة.

### 4.5 الأقساط والمدفوعات والتحصيل والمراجعة والمصروفات والبيان اليومي (`Financial Ops`)
- **تحصيل الأقساط (`/installments`):** مدير النظام ومدير الإدارة ومدير الفرع يختارون أكثر من محصل من فلتر «المحصل»، بما في ذلك «غير معيَّن»؛ وتركه فارغًا يعرض كل المحصلين. موظف التحصيل لا يرى هذا الفلتر، والقائمة وأرقام الفرع تقتصر على العقود المعيّنة له والعقود غير المعيّنة لأي محصل.
- **خطة وبنود الأقساط (`InstallmentPlan`, `InstallmentItem`, `InstallmentReconciliation`):**
  - التحصيل: إلزامي `installment_item_id`, `amount` (>=0.01). اختياري/شرطي: `payment_method` (`cash, bank_transfer, card, wallet, instapay, distributor_balance`), `distributor_balance_amount` (>=0), `collection_payment_account_id`, `sender_transfer_number` (max:50), `apply_excess_to_following`, `clear_collection_action`, `collection_reminder_at`, `collection_notes` (max:2000 مع التأجيل).
  - ميعاد تأجيل باقي الأقساط المتأخرة يُطلب أثناء التحصيل فقط إذا بقي بعد المبلغ قسط متأخر عليه رصيد. إذا غطى المبلغ كل الأقساط المتأخرة، بما فيها توزيع الزيادة على الأقساط التالية، لا تظهر الخانة ولا يُرسل تاريخ. عند ظهور التأجيل، تظهر خانة ملاحظات اختيارية. تُحفظ الملاحظة على العقد والأقساط غير المدفوعة وفي سجل المتابعة؛ وعند تركها فارغة يظهر النص الافتراضي في سجل المتابعة.
  - التعليق (`suspend`): إلزامي `branch_id`, `collection_reminder_at` (`after:now`)؛ وشرطي: `suspend_mode` (`not_installed|receive_device|vehicle_impounded`), `resume_from_date` (`>= today` مع `vehicle_impounded`), `serial_code` (مع `receive_device`).
  - الترحيل (`defer`): `new_first_due_date` (`>= today`) للعقود المتأخرة فقط (`"ترحيل الأقساط متاح للعقود المتأخرة فقط."`).
  - متابعة التحصيل: `new_payment_date` يجب أن يساوي **اليوم الحالي فقط** (`"ميعاد الدفع الجديد يجب أن يكون خلال اليوم الحالي فقط."`)؛ `postponed` يجب أن يكون **بعد اليوم** (`"ميعاد التأجيل يجب أن يكون بعد اليوم (غدًا أو لاحقًا)."`).
- **المدفوعات (`PaymentTransaction` — `PAY-000001`):**
  - الاسترداد: `amount` (>=0.01 و `<= amount - refunded_amount + 0.009`)، وإلا `"مبلغ الاسترداد غير صالح. الحد الأقصى: :max ج.م"` أو `"هذه العملية غير قابلة للاسترداد."`.
  - الإلغاء (`void`): متاح فقط في نفس يوم التحصيل (`"الإلغاء متاح في نفس يوم التحصيل فقط."`).
- **حساب التحصيل (`CollectionPaymentAccount`):**
  - إلزامي: `payment_method` (`wallet|instapay|bank_transfer`), `beneficiary_name` (max:150).
  - شرطي متعاكس (`prohibitedIf`): لـ `wallet`/`instapay` ← `phone` إجباري و `account_number`/`bank_name` ممنوعان؛ لـ `bank_transfer` ← `account_number`/`bank_name` إجباريان و `phone` ممنوع. اختياري: `amount_limit` (>=0.01).
- **المصروفات (`ExpenseRequest` — `EXP-000001`) ومديونيات الموظفين (`EmployeeDebt`):**
  - إلزامي: `branch_id`, `expense_type` (`operating|petty_cash|distributor_payout|employee_payout|employee_advance|customer_reward_payout`), `amount` (>=0.01).
  - شرطي: `petty_cash` يوجب `notes` (`"الملاحظة إلزامية للمصروف النثري."`)؛ `employee_payout` يوجب `employee_id` ولا ينشئ سلفة أو خصم راتب؛ `employee_advance` يوجب `employee_id` و `notes` (`"يجب ذكر سبب السلفة."`) وينشئ `EmployeeDebt` بخصم يساوي المبلغ كاملاً من راتب آخر الشهر؛ `customer_reward_payout` يوجب `customer_id` ويعرض الرصيد الصالح. خيار **السحب من رصيد العميل؟** يمنع مبلغاً أكبر من الرصيد، والخصم يتم عند اعتماد المصروف فقط.
  - **صرف عمولة الموزع** (`distributor_payout` / `operating`) لم يعد يُقبل في الطلبات الجديدة (`"صرف عمولة الموزع لم يعد متاحاً. استخدم صرف عمولة العميل."`). السجلات القديمة تبقى قابلة للعرض والمراجعة.
  - سلفة المصروف مبلغ يومي صغير (مثل الأكل) يُخصم بالكامل آخر الشهر، وتظهر في قائمة المصروفات وفي تبويب السلف. لا تُربط بعقود. سلفة الموارد البشرية عبر `POST /hrm/debts` تبقى بقسط شهري مستقل ولا تنشئ مصروفاً.
  - منع تكرار عمولة نفس العقد: `"تم تسجيل عمولة من نفس النوع على أحد العقود المختارة بالفعل. لا يمكن صرفها مرة أخرى."`.
- **تقييم العملاء (`ServiceEvaluationQuestion/Request`):** سؤال `question_ar` (max:500), `answer_type` (`text|rating|yes_no`)؛ تقييم `overall_rating` (1..5), `status` (`pending|completed|unreachable`).
- **البيان اليومي للفرع (`DailyBranchReport`):** فريد لكل `(organization_id, branch_id, report_date)` (يعمل بآلية Upsert).

### 4.6 المحاسبة والموارد البشرية و CRM والدعم والدردشة والرسائل (`ERP, CRM & Support`)
- **الحساب المحاسبي (`AccountingAccount`):** `name`, `gl_code`, `account_primary_type` (`asset|liability|equity|income|expense`), `account_sub_type_id` (11 نوعاً), `detail_type_id` (19 نوعاً), `parent_account_id`, `branch_id`, `collection_payment_account_id`, `status` (`active|inactive`).
- **قيد اليومية (`AccountingAccTransMapping` — `JE-0001`) والتحويل (`TR-0001`):**
  - القيد: سطران على الأقل (`min:2`)، كل مبلغ `>= 0.0001`، النوع `debit|credit`، توازن `abs(debits - credits) <= 0.0001`، وكل الحسابات `active`.
  - التحويل: `amount >= 0.01`، `to_account_id != from_account_id`، وكلا الحسابين `active`.
  - الميزانية (`AccountingBudget`): `accounting_account_id`, `financial_year` (`2000..2100`), الأشهر الـ 12 (`>= 0`).
- **الموظف والوردية والإجازة والراتب (`HRM`):**
  - الموظف: `branch_id`, `section_id`, `hrm_job_id`, `user_id` (فريد), `user_account_mode` (`none|auto|link`), `employee_code`, `zk_pin`, `name`, `phone`, `national_id`, `salary`, `hire_date`, `status` (`active|inactive`), `payout_method`, `payout_detail`.
  - الوردية: `name`, `type` (`fixed_shift|flexible_shift`), `start_time`, `end_time`, `holidays[]`, `is_allowed_auto_clockout`, `auto_clockout_time`.
  - نوع الإجازة: `leave_type`, `max_leave_count`, `leave_count_interval` (`year|month`).
  - البدل/الخصم: `description`, `type` (`allowance|deduction|bonus`), `amount`, `amount_type` (`fixed|percent`), `applicable_date`.
  - هدف المبيعات: `employee_id`, `target_start`, `target_end`, `target_count`, `achieved_count`, `commission_type` (`percent|fixed`). مع `percent`: `commission_percent` (0..100) والمستحق = النسبة × مجموع صافي بنود الأجهزة بعد الخصومات وقبل المدفوعات. يُحفظ أساس العمولة وقت تخصيص كل عقد، وتحتفظ التخصيصات السابقة بأساس الكتالوج المحسوب وقت الترقية. مع `fixed`: `commission_amount` (>=0) وهو المستحق على إجمالي الهدف. الحقل غير المستخدم يُمنع.
- **الترشيح ومهام ومكالمات CRM (`ReferralLead`, `CrmTask`, `CrmCallLog`):**
  - الترشيح: مصدر إحالة واحد فقط (عميل أو ترشيح سابق بحالة `not_interested` فقط). يمكن اختيار عرض ترويجي نشط، ويُرفض إن لم يُحسم المصدر إلى عميل. — رسائل المنع: `"يجب تحديد مصدر ترشيح واحد فقط (عميل أو ترشيح سابق)"` | `"يمكن الإحالة فقط من ترشيح بحالة غير مهتم"` | `"يجب تحديد موعد إعادة الاتصال"` (لـ `no_answer`) | `"يجب تحديد تاريخ ووقت موعد التركيب"` (لـ `installation_scheduled`). يُمنع تكرار رقم ترشيح نشط (`no_answer` أو `installation_scheduled`) داخل المنظمة بعد توحيد صيغة الهاتف. تظهر إشارة إلى الترشيح القائم لمن يملك صلاحية رؤيته. مدة المكالمة بالثواني وتسجيلها اختياريان في نموذج الإضافة؛ وجود أحدهما ينشئ مكالمة مربوطة بالترشيح (الرقم والاسم والملاحظات والمدة والملف).
  - المكالمة: يجب ربط السجل بعميل أو ترشيح أو حالة عقد داخل المنظمة. التسجيل اختياري، ويقبل `mp3/wav/flac` حتى 10 MB. يُحفظ التسجيل في تخزين خاص ويُتاح للمخولين. `CallStatementForm` (`outcome`, `next_action`, `priority`, `follow_up_date`, `notes`) اختياري. إنشاء مهمة من الإفادة يطلب المطلوب التالي وموظفاً. نافذة التسجيل تتقيد بارتفاع الشاشة ويُمرَّر محتواها.
- **مهمة الدعم الفني (`SupportTask`):** `executed_at` إلزامي عند `completed` (`"تاريخ التنفيذ مطلوب عند إتمام المهمة."`).
- **الدردشة الداخلية (`Chat`):** `recipient_user_id` (`different:current_user_id`), `body` (`max:5000`).
- **الملاحظات (`Feedback`):** `message` (`required|max:2000`), `rating` (`1..5|nullable`), `page_context` (`max:255`).


---

## 5. دورات الحياة وحالات التحوّل (Lifecycles & State Transitions)

### 5.1 دورة حياة العقد والفاتورة والمراجعة (`SalesInvoice`, `ContractStatus`, `Review`)
- **حالة الفاتورة (`sales_invoices.status`):**
  - `pending_review` ← `confirmed` (تأكيد التعاقد) ← `cancelled` (عند الحذف الكامل `DeleteContractAction`).
  - لطلبات البوابة (`is_order_request = true`): تبدأ بـ `draft` وبادئة `ORD-000001`.
- **حالة المراجعة (`sales_invoices.review_status`):**
  - `pending` ← `approved` (اعتماد) أو `rejected` (رفض مع `rejection_reason`).
  - **انتقال عكسي:** تعديل عقد بحالة `rejected` عبر `UpdateGpsContractAction` يعيده تلقائياً إلى `pending` ويصفّر `rejection_reason`, `reviewed_by`, `reviewed_at`.
  - **سجل التدقيق:** عند إعادة العقد المرفوض للمراجعة، يُحفظ سبب الرفض السابق وهوية المراجع وتاريخ المراجعة وهوية مُعدّل العقد.
  - **شرط الحارس (Guard):** يجب `status === 'confirmed'` و `isReadyForReview() === true` (إتمام الفني لجميع مهام التعاقد)، وإلا يُمنع الاعتماد والرفض.
- **حالة العقد التشغيلية (`ContractStatus`):**
  - `active` (ساري) ← `in_problem` (في مشكلة عند فتح `ContractCase`) ← `returned` (مسترجع) | `exchanged` (مستبدل) | `cancelled` (ملغى).
  - عند التراجع عن كل حالات المشاكل المفتوحة (`RevertContractCaseAction`) يعود العقد إلى `active`.
  - **الإجراءات المسموحة والممنوعة:**
    - `active` / `in_problem` / `exchanged`: مسموح التعديل الكامل (`UpdateGpsContractAction`) حسب صلاحية قبل/بعد المراجعة.
    - `returned` / `cancelled`: ممنوع التعديل الكامل؛ مسموح فقط بتصحيح البيانات التاريخية (`correctClosedContract`).
    - بعد نقل الملكية (`ownership_transferred_at != null`): ممنوع تغيير `customer_id` أو `contract_kind` أو `source_sales_invoice_id` أو التحويل من كاش لتقسيط.

### 5.2 دورة حياة مشاكل العقود ونقل الملكية (`ContractCase`, `OwnershipTransfer`)
- **`ContractCaseStatus`:** `open` ← `in_progress` ← `completed` | `cancelled` (عند الإرجاع `RevertContractCaseAction`).
  - **ممنوع الإرجاع:** إذا كانت `cancelled` بالفعل أو صدر أمر دفع/استرداد (`disbursement_amount > 0` أو وجود `PaymentTransaction`).
- **`OwnershipTransferStatus`:** `pending_installation`, `completed` (التنفيذ الحالي يُكمل النقل فورياً بحالة `completed` عند `completeImmediately`).
  - **توقيت النقل:** عند **تأكيد** عقد نقل الملكية (الـ checkout / `ConfirmContractAction`) يُنفَّذ فوراً: تجميد الأقساط غير المسددة على المصدر، نسخ المتبقي مع الرسوم على عقد النقل، ونقل ملكية الجهاز للمالك الجديد — حتى إن كانت مراجعة الفواتير مفعّلة؛ الاعتماد للمراجعة التشغيلية فقط ولا يؤخر النسخ أو نقل الجهاز. إعادة استدعاء الاعتماد لعقد نقل ملكية معتمد بلا سجل `OwnershipTransfer` مكتمل تُكمل النقل إن لزم (إصلاح الحالات العالقة)، وأمر الصيانة `sales:repair-stuck-ownership-transfers`.
  - **الأقساط:** عند التأكيد تُجمَّد الأقساط غير المسددة على التعاقد الأصلي بوسم **تم نقل ملكية** (المسددة تبقى تاريخياً للعرض فقط ولا تُحصَّل)، ويُنسخ المتبقي بجدول جديد يبدأ من **تاريخ أول قسط للمتبقي القديم** (نفس دورية العقد السابق)، ثم تبدأ أقساط رسوم نقل الملكية في الفترة التالية لآخر قسط منقول وبدورية الرسوم، حتى يسدد العميل القديم أولاً. إن كانت الرسوم كاش بلا تاريخ مختار، يبقى أول قسط منقول بعد تاريخ النقل بفترة العقد السابق. الجدولان يظهران على **عقد نقل الملكية**. بنود رسوم النقل تبقى أسطرًا منفصلة في الفاتورة (نقل / اشتراك / فك / تركيب)، بينما جدول أقساط الرسوم واحد على **إجمالي الرسوم** وليس خطة لكل خدمة. التحصيل تحت المالك الجديد عبر عقد النقل فقط. في `/installments` يظهر عقد النقل بأقساطه القابلة للتحصيل، وتُستبعد أقساط المصدر المجمَّدة من قائمة التحصيل العادية. تبويب الأقساط في `/contracts/:id` لعقد النقل يعرض أقساط الجهاز المنقولة ثم أقساط الرسوم (مع رابط اختياري للتعاقد الأصلي للعرض التاريخي).

### 5.3 دورة حياة وحدات المخزون وحركات الأجهزة (`ProductUnit`, `DeviceMovement`, `StockTransfer`)
- **`ProductUnitState`:** `available`, `sold`, `maintenance`, `in_transfer`, `pending`, `returned`, `exchanged`.
  - **شرط قابلية البيع (`scopeSellableForSale`):** `state = available` + `origin in (null, company_stock)` + `warehouse_id != null` + `owner_customer_id = null` + `inventory_bucket in (null, new)` + `custody_employee_id = null`.
  - **الوحدات المرتبطة بعقد:** تُرفض محاولة تغيير حالتها من شاشة المخزون. استخدم إجراءات العقد لإدارة الحالة وتعليق الأقساط أو استئنافها عند الحاجة.
- **`InventoryBucket`:** `new` (جديد قابل للبيع)، `custody_customer` (عهدة عميل)، `custody_software` (عهدة سوفت)، `custody_maintenance` (عهدة صيانة).
- **`ProductUnitOrigin`:** `company_stock` (مخزن الشركة)، `legacy` (قديم من الشركة)، `external` (خارج الشركة).
- **`DeviceMovementStatus`:** `pending` ← `confirmed` (بواسطة المستلم فقط) | `rejected` (بواسطة المستلم فقط مع `rejection_reason`) | `cancelled` (بواسطة المرسل فقط).
  - أثناء `pending` تكون الوحدات في حالة `in_transfer`؛ عند `confirmed` تنتقل للمخزن الوجهة وتعود لـ `previous_state`؛ عند `rejected`/`cancelled` تبقى بمخزن المصدر وتعود لـ `previous_state`.
- **`StockTransferKind`:** `manual`, `distribution`, `return` (تتحول `in_transit` ← `completed` فورياً داخل معاملة DB).

### 5.4 دورة حياة الأقساط والتصالح والمدفوعات ومراجعة التحصيل (`Installments`, `Payments`, `Review`)
- **`InstallmentItem.status`:**
  - `pending` / `overdue` ← `partial` (عند سداد جزئي) ← `paid` (عند `remaining <= 0`).
  - في الواجهة: `pending` تُعرض **قادم** (موحّدة مع قسم الأقساط)، و`overdue` **متأخر**، و`partial` **جزئي**، و`paid` **مدفوع**.
  - التعليق (`suspended_at !== null`): يجمّد تحديث الحالة ويمنع التحصيل حتى الاستئناف (`Resume`).
  - **شرائح العرض (`displayTier`) مرتبة بالأولوية:** `overdue` (0) → `grace` (1) → `upcoming` (2) → `paid` (3) → `suspended` (4).
- **`CollectionStatus` (متابعة التحصيل):** `responded` (تم الرد)، `postponed` (تأجيلات)، `new_payment_date` (مواعيد جديدة للدفع)، `no_answer` (لم يتم الرد). تنتهي صلاحية التذكيرات و `no_answer` تلقائياً بانتهاء اليوم عبر `ExpireCollectionRemindersService`.
- **`InstallmentReconciliation.status`:** `open` ← `closed`. أثناء `open` يُمنع التحصيل والاسترداد على القسط.
- **`CollectionReviewStatus` (`sales_invoices.collection_review_status`):** أي تحصيل أو تسجيل دفعة يعيدها إلى `pending` ← تأكيد المراجع ينقلها إلى `reviewed`. متابعة **لم يتم الرد** (`no_answer`) و**مواعيد لم يتم الرد** لا تدخل طابور مراجعة التحصيلات (`/review/collections`) ولا تحتاج تأكيد مراجعة، حتى لو كان للعقد موعد في نفس اليوم. التحصيل وباقي المتابعات وإجراءات التحصيل تبقى في الطابور.
- **`PaymentTransactionStatus`:** `active` ← `refunded` (عند استرداد كامل المبلغ) أو `voided` (عند حذف العقد الكامل). الاسترداد الجزئي يبقي الحالة `active` مع زيادة `refunded_amount`.
- **`PaymentSource`:** `installment`, `external`, `down_payment`, `pos_cash`, `transportation_fee`, `distributor_balance`, `contract_disbursement`, `verification`.
- **`CustomerCollectionActionType`:** `device_disable_note`, `whatsapp_warning`, `portal_login_disabled` وإلغاؤها: `device_disable_note_cancelled`, `whatsapp_warning_cancelled`, `portal_login_enabled`.

### 5.5 دورة حياة المصروفات ومديونيات الموظفين والتقييمات (`Expenses`, `EmployeeDebt`, `Evaluations`)
- **`ExpenseRequestStatus`:** `draft` / `pending` ← `paid` (عند الاعتماد عبر `ApproveExpenseRequestAction`) أو `rejected` (عند الرفض).
  - *حالة خاصة فعلية:* عند التقديم (`Submit`) يُعيّن `paid_at = now()` ويُنفذ الأثر المالي فوراً مع بقاء `status = pending`؛ سلفة الموظف (`employee_advance`) تنشئ `EmployeeDebt` عند التقديم. وعند التعديل (`Update`) تعود الحالة إلى `pending`.
  - **تسوية الأثر:** يُمنع تعديل المصروف بعد اعتماده. عند تعديل إسناد عمولة معلّقة، يستعيد النظام الإسناد والعدّادات السابقة قبل تطبيق التغيير. وعند الرفض، يُلغى تسجيل الصرف ويُعكس إسناد العقود أو تُزال سلفة الموظف غير المستخدمة، بحسب نوع المصروف.
  - **حالات تتطلب تسوية مسبقة:** يُرفض عكس عمولة قديمة تفتقر إلى بيانات الإسناد الأصلي، أو إلغاء مديونية مرتبطة بخصم راتب، إلى حين مراجعة البيانات المرتبطة.
- **`EmployeeDebtStatus`:** `active` ← `settled` (عند وصول `remaining_balance <= 0.009` بعد صرف الراتب).
- **`ServiceEvaluationRequest.status`:** `pending` ← `completed` | `unreachable` (نهائية — يُمنع إعادة التسجيل بعد الخروج من `pending`).

### 5.6 دورة حياة CRM و HRM والمحاسبة والدعم والرسائل والمزامنة
- **`ReferralLeadStatus`:** `no_answer` (افتراضي) ↔ `not_interested` ↔ `installation_scheduled` ↔ `installed`.
  - الإحالة الفرعية مسموحة **فقط** من ترشيح حالته `not_interested`.
- **`CrmTask.status`:** `todo` ← `in_progress` (يسجّل `started_at`) ← `done` (يسجّل `finished_at` و `total_time_minutes`؛ وإعادة الفتح تصفّرهما).
- **طلبات الإجازة (`HRM Leaves`):** `pending` ← `approved` (مع فحص الرصيد) | `rejected`.
- **مسيرات الرواتب (`HrmPayrollGroup`):** `status`: `draft` ← `finalized`؛ `payment_status`: `due` ← `paid`.
- **قيود اليومية (`Accounting`):** لا توجد حالات `draft`/`posted`/`reversed`؛ أي قيد يُحفظ يُرحّل ويؤثر على الأرصدة فوراً.
  - **قيد عكسي:** تُنشئ واجهة `POST /api/v1/accounting/journal-entries/{id}/reverse` قيداً مرتبطاً بالأصل يعكس المدين والدائن بالمبالغ نفسها. يلزم إدخال سبب التصحيح `reason` وصلاحية إضافة قيد. بعد العكس يُمنع تعديل القيدين أو حذفهما أو عكسهما مرة أخرى.
- **`SupportTask.status`:**
  - `pending` → `[assigned, cancelled]`
  - `assigned` → `[in_progress, cancelled]`
  - `in_progress` → `[completed, cancelled]`
  - `completed` → `[]` (نهائية؛ وأي انتقال خارج `completed` يصفّر `completed_at` و `executed_at`)
  - `cancelled` → `[pending]` (إعادة فتح)
- **`CustomerMessageStatus`:** `queued`, `sent`, `failed`, `skipped`.
- **`sync_outbox.status` (الأوفلاين):** `pending` ← `synced` (عند `acked`) | `conflict` (مع فتح `sync_failures.status = 'open'`).

---

## 6. العمليات والـ Workflows التفصيلية خطوة بخطوة

### 6.1 إنشاء وتأكيد وتعديل وحذف التعاقدات (`POS & Contracts`)
1. **إنشاء عقد GPS (`PosCheckoutAction` + `ConfirmContractAction`):**
   - **الخطوات:** اختيار العميل وفرع/موزع/مندوب ← إضافة البنود (أجهزة من المخزن أو تجديد أو خارجي أو خدمة أو نقل ملكية) ← إن كان العميل قادماً من ترشيح مرتبط بعرض يظهر تنبيه للقراءة فقط ولا يغيّر السعر ← عند تجديد الاشتراك أو خدمة مطابقة يمكن اختيار كوبون صالح لتصفير البند ← تحديد طريقة الدفع (كاش/تقسيط، مقدم، رصيد موزع، حساب تحويل ورقم محوّل) ← التأكيد.
   - **تجديد الاشتراك لجهاز غير موجود في السيستم:** اختيار العميل ← **تسجيل جهاز غير موجود في السيستم** ← إدخال **السريال** و**السريال الفعلي** ورقم الشريحة واسم المستخدم ← **تسجيل الجهاز وربطه بالعميل** ← ثم تحديد نوع الاشتراك والدفع وإكمال التجديد (لا تُدخل بيانات السيريال مرتين في بطاقة الجهاز).
   - **التأثيرات الجانبية:** تحويل الوحدات إلى `sold` وتعيين `owner_customer_id` و `sales_invoice_id` ← لتعاقد جديد يُنشأ إذن صرف للعميل حتى لو آخر إذن عهدة كان صرفاً مغلقاً بلا استلام؛ الصرف اليدوي من شاشة العهدة يظل يطلب إذن استلام أولاً ← خصم مخزون الإكسسوارات ← ضبط `status = confirmed` و `review_status = pending` (إن كان `require_invoice_review = true`) ← إنشاء `InstallmentPlan` (ملاحظة: لبنود الأجهزة بدون `custom_schedule` لا تُولّد `InstallmentItem` إلا عند تنفيذ مهمة التركيب) ← تسجيل عمولة الموزع وإشعار الترقية إن وصل للعتبة ← تخصيص هدف المبيعات (`achieved_count + 1`) ← تسجيل `PaymentTransaction` ← إطلاق `SalesInvoiceCreated` (ينشئ `SupportTask` للتركيب/الفك ويرحّل قيد المبيعات محاسبياً في السحابة) ← إطلاق `PaymentStatusUpdated` (يرحّل قيد الدفع) ← إرسال واتساب الترحيب (`contract_welcome`) ← إن كان العقد نقل ملكية: تنفيذ التجميد والنسخ ونقل الجهاز فوراً عند التأكيد حتى مع تفعيل مراجعة الفواتير.
2. **بيع الخدمات (`ServiceSaleCheckoutAction`) وبيع الإكسسوارات (`AccessorySaleCheckoutAction`):**
   - تؤكد الفاتورة فوراً دون انتظار مراجعة، وتولّد الأقساط وتخصم الإكسسوارات وتسجل الدفعات وعمولة الموزع مباشرة.
   - **تعاقد خدمات `/pos/services` — خدمة البرمجة (`programming` / `SRV-SIM` عبر `PosCheckoutAction`):** اختيار جهاز العميل من القائمة ← اختيار **برمجة** ← تظهر **الشريحة الحالية** وحقل إلزامي **الشريحة الجديدة** (يجب أن تختلف عن الحالية) ← عند التسجيل يُحدَّث `ProductUnit.sim_number` ويُحفظ على سطر الفاتورة `sim_number` (بعد) و`previous_sim_number` (قبل) ← إيصال الخدمة يعرض **الشريحة قبل** و**الشريحة بعد**.
   - **بيان فك وتركيب (`/invoices/:id/service-contract`):** عند وجود أقساط، جدول الأقساط يعرض **#** و**الاستحقاق** و**المبلغ** و**سداد**؛ عمود **سداد** يظهر تاريخ الدفع فقط عند اكتمال دفع القسط.
3. **تعديل العقد (`UpdateGpsContractAction`):**
   - ينطبق على تعاقد جديد وتجديد الاشتراك ونقل الملكية والخدمات المجمّعة عبر `PUT /sales-invoices/{id}` (إعادة بناء كاملة). تغيير فرع التنفيذ فقط يبقى على `PATCH .../execution-branch`.
   - حفظ لقطة الأقساط المحصّلة ومهام الدعم وحالات المشاكل وحالة التعليق ← هدم (`teardown`: إرجاع الإكسسوارات والوحدات، عكس دفعات الـ checkout، حذف المهام غير المنفذة والأقساط) ← إعادة البناء (`runRebuild`) ← إعادة ربط المهام والمشاكل وإضافة المحصّل السابق كـ `down_payment` وإعادة التعليق إن وُجد.
4. **تحويل الكاش إلى تقسيط (`ConvertCashToInstallmentAction`):**
   - فحص الأهلية (`confirmed`, `cash`, غير منقول الملكية, `financed_amount > 0`) ← إعادة تسعير البنود بسعر التقسيط ← حذف الخطط القديمة وتحديث الفاتورة والبنود إلى `installment` ← توليد جدول أقساط جديد (`monthly` أو `weekly`).
5. **نقل الملكية (`OwnershipTransferService`):**
   - البحث عن العقد المصدر (`serial_number`/`customer_id`/`invoice_number`) ← إن لم يوجد للمالك السابق تعاقد أو جهاز، تُستكمل بيانات الجهاز من نفس الشاشة (**السريال السوفت**، **السريال الفعلي**، الشريحة، اسم المستخدم، نوع الاشتراك، والأقساط المتبقية) فيُنشأ جهاز وتعاقد قديم ويُختار مصدرًا للنقل. إضافة عميل من نفس الشاشة مع بيانات جهاز قديم تسجّل الجهاز على العميل ثم تختاره مصدرًا؛ إن مُنع التسجيل يظهر السبب ويبقى العميل محفوظًا لإعادة المحاولة دون إنشاء عميل آخر ← التحقق من عدم النقل سابقاً وتطابق السيريال واختلاف المالك ← حفظ `rollback_snapshot` و `paid_installments_snapshot` ← عند التأكيد: تجميد الأقساط غير المسددة على المصدر بوسم **تم نقل ملكية** ← نسخ المتبقي ليبدأ من تاريخ أول قسط المختار، ثم جدولة رسوم النقل بعد آخر قسط منقول على عقد نقل الملكية ← نقل `ProductUnit.owner_customer_id` وبيانات الجهاز للعميل الجديد (دون إعادة تعيين `sourceInvoice.customer_id` لنقل الدين القابل للتحصيل) ← ترقية الاشتراك لـ `permanent` إن تضمنها عقد النقل.
   - **أين تظهر الأقساط بعد التأكيد؟** على **عقد نقل الملكية** تحت المالك الجديد (المتبقي المنسوخ + رسوم النقل). التعاقد الأصلي يحتفظ بالمسدد تاريخياً والمتبقي مجمّداً بوسم **تم نقل ملكية**. المراجعة لا تؤخر النسخ. إن لزم التراجع استخدم حذف عقد النقل أو تعديل المصدر، مع قيد عدم وجود تحصيل على أقساط عقد النقل.
6. **حذف العقد الكامل (`DeleteContractAction` — صلاحية `sales.invoices.delete`):**
   - فحص الموانع (عدم وجود مصروف عمولة نشط، أو عقود مرتبطة، أو `ContractCase` مكتمل) ← التراجع عن نقل الملكية ← عكس حسابات التحصيل والقيود المحاسبية ووسم المدفوعات `voided` ← عكس عمولة الموزع وأهداف المبيعات وعمولات CRM ← استعادة الإكسسوارات وإرجاع أجهزة `new_contract` إلى `available` + `bucket = new` ← إغلاق التصالحات وحذف الأقساط والمهام والتقييمات ← تحويل الفاتورة إلى `cancelled` وحذفها ناعماً.

### 6.2 مسار مشاكل العقود (`ContractCases`)
1. **الفتح (`OpenContractCaseAction`):** تحويل العقد إلى `in_problem` ← تحويل الوحدة `sold` إلى `pending` ← تعليق الأقساط ← إنشاء `ContractCase` بحالة `open`.
2. **إكمال الدعم (`CompleteSupportCaseAction`):** إنشاء `SupportTask` نوع `support` وإغلاق الحالة `completed`.
3. **إكمال الإلغاء (`ProcessCancelCaseAction`):** حساب المقدمات القابلة للرد ← التحقق من `customer_received_refund = true` وطريقة الرد ← استرداد كل دفعة عبر `RefundPaymentAction` ← إرجاع الجهاز للمخزن `available` + `new` ← إلغاء مهام الدعم المفتوحة ← تحويل العقد إلى `cancelled`.
4. **إكمال الاسترجاع (`ProcessReturnCaseAction`):** حساب مديونية الجهاز والمدفوع ← لو المدفوع أكبر من المديونية يُنشأ أمر دفع للعميل `disbursement_amount = max(0, totalPaid - deviceDebt)` ← لو المديونية أكبر يُحصَّل الفرق من العميل: **فوري** يسجّل سند `contract_return_debt` بطريقة الدفع (نقدي أو محفظة/انستا/تحويل مع حساب التحصيل ورقم التحويل)، أو **قسط** ينشئ جدول أقساط شهري للمبلغ مع تسجيل طريقة الدفع المتوقعة ← تُغلق أقساط العقد الأصلية غير المسددة ← إرجاع الجهاز بحالة `returned` ← تحويل العقد إلى `returned`. التراجع عن استرجاع قسط لم يُحصَّل بعد يعيد جدول الأقساط الأصلي ويحذف أقساط المديونية.
5. **إكمال الاستبدال (`ProcessExchangeCaseAction`):** من تفاصيل العقد أو قائمة التعاقدات، بعد فتح الحالة تظهر خطوة السيريال. إدخال السيريال الحقيقي (والسيريال الفعلي اختيارياً) ← خصم وحدة متاحة من مخزن الفرع (وحدات المخزون بلا سيريال حقيقي) ← كتابة السيريال عليها ونقل اليوزر ورقم الشريحة وملكية العميل من الجهاز الحالي بعد مسحهم منه ← إرجاع القديم إلى `available`/`new` (`good`) أو `maintenance`/`custody_maintenance` (`faulty`) ← الوحدة المخصومة تصبح `sold` على سطر الفاتورة ← إنشاء `ContractDeviceExchange` ← تحويل العقد إلى `exchanged`. لو المخزون فاضي يُرفض الاستبدال. التراجع يعيد الهوية للجهاز القديم ويرجع الوحدة المخصومة للمخزون برقم `356…` جديد ومن غير السيريال الحقيقي.
6. **الإرجاع (`RevertContractCaseAction`):** التحقق من عدم وجود أمر دفع/استرداد ← عكس حركة الأجهزة أو إلغاء مهام الدعم ← إعادة الوحدة إلى `sold` والعقد إلى `active` واستئناف الأقساط إن لم توجد حالات مفتوحة أخرى.

### 6.3 مسار المخزون وحركات الأجهزة والعهد والصيانة
1. **إضافة وتوزيع وإرجاع المخزون المركزي:** `add` ينشئ `StockReceipt` ويولّد وحدات بـ IMEI يبدأ بـ `356` (17 رقماً) ← `distribute`/`returnStock` ينشئ `TRF-000001` وينقل الوحدات بين المركزي ومخزن الفرع.
2. **حركة الأجهزة (`DeviceMovements`):** `Initiate` ينشئ `DM-000001` بحالة `pending` ويحوّل الوحدات إلى `in_transfer` ويرسل إشعاراً للمستلم ← `Confirm` (المستلم) ينقلها للوجهة ويعيد حالتها الأصلية | `Reject`/`Cancel` يعيدها لحالتها الأصلية بمخزن المصدر.
3. **العهدة والصيانة:** `ReceiveCustomerDevice` ينشئ إذن استلام `CV-XXXXXX` ويضبط الـ bucket والموظف، ومع `customer_id` يربط `owner_customer_id` للجهاز غير المملوك سابقاً (فيظهر في أجهزة العميل) دون سرقة ملكية عميل آخر ← `RecordMaintenanceVisit` يسجّل دخول/خروج الصيانة على وحدات `custody_maintenance` (عند الخروج يُحفظ `maintenance_amount` و`maintenance_notes` لكل جهاز؛ الدخول يصفّرهما و`maintenance_invoice_id`) ← `IssueCustodyWithMaintenanceBilling` يصرف لموظف أو يعيد للعميل؛ وإن كان الصرف لعميل والمبلغ > 0 يُنشأ تعاقد خدمات مجمّعة عبر `PosCheckout` مع تسجيل الدفع وإرسال المراجعة ثم يُربط `maintenance_invoice_id` ← `ProcessUninstallCustody` يسجّل استلام الفك (وصرف فوري للعميل إن كان `customer_received = true`).

### 6.4 مسار التحصيل والأقساط والمدفوعات والمراجعة والمصروفات
1. **التحصيل (`CollectInstallmentAction` / `CollectExternalInstallmentAction`):**
   - قفل السجلات (`lockForUpdate`) ← فحص التعليق والتصالح وإجراءات التحصيل النشطة (إن وُجدت بلا `clear_collection_action = true` يُرفض بـ HTTP `409`؛ ومعه تُحذف الإجراءات وتُفعل البوابة) ← توزيع المبلغ على القسط المختار ثم الأقساط التالية (عند تفعيل `apply_excess_to_following`) ← اقتطاع رصيد الموزع أولاً ثم النقدي/التحويل ← تطبيق الأصل ثم غرامة التأخير ← تحديث حساب التحصيل والفاتورة ← إلزام `collection_reminder_at` (`> today`) إن بقيت أقساط متأخرة ← إطلاق `PaymentStatusUpdated` (ترحيل محاسبي) + سجل تدقيق + واتساب `installment_paid` + وضع `collection_review_status = pending`. في **مراجعة التحصيلات** لا تُعرض عقود يوم النشاط إذا كان نشاطها فقط **لم يتم الرد** أو **مواعيد لم يتم الرد**؛ هذان الإجراءان لا يحتاجان تأكيد مراجعة.
2. **الاسترداد (`RefundPaymentAction`) والإلغاء (`Void`):** إنشاء سند سالب (`refund_of_id`) ← تحديث `refunded_amount` وحالة السند ← عكس القسط وحساب التحصيل ورصيد الموزع والفاتورة ← ترحيل قيد محاسبي عكسي (`sell_payment_refund`) + سجل تدقيق.
3. **إتمام مهمة الدعم الفني (`SupportTaskService`):** إلزام `executed_at` ← تفعيل/إعادة جدولة أقساط العقد من `executed_at + interval` (يُمنع إذا كان أي قسط مدفوعاً) ← إنشاء طلب تقييم خدمة (`ServiceEvaluationRequest`) ← لمهام التركيب: صرف الأجهزة المعلّمة `customer_received` بـ `CustodyVoucher`، تطبيق عمولة التركيب للفني/الموزع (تُخصم أولاً من أقدم قسط غير مدفوع له والمتبقي لرصيد عمولته)، وتحويل `ReferralLead` من `installation_scheduled` إلى `installed`. عند هذا التحول تُحتسب مكافأة العرض المرتبط بالترشيح مرة واحدة للعميل المُرشِّح.
4. **المصروفات (`Expenses`):** عند التقديم (`Submit`) يُعيّن `paid_at` ويُنفّذ الأثر المالي فوراً مع بقاء `status = pending` ← الطلبات الجديدة لا تقبل `distributor_payout` ← سلفة الموظف (`employee_advance`) تنشئ `EmployeeDebt` ويُخصم مبلغها كاملاً من راتب آخر الشهر ← صرف عمولة الموظف لا ينشئ سلفة ← عند الاعتماد يتحول لـ `paid` ← صرف عمولة العميل مع خيار السحب من الرصيد يخصم الرصيد عند اعتماد المصروف فقط ← عند صرف راتب الموظف (`paid`) يُخصم القسط المحدد من `EmployeeDebt.remaining_balance` حتى يتحول إلى `settled`.

### 6.5 مسار المحاسبة و HRM و CRM والبوابة
- **المحاسبة:** تهيئة الـ 20 حساباً افتراضياً ← توليد 4 حسابات لكل فرع وضبط `accounting_default_map` ← الترحيل التلقائي عند إنشاء/تعديل فاتورة (`sell`)، الدفع (`sell_payment` مع توجيه ذكي لحساب التحصيل المربوط)، والاسترداد (`sell_payment_refund`).
- **HRM & ZKTeco:** سحب UDP كل 10 دقائق أو دفع فوري عبر ADMS (`/iclock/cdata`) ← منع التكرار بـ `crc32(pin|punchedAt)` ← دمج بصمات اليوم (أقدم = حضور، أحدث = انصراف) ← الانصراف التلقائي كل 30 دقيقة (`AutoClockOutJob`) ← توليد مسير الرواتب (`draft`/`due`) ← تعليم المسير كمدفوع (`finalized`/`paid`) وتسوية مديونيات الموظفين.
- **CRM & بوابة العميل:** إنشاء ترشيح (`no_answer`) ← عند التحويل لـ `installation_scheduled` أو `installed` يُنشأ/يُربط سجل `Customer` تلقائياً (فحص تكرار الهاتف في العملاء) ← زر **تعاقد جديد** على ملف الترشيح القادم من عميل (لمن يملك صلاحية التعاقد) ينشئ أو يربط سجل العميل دون تغيير حالة الترشيح، ويفتح `/pos` والعميل وموظف المبيعات محددان ← زر **تسجيل مكالمة** من ملف الترشيح أو درجه يفتح سجل المكالمات الخاص بهذا الترشيح دون فتح نموذج الإدخال ← ربط المكالمات بـ `CallStatementForm` وإمكانية تحويلها لمهمة `CrmTask` ← بوابة العميل (`/portal`) تعرض لوحة التحكم والفواتير وكشف الحساب وطلبات الشراء (`ORD-XXXXXX`) ← الملف العام (`/c/:token`) يعرض التقدم والأقساط والأجهزة وآخر 50 دفعة وبيانات الدفع مع إخفاء الرقم القومي عدا آخر 4 أرقام.

### 6.6 لوحة التحكم (Dashboard)

تمثّل لوحة التحكم (`/`) شاشة البداية اليومية للموظفين والمديرين لمراقبة المبيعات والمخزون والتعاقدات المتأخرة، وتُرتَّب عناصرها بحيث تظهر مؤشرات الأداء الأساسية فوراً أعلى الصفحة مع إبقاء التفاصيل التشغيلية في أقسام منظمة وقابلة للطي.

#### ترتيب الصفحة والتنبيهات الذكية
1. **الإجراءات السريعة:** اختصارات حسب دور المستخدم (بيع جديد، عميل جديد، مراجعة التعاقدات، تحصيل الأقساط، المخزون).
2. **شريط الفترة ونطاق العرض:** لاختيار الفترة الزمنية وفرع العرض.
3. **تنبيهات الأداء (Insights):** تعرض تنبيه انخفاض المخزون وتنبيه التعاقدات المنتظرة للمراجعة فقط دون تكرار تنبيه العقود المتأخرة؛ وتظهر رسالة «الأداء مستقر — لا توجد تنبيهات عاجلة» فقط عند غياب التنبيهات وعدم وجود أي عقود متأخرة.
4. **بطاقات المؤشرات (KPIs):** مجموعتا **المخزون والمبيعات** و**العقود والتحصيل** أعلى الصفحة.
5. **العقود المتأخرة في السداد** ← **جدول آخر 3 أشهر وتعاقدات المراجعة** ← **آخر عقود الفترة**.

#### الفترة الافتراضية وتأثيرها على «آخر عقود الفترة»
- **الفترة الافتراضية في الواجهة:** تفتح لوحة التحكم على فترة **شهر** (`month`)، ويمكن التبديل بين **يوم**، **أسبوع**، **شهر**، **سنة**، و**الكل**.
- **ما يتأثر بتغيير الفترة:**
  - بطاقات **مبيعات** و**عقود** الفترة مع نسبة التغيّر عن الفترة السابقة.
  - مؤشر وقائمة **تعاقدات بانتظار المراجعة** وتوزيع المبيعات حسب المصدر.
  - جدول **آخر عقود الفترة** أسفل الصفحة: يتغيّر عنوانه وبياناته تلقائياً ليطابق الفترة المختارة (**آخر عقود اليوم**، **آخر عقود الأسبوع**، **آخر عقود الشهر**، **آخر عقود السنة**، أو **آخر العقود** عند اختيار «الكل»)، وعند خلوّ الفترة يعرض رسالة «لا توجد عقود خلال هذه الفترة» (أو «لا توجد عقود» مع «الكل»).
- **المؤشرات الشاملة غير المقيدة بالفترة:** **مخزون GPS المتاح**، **إجمالي العملاء**، **عقود متأخرة** وقائمتها، **مستحقة هذا الأسبوع**، **رصيد مستحق**، وملخص **آخر 3 أشهر** (تتأثر فقط بـ **نطاق العرض** وصلاحيات المستخدم).

#### الفرق بين «فرع العمل» و«نطاق العرض»
- **الإدارة وفرع العمل (`BranchSwitcher` في الشريط العلوي):** يحدّد الفرع النشط الذي تنفّذ عليه عملياتك التشغيلية اليومية مثل إنشاء عقود البيع في POS وحركات المخزون. ولمدير النظام بنطاق كل الشركة (`super_admin`) تظهر قائمة **الإدارة** بجانب **فرع العمل**، وعند تغيير الإدارة تُصفَّى فروع العمل على فروعها ويُختار أول فرع فيها تلقائياً. تغيير الإدارة أو فرع العمل في الشريط العلوي لا يغيّر فلاتر لوحة التحكم.
- **نطاق العرض (في شريط فلاتر لوحة التحكم):** يصفّي أرقام ومؤشرات لوحة التحكم فقط دون المساس بفرع العمل النشط. لمستخدمي نطاق كل الشركة (`super_admin`) يضم نطاق العرض قائمتين مترابطتين: **الإدارة** (افتراضياً «كل الإدارات») و**الفرع** (افتراضياً «كل الفروع» أو «كل فروع الإدارة» عند اختيار إدارة محددة)، وتظهر شارة توضيحية تعكس الاختيار الفعلي (`عرض: كل الشركة`، أو `عرض: اسم الإدارة — كل الفروع`، أو `عرض: اسم الإدارة — اسم الفرع`). أما باقي المستخدمين متعددي الفروع فيظهر لهم اختيار **الفرع** فقط (`عرض: كل الفروع` أو `عرض: اسم الفرع`).

#### العقود المتأخرة: الفتح والتصفح والتحصيل السريع
- **مطوية افتراضياً:** تظهر بطاقة **العقود المتأخرة في السداد** مطوية عند فتح الصفحة مع عدد العقود المتأخرة إجمالاً؛ اضغط **عرض القائمة** لفتح الجدول أو **إخفاء القائمة** لطيّه.
- **الترتيب والتصفح من الخادم:** تُرتَّب العقود من **الأقدم استحقاقاً** أولاً، وتُعرض بواقع **10 عقود في كل صفحة** مع أزرار تنقل بين الصفحات أسفل الجدول (`Pagination`). عند تغيير «نطاق العرض» يعود الترقيم تلقائياً إلى الصفحة الأولى.
- **زر «تحصيل» السريع لكل صف:** في نهاية كل صف يوجد زر **تحصيل**؛ عند الضغط عليه (لمن يملك صلاحية تحصيل الأقساط `/installments`) ينقلك مباشرة إلى شاشة **تحصيل الأقساط** مع تصفية تلقائية على هذا العميل وعقده المتأخر والفرع المناسب لبدء التحصيل فوراً. وإذا لم تكن لديك صلاحية شاشة التحصيل، ينقلك الزر إلى صفحة تفاصيل العقد.

#### قراءة عمود «نسبة التحصيل %» في جدول آخر 3 أشهر
- يعرض جدول **آخر 3 أشهر** إجمالي المبيعات، عدد التعاقدات، إجمالي التحصيلات، وعمود **نسبة التحصيل %** المحسوبة بقسمة التحصيلات على المبيعات:
  - **أخضر (`>= 80%`):** أداء تحصيل قوي.
  - **أصفر/كهرماني (`50% – 79.9%`):** تحصيل متوسط يحتاج متابعة.
  - **أحمر (`< 50%`):** نسبة تحصيل منخفضة تتطلب تدخلاً ومتابعة للمتأخرات.
  - **`—`:** عند عدم وجود مبيعات مسجلة في ذلك الشهر.

#### قائمة أدوات العرض وأيقونة المساعد في الشريط العلوي
- **أدوات العرض والإعدادات السريعة:** أيقونة الإعدادات السريعة في الشريط العلوي تفتح قائمة مدمجة للتحكم في **حجم الخط** (تكبير/تصغير أو استعادة الحجم العادي) وزر **تفعيل إشعارات المتصفح** عندما لا يكون الإذن مفعّلاً بعد.
- **المساعد الذكي (`ChatbotWidget`):** أصبحت أيقونة **المساعد** مدمجة داخل الشريط العلوي بدلاً من الزر العائم أسفل الشاشة حتى لا تغطي الجداول أو أزرار الإجراءات، وتُفتح كنافذة منبثقة أعلى اليسار يمكن إغلاقها بالنقر خارجها أو بالضغط على `Escape`.
- **عروض الترشيح النشطة:** يظهر تحت الشريط شريط مختصر بأسماء العروض السارية وملخصها لكل المستخدمين داخل النظام.

---

## 7. قواعد الحسابات والمنطق المالي والتجاري (Business & Calculation Rules)

### 7.1 التسعير والعروض الترويجية
- **العروض الترويجية (`/pricing/promotions`):** مكافأة للعميل الذي يقدّم الترشيح، وليست خصماً على فاتورة التعاقد. الأنواع: `cash_or_installment` (مبلغ عن كل تركيبة مكتملة)، `free_service` (خدمة أو تجديد اشتراك بعد عدد تركيبات)، `gift` (هدية بعد عدد تركيبات). العروض القديمة من نوع نسبة أو مبلغ ثابت أو باقة تبقى في السجل ومتوقفة، ولا تُخصم من التعاقدات الجديدة.
- **الشريط العلوي:** يعرض ملخص العروض النشطة لكل موظف داخل النظام.
- **إضافة الترشيح:** يمكن اختيار عرض نشط، بشرط أن يُحسم مصدر الترشيح إلى عميل.
- **إصدار المكافأة:** عند اكتمال التركيب وتحول الترشيح إلى `installed`. عرض الفلوس يسدّد أقدم قسط مؤهل للعميل المُرشِّح بملاحظة «سداد ناتج عن عمولة من عرض {الاسم}»، والمتبقي رصيد صالح 30 يوماً. عرض الخدمة والهدية يُجمعان خلال 30 يوماً من أول تركيبة في الدورة؛ اكتمال العدد يُصدر كوبوناً أو هدية صالحين 30 يوماً، وانتهاء المهلة يغلق الدورة بلا مكافأة وتبدأ الدورة التالية من التركيبة التالية.
- **التجديد والخدمات:** يظهر الكوبون الصالح للعميل ويمكن تطبيقه لتصفير البند المطابق. الكوبون أو الهدية المنتهية لا تُقبل.
- **صرف عمولة العميل:** نوع مصروف `customer_reward_payout` هو صرف العمولة المتاح للعميل (وهو نفسه الموزع). يعرض الرصيد الصالح. خيار «السحب من رصيد العميل» يخصم الرصيد عند اعتماد المصروف فقط، والأقدم صدورًا أولاً. بدون الخيار يُسجل المصروف ولا يتغير الرصيد.
- **ملف العميل:** يعرض الرصيد الصالح والكوبونات والهدايا، وزر «تم التسليم» لمن يعدل العميل بعد التحقق من الصلاحية.
- **تحويل الكاش لتقسيط:**
  - `price_diff = max(0, installmentPrice - cashPrice)` بعد حساب سعر كل سطر حسب كميته وخصمه. تبقى أسعار الأسطر الأصلية إذا كان الفرق صفراً.
  - `new_total = current_total + price_diff`
  - `financed_amount = max(0, new_total - paid_amount)`
  - `count = max(1, ceil((financed_amount - 0.001) / installment_amount))` (بشرط `count <= max_installment_months`)
  - فترة السماح للتحويل: `cash_to_installment_grace_days` (افتراضي 7 أيام).

### 7.2 الأقساط، الغرامات، أولويات التوزيع، والتسويات
- **توليد الأقساط (`InstallmentScheduleService`):**
  - `financed = max(0, round(total - down_payment, 2))`.
  - بدون مبلغ ثابت: `baseAmount = floor((financed / count) * 100) / 100`، ويُضاف باقي التقريب `remainder` لآخر قسط.
  - تواريخ الاستحقاق: `weekly` ← `firstDue + (max(1, interval_days) * index)`؛ `monthly` ← `firstDue.addMonthsNoOverflow(index)`.
- **أولوية توزيع التحصيل:**
  1. بين المصادر: **رصيد عمولة الموزع أولاً** (`distributor_balance`) ثم النقدي/التحويل.
  2. داخل القسط الواحد: **الأصل (`principal`) أولاً** حتى `amount - paid_amount`، ثم **غرامة التأخير (`late_fee_accrued`)**.
  3. عند زيادة المبلغ وتفعيل `apply_excess_to_following`: سداد القسط المختار كاملاً ثم الأقساط التالية غير المسددة بترتيب `sequence` التصاعدي.
- **غرامة التأخير اليومية (`AccrueInstallmentLateFeesJob` — الساعة `00:05` يومياً):**
  - الإعدادات الافتراضية للإدارة: `overdue_grace_days = 3`، `late_fee_mode = daily_fixed`، `late_fee_daily_amount = 10`، `late_fee_percent = 0`، `waive_late_fee_on_close = true`.
  - `percent`: `dailyFee = round(item.amount * (late_fee_percent / 100), 2)`.
  - `daily_fixed`: `dailyFee = round(late_fee_daily_amount, 2)`.
  - **أيام التأخير:** `cutoff = due_date + grace_days + 1 day`؛ إذا `today < cutoff` تكون `0` وإلا `diffInDays(cutoff, today) + 1`.
  - **حد التأخير في التقارير:** `overdueBefore = today - (max(1, overdue_grace_days) - 1) days` (`overdue` أصغر منه، `due_soon` بينه وبين `today`، `upcoming` أكبر من `today`).
- **الاسترجاع (`Return Case`):** `disbursement_amount = max(0, totalPaid - deviceDebt)` و`debt_collection_amount = max(0, deviceDebt - totalPaid)`. تحصيل المديونية إما فوري (`debt_settlement_term = cash`) أو أقساط (`installment`) مع `debt_payment_method`. دين الجهاز لا يتجاوز صافي سعر سطره. الفاتورة متعددة الأجهزة تتطلب تسوية يدوية.
- **حسابات التحصيل:** عند وصول `collected_amount >= amount_limit` يُعطّل الحساب تلقائياً (`is_active = false`)، وتعيد مهمة `ResetCollectionPaymentAccountsJob` (يوم 1 من كل شهر الساعة `00:10`) تفعيله وتصفير `collected_amount = 0`.
- **عمولات الموزعين:** تُضاف `agreed_amount` لكل جهاز في الفاتورة إلى `commission_balance` عند التأكيد (ما لم يُصرف لها مصروف عمولة مدفوع)، ويزداد `confirmed_transactions_count` بعدد الأجهزة. فواتير الخدمات فقط لا تضيف عمولة أو عدّادًا؛ وعند بلوغ مضاعفات `commission_tier_threshold` يُرسل إشعار ترقية.

### 7.3 البيان اليومي للفرع (`DailyBranchReportInferenceService`)
- **المدفوعات المشمولة:** `status = active`، `DATE(paid_at) = report_date`، للفرع المحدد، مع **استبعاد** `distributor_balance`.
- **الفصل:** `wallet` و `instapay` تذهب إلى `vodafone_transfers_count` و `vodafone_transfers_total`؛ باقي الطرق (بما فيها المرتجعات السالبة) تذهب إلى `transactions`.
- **المعادلات (الأولوية للاستنتاج التلقائي على الإدخال اليدوي عند الحفظ):**
  - `total_amount = round(sum(transactions.amount), 2)`
  - `expenses_total = round(sum(expense_lines.amount), 2)` (المصروفات ذات `paid_at != null` و `status != rejected` في نفس اليوم). يقفل الاعتماد البيان، ويظهر رد المصروف المرفوض يوم تأكيد استلام النقد.
  - `net_amount = round(total_amount - expenses_total, 2)`

### 7.4 المحاسبة (`Accounting`)
- **إشارة الرصيد:** `asset` و `expense` ← `debit (+)` / `credit (-)`؛ `liability`, `equity`, `income` ← `credit (+)` / `debit (-)`.
- **توازن القيد:** `abs(debits - credits) <= 0.0001`.
- **توازن الميزانية ومطابقة الذمم المدينة:** متطابقان عندما `abs(difference) < 0.01`.
- **فئات تقادم الذمم المدينة (`AR Ageing`):** `<1` (`current`)، `1_30`، `31_60`، `61_90`، `>90`.
- **انحراف الميزانية:** `variance = budget - actual`.

### 7.5 الموارد البشرية والرواتب (`HRM PayrollCalculator`)
- **دورة الرواتب الافتراضية في الملخص الشهري:** من **يوم 21 الشهر السابق إلى يوم 20 الشهر الحالي** (أو من 21 الحالي إلى 20 التالي إذا كان اليوم ≥ 21).
- **الراتب الأساسي المستحق (`gross_total`):**
  - *وضع الفترة (المسيرات والملخص الشهري):* `duration = working_days (present + late) + approved_leave_days`، `gross_total = round(rate * duration / 30, 2)`. (الغياب يُخصم بعدم احتسابه؛ التأخير يُحتسب ضمن أيام العمل ويُخصم يدوياً عبر `daily_deduction`).
  - *الوضع المباشر:* `gross_total = round(duration * rate, 2)` (يُرفض إذا `rate <= 0`).
- **البدلات والمكافآت:** الثابت `round(amount, 2)`، والنسبة المئوية من `gross_total`: `round(gross_total * (amount / 100), 2)` + مجموع `Attendance.daily_bonus`. ← `subtotal = round(gross_total + allowanceTotal, 2)`.
- **الخصومات والمديونيات:** خصم المديونيات النشطة تلقائياً بمقدار `min(remaining_balance, payroll_deduction_amount ?? remaining_balance)` + الخصومات الثابتة أو النسبية من `subtotal` (`round(subtotal * (amount / 100), 2)`) + مجموع `Attendance.daily_loan` و `Attendance.daily_deduction`.
- **صافي الراتب:** `final_total = round(subtotal - deductionTotal, 2)`.
- **رصيد الإجازات:** `days = start_date->diffInDays(end_date) + 1`؛ `remaining = max(0, max_leave_count - used_approved_in_interval)`.
- **نوافذ البصمة (`fixed_shift`):** `clock_in` ضمن `[shiftStart - grace_before_checkin, shiftStart + grace_after_checkin]`؛ `clock_out` ضمن `[shiftEnd - grace_before_checkout, shiftEnd + grace_after_checkout]` (القيمة الافتراضية للـ 4 سماحيات: `15` دقيقة).
- **مؤشرات CRM:** نسبة تحويل الترشيحات `installed / total * 100`؛ نسبة إنجاز الأنشطة `done_activities / (calls + meetings + tasks) * 100`؛ صافي مبيعات CEO `total - COALESCE(transportation_fee, 0)`.

---

## 8. الحالات الحدية والأخطاء والأمان والتزامن (Edge Cases, Errors & Sync)

### 8.1 القيم الحدية وتطبيع المدخلات وتعارض الحالات
- **تطبيع الأرقام:** كل الأرقام العربية/الفارسية في الطلبات تُحوّل لاتينياً تلقائياً قبل التحقق.
- **القيم الصفرية والسالبة والمكررة:**
  - مبالغ الدفع والاسترداد والمصروفات والمديونيات والتحويلات: ترفض `<= 0` (`min:0.01`؛ وفي سطور القيود المحاسبية `min:0.0001`).
  - فروق التقريب العائمة (Floating-point tolerance): يعتمد النظام هامش `0.009` في فحص سداد الأقساط والاسترداد والمديونيات ورصيد الموزع، و `0.0001` في توازن القيود، و `0.01` في تقارير المحاسبة.
  - منع التكرار: فواتير البيان اليومي (Upsert لكل فرع+تاريخ)، بصمات ZKTeco (`crc32(pin|punchedAt)`), تخصيص هدف المبيعات (`sales_invoice_id`), تقييم الخدمة (`support_task_id`), عمولة المصروفات (`ContractCommissionAvailability`), رسائل واتساب (`isDuplicate`: منع نهائي لكل دفعة/قسط/عقد ومنع لمدة **24 ساعة** لـ `collection_warning`), والمزامنة الأوفلاين (`sync_inbox` على `(branch_id, operation_uuid)`).
  - **ثغرة/قيد معروف:** الورديات الليلية العابرة لمنتصف الليل في ZKTeco تنقسم إلى سجلين لأن التجميع حسب اليوم الميلادي.
- **تعارض الحالات وترتيب العمليات:**
  - محاولة مراجعة عقد قبل تنفيذ الفني ← `422`.
  - محاولة إلغاء عقد بعد تنفيذ التركيب ← `422` (يجب استخدام الاسترجاع).
  - محاولة إعادة جدولة أقساط عند إتمام مهمة تركيب مع وجود قسط مدفوع ← `422`.
  - محاولة تحصيل قسط مع وجود إجراء تحصيل نشط دون `clear_collection_action = true` ← HTTP `409` (`collection_action_active`).
  - محاولة تعديل/حذف مصروف سلفة موظف بعد خصم جزء منه في الراتب ← `422`.
  - محاولة التراجع عن نقل ملكية أقدم بعد حدوث نقل ملكية أحدث على نفس الجهاز ← `422`.
  - محاولة إرسال رسالة دردشة لنفسك أو حركة جهاز لنفسك ← `422`.

### 8.2 وضع الفروع الأوفلاين والمزامنة (`Offline Branch Mode & Sync`)
- **التهيئة (`POST /api/v1/setup`):**
  - على السحابة يُرفض بـ `404`؛ وإذا أُعد الفرع مسبقاً يُرفض بـ `409`.
  - قبل اكتمال الإعداد على خادم الفرع: `POST /auth/login` يرفض بـ **HTTP `423`** (`"أكمل إعداد الفرع أولاً."`, `needs_setup: true`).
  - اختبار الاتصال بالسحابة (`/api/v1/offline/health`): `401` → `422` (`"المفتاح أو السر غير صحيح."`)، `404` → `422` (رابط السحابة خاطئ)، فشل تنزيل اللقطة → `502`.
- **ما يعمل أوفلاين (`SyncRegistry`):** موديول `contracts` (`pos_checkout`, `service_checkout`, `accessory_checkout`, `expense_request`) وموديول `installments` (`collect`, `external_collect`, `defer`, `suspend`, `resume`, `due_dates`, `collection_metadata`, `assignment`). أرقام الفواتير المحلية تصدر بصيغة `INV-B{branchId}-000001` ويُتخطى الترحيل المحاسبي محلياً ليتم عند التطبيق على السحابة.
- **ما يُحظر أوفلاين (سحابي فقط):** المراجعة، CRM، HRM، المشتريات، دفتر الأستاذ، تجديد الاشتراكات؛ ولا يُسمح بخادمي فرع لنفس الفرع. الصلاحية المحذوفة سحابياً تبقى فعالة محلياً حتى مزامنة المستخدمين التالية.
- **آلية المزامنة والتعافي (`SyncWorker` — كل دقيقة `offline:sync`):**
  - قفل `Cache::lock('offline-sync-{branch_id}', 120s)` + قاطع دائرة (`Circuit Breaker`) لمدة `30s` عند انقطاع السحابة.
  - دفعات رفع بحجم `50` عملية مع `schema_version = 1` (عدم التطابق يرجع HTTP **`409`**).
  - إعادة المحاولة عند الفشل بـ Exponential Backoff + Jitter: `min(3600, 2 ** min(attempts, 10)) + random_int(0, 5)` ثانية.
  - تعارضات التطبيق (`conflict` مثل غياب العقد/القسط عن السحابة) لا تحذف البيانات المحلية بل تفتح سجل مصالحة في `sync_failures` وتُعرض في `/sync-debug` مع زر **مزامنة الآن** وزر **إعادة** لكل عملية.

### 8.3 الحذف الناعم، سلة المهملات، وسجل التدقيق (`Trash & Audit Log`)
- **حارس الحذف (`DeletionGuardService`):** يمنع حذف العميل ذي العقود المؤكدة، والموزع المرتبط بعملاء/تعاقدات، والقسم المرتبط بموظفين، والفرع ذي المخزون/الفواتير، والإدارة ذات الفروع أو المخزون المركزي المقفل.
- **سلة المهملات (`config/trash.php` — 23 نوعاً مسجلاً):** تعرض أحدث **50 عنصراً لكل نوع** (`trash.view`).
  - **قيد الاستعادة (`trash.restore`):** يُمنع استعادة `SalesInvoice` (أو خطط/بنود أقساطها) إذا كانت بحالة `cancelled`: `"تم إلغاء معاملات هذا التعاقد وإرجاع مخزونه؛ لا يمكن استعادته من سلة المهملات."`.
  - **الحذف النهائي (`trash.force_delete`):** `forceDelete()` دائم لا يمكن التراجع عنه (يعيد `204`).
  - *ملاحظة:* 4 نماذج تستخدم `RecordsDeleter` وغير مدرجة في `config/trash.php` (`ReferralLead`, `ExpenseRequest`, `ServiceEvaluationQuestion`, `SupportTask`).
- **سجل التدقيق (`Activity Log` — `audit.view`):** يسجّل صراحةً في 5 قنوات (`admin`, `crm`, `sales`, `payments`, `installments`) مع عزل صارم حسب `organization_id` (السجلات من منظمة أخرى تُرجع `404`). لا توجد مهمة آلية لمسح السجلات القديمة رغم وجود إعداد `audit_log_retention_days` في الإعدادات (`[معلومة غير محددة في المصدر / تحتاج تحقق: هل سيتم تفعيل جدولة التنظيف التلقائي لاحقاً أم الاحتفاظ الدائم مقصود]`).

### 8.4 الأمان، عزل التوكنات، التزامن، وأخطاء الشبكة والـ API
- **عزل التوكنات (Sanctum):**
  - انتهاء التوكن في `config/sanctum.php` هو `null` (يبقى صالحاً حتى تسجيل الخروج؛ إعداد `session_timeout_minutes` محفوظ في الإعدادات دون إنفاذ على انتهاء توكن Sanctum `[معلومة غير محددة في المصدر / تحتاج تحقق]`).
  - توكن الموظف ممنوع على `/api/v1/portal/*` (`portal.only` → `403`)، وتوكن العميل ممنوع على مسارات الموظفين (`portal.block` → `403`).
  - تعطيل دخول العميل (`customer.status = blocked`) يحذف فوراً جميع توكنات البوابة ويرفض الدخول بـ `422` (`"تم إيقاف دخول التطبيق لهذا العميل."`).
- **معالجة أخطاء الشبكة والـ API في الواجهة (`client.ts` & `portalClient.ts`):**
  - `401`: تسجيل خروج فوري وإعادة توجيه إلى `/login` (أو `/portal/login` للبوابة) مع رسالة `"انتهت الجلسة، يرجى تسجيل الدخول مرة أخرى."`.
  - `422`: عرض أول رسالة من `data.errors`، وإلا `data.message`، وإلا `"بيانات غير صالحة."`.
  - `403`, `409`, `423`, `500`: عرض `data.message` وإلا `` `خطأ في الخادم (${status})` ``.
  - انقطاع الشبكة: `"تعذر الاتصال بالخادم."`.
- **حدود المعدل (`Rate Limits`):** `GET /public/customer-profile/{token}` بـ `60` طلب/دقيقة؛ `/iclock/*` بـ `120` طلب/دقيقة؛ `[معلومة غير محددة في المصدر / تحتاج تحقق: لا يوجد throttle صريح على مسار auth/login أو portal/auth/login في routes/api.php]`.
- **أقفال التزامن (`lockForUpdate` & `DB::transaction`):** 94 معاملة في 66 ملفاً تغطي ترقيم الفواتير (`Organization`), مبيعات المخزون والعهد (`ProductUnit`), التحصيل (`CollectInstallmentAction` بـ 7 أقفال), حذف العقود (`DeleteContractAction` بـ 9 أقفال), المصروفات والمديونيات, وتسلسل الـ Outbox/Inbox في المزامنة الأوفلاين.
- **لوحة المطورين (`/devs/*`):** معطّلة افتراضياً (`404`)، محمية بـ Guard `developer` و `is_active` و `is_admin`، تراقب الطلبات البطيئة (`> 30,000ms`) وإحصائيات الخادم كل دقيقة، وتبلّغ الاستثناءات لـ Telegram/Discord مع Webhook محمي بـ `X-Telegram-Bot-Api-Secret-Token` (`403` عند عدم التطابق).
