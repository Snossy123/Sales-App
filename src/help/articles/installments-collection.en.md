---
id: installments-collection
locale: en
section: installments
routes: ["/installments"]
roles: [super_admin, admin, collector]
permissions: [installments.view]
permissionMode: all
modules: []
flags: []
keywords: ["collect", "installment", "overdue", "late fee", "reconcile", "settlement", "waive", "تحصيل", "قسط", "متاخر"]
title: "Installment Collection & Overdue Queue"
summary: "Collect installments following strict allocation priority (distributor balance then cash, principal then late fee)."
related: [payments-reversal, printing-receipt, contract-detail]
updatedAt: "2026-12-22"
---

## Goal
Collect installment payments accurately with automatic allocation, grace-period handling, and clear overdue follow-up tracking.

## Before You Start
- Confirm your active **Working Branch** and have the transfer reference/account ready for wallet/InstaPay/bank payments.
- Suspended contracts must be resumed before collecting.

## Steps
1. Filter by tier (Overdue, Due Soon, Upcoming) or search by customer or contract number.
2. Click **تحصيل** next to an installment to open **تحصيل قسط** and check remaining balance, overdue days, and late fees.
3. Enter the amount and payment method; allocation uses **distributor balance first** then cash/transfer, and **principal before late fee**.
4. Click **تأكيد التحصيل** (or **تأكيد التحصيل مع التوزيع** when cascading overpayments), and confirm **الموافقة والتحصيل** if prompted.
5. Set a follow-up reminder (`> today`) inside **متابعة التحصيل** if overdue items remain.
6. After **تم التحصيل بنجاح**, print the receipt for the customer.

<!-- requires: installments.reconcile -->
7. **Reconciliation / Settlement (authorized users only):** Click **تصالح** with mandatory notes to pause collection. When complete, click **إغلاق التصالح** (or **إغلاق التصالح وإعفاء الغرامة** if enabled).
<!-- /requires -->

<!-- requires: installments.waive_late_fee -->
8. **Late-fee waiver (authorized users only):** Zero overdue days and waive accrued late fees with a mandatory audit reason.
<!-- /requires -->

## Result & How to Verify
**تم التحصيل بنجاح** appears, remaining balance drops immediately, and the voucher shows under the contract's **Payments** tab.

## Financial/Stock Impact & Rollback
**Immediately creates a payment voucher, consumes distributor balance or increments transfer-account totals, and posts accounting entries.** Mistakes must be undone via **Reverse Payment** on the Payments page (never manual editing).

## Common Errors and Solutions
- **Blocked by active collection action (409):** Cause: active follow-up lock prevents conflicting collections; Fix: clear or resolve the active action before collecting.
- **Open reconciliation blocks payment:** Cause: active settlement hold; Fix: close reconciliation first.
- **Suspended installment error:** Cause: open contract case; Fix: resolve or revert the case first.
- **Transfer account required:** Cause: non-cash method selected without an active account; Fix: choose an active account under its monthly cap.
- **Amount rejected:** Cause: zero, negative, or exceeds remaining contract balance; Fix: enter a valid positive amount.
