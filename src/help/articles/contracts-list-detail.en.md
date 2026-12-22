---
id: contracts-list-detail
locale: en
section: contracts
routes: ["/invoices", "/invoices/mine", "/invoices/:id", "/invoices/:id/edit", "/contracts/:id"]
roles: [super_admin, admin, reviewer, sales]
permissions: [review.view_contracts, sales.invoices.view, sales.invoices.edit, review.view_detail]
modules: []
flags: []
title: "Contracts & Invoices Management"
summary: "Browse contracts, inspect status and installments, convert cash to installment, edit via rebuild, or delete with a mandatory reason."
related: [pos-contract, contract-problems, ownership-transfer, printing-contracts, installments-collection]
updatedAt: "2026-12-22"
---

## Goal
Provide a unified ledger of all contracts with full lifecycle visibility, safe editing, cash-to-installment conversion, and audited deletion controls.

## Steps
1. Open **All Contracts** (`/invoices`) or **My Contracts** (`/invoices/mine`) and filter by kind, status, date, or branch.
2. Open a record (`/invoices/:id` or `/contracts/:id`) to view line items, installments, support tasks, open cases, and payments.
3. Convert eligible cash contracts to installment within the configured grace period (`cash_to_installment_grace_days`).
4. Users with `sales.invoices.edit` can edit at `/invoices/:id/edit`, which safely rebuilds lines while preserving snapshots of collected installments, tasks, and cases.
5. Users with `sales.invoices.delete` can run **Delete Contract & Reverse Transactions** with a mandatory reason, reversing stock, commissions, accounting entries, and marking payments `voided`.
6. Use **Export CSV** to export the filtered list, or print buttons for contracts and warranty cards.

## Common Errors and Solutions
- **Edit or delete actions are hidden:** `sales.invoices.edit` and `sales.invoices.delete` are strictly enforced and not bypassed for managers.
- **Delete blocked:** Check for active commission expenses, linked contracts, or completed `ContractCase` records.
- **Cash-to-installment unavailable:** Requires a confirmed cash contract, not ownership-transferred, with `financed_amount > 0`.
- **Contract shows Suspended badge:** Collection is paused during an open case; manage or revert it from the contract detail page or `/problems`.
