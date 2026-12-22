---
id: installments-collection
locale: en
section: installments
routes: ["/installments", "/installments/assignments", "/call-center/collections", "/admin/collection-accounts"]
roles: [super_admin, admin, collector, call_center]
permissions: [installments.view, installments.assign, external_collections.collect, collection_accounts.manage, collection_accounts.view]
modules: []
flags: []
title: "Installments, Collection, Settlement & Late Fees"
summary: "Collect installments, assign collectors, understand allocation priority, manage settlements/reconciliation, waive late fees, and monitor transfer limits."
related: [payments-reversal, printing-receipt, contract-problems, contracts-list-detail]
updatedAt: "2026-12-22"
---

## Goal
Collect installments atomically with strict allocation rules, grace periods, settlement holds, and capped transfer accounts.

## Steps
1. Open **Installment Collection** (`/installments`) and filter by tier (`overdue`, `due_soon`, `upcoming`), customer, or branch.
2. Enter the amount and payment method (cash, wallet, InstaPay, transfer); allocation consumes **distributor commission balance first**, then cash/transfer — and inside each installment applies **principal before late fees**.
3. When **Apply excess to following** is enabled, overpayments cascade to upcoming unpaid installments in sequence order.
4. Set a **follow-up reminder date** (`> today`) if overdue items remain, then click **Print Receipt** after confirmation.
5. **Reconciliation & late-fee waivers:** Users with `installments.reconcile` can open/close settlement holds with mandatory notes (and waive fees on close if enabled). Users with `installments.waive_late_fee` can zero overdue days/fees with a reason.
6. Use **Collection Assignments** (`/installments/assignments`), **External Collections** (`/call-center/collections`), and **Collection Accounts** (`/admin/collection-accounts`) to manage workload and monthly caps.

## Common Errors and Solutions
- **HTTP 409 (`collection_action_active`):** An active collection action blocks payment unless explicitly cleared (`clear_collection_action`).
- **Blocked while reconciliation is open:** Close the settlement hold before collecting against that contract.
- **Invalid amount:** Zero, negative amounts, or amounts exceeding the remaining balance are rejected client- and server-side.
- **Transfer account auto-disabled:** Reaching `collected_amount >= amount_limit` disables the account until the automatic reset on the 1st of each month.
- **Contract suspended:** Contracts marked **Suspended** pause collection until reverted from `/contracts/:id` or `/problems`.
