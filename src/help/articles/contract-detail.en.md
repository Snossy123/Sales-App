---
id: contract-detail
locale: en
section: contracts
routes: ["/invoices/:id", "/contracts/:id"]
roles: [super_admin, admin, reviewer, sales]
permissions: [review.view_contracts, sales.invoices.view, review.view_detail]
permissionMode: any
modules: []
flags: []
keywords: ["contract detail", "tabs", "details", "warranty", "problems", "installments", "payments", "follow-up", "revert", "delete contract"]
title: "Contract Detail & Tabs"
summary: "Navigate the 6 contract tabs (Details, Warranty, Problems, Installments, Payments, Follow-up) and contract lifecycle actions."
related: [contracts-list, contract-edit, contract-problems, printing-contracts, installments-collection]
updatedAt: "2026-12-22"
---

## Goal
Inspect and act on every financial, technical, warranty, and collection detail of a single contract in one place.

## Before You Start
- Some tabs and lifecycle actions depend on your role permissions and the contract's current status.

## Steps
1. Switch between the 6 tabs on the contract screen:
   - **Details**: items, serial, SIM, totals, and review status.
   - **Warranty**: warranty card info and print shortcut when eligible.
   - **Problems**: open or review exchange/return/cancel/support cases.
   - **Installments**: due dates, paid balances, remaining amounts, and late fees.
   - **Payments**: all linked payment vouchers and refunds.
   - **Follow-up**: collection follow-up history (requires installment view access).
2. If the contract is suspended due to a resolved issue, click **إرجاع الحالة**.
3. Convert eligible cash contracts using **تحويل من كاش لقسط**.
4. Use print actions for contract, transfer, service sheet, or warranty card views.

<!-- requires: sales.invoices.delete -->
5. **Delete Contract & Reverse Transactions (authorized users only):** Enter a mandatory reason and confirm to reverse inventory, commissions, accounting entries, and void linked payments.
<!-- /requires -->

## Result & How to Verify
Each tab updates with live balances; reverting a suspended case returns the contract to active and resumes installment collection.

## Financial/Stock Impact & Rollback
**Rejection is unavailable after approval.** <!-- requires: sales.invoices.delete -->Deleting a contract atomically reverses stock, sales, receivables, and commissions, soft-deletes the contract, and blocks restoring cancelled records from Trash.<!-- /requires -->

## Common Errors and Solutions
- **Follow-up tab hidden:** Cause: missing installment view permission; Fix: request access if required for your role.
- **Collection paused with "In Problem" badge:** Cause: open contract case suspends installments; Fix: finish or revert the case.
- **Cash-to-installment button missing:** Cause: outside grace period, not cash, or ownership transferred; Fix: check contract terms.
<!-- requires: sales.invoices.delete -->
- **Delete blocked:** Cause: active commission expense, linked contracts, or completed case; Fix: resolve blockers first.
<!-- /requires -->
