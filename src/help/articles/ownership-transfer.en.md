---
id: ownership-transfer
locale: en
section: printing
routes: ["/invoices/:id/ownership-transfer-contract"]
roles: [super_admin, admin, reviewer, sales]
permissions: [sales.invoices.view, review.view_contracts]
permissionMode: any
modules: []
flags: []
keywords: ["ownership transfer", "transfer contract", "new owner", "نقل ملكية", "تنازل"]
title: "Ownership Transfer & Contract Print"
summary: "Transfer device ownership and remaining installments to a new owner, freeze source balances, and print the contract."
related: [pos-contract, contract-detail, printing-contracts, ceo-dashboard]
updatedAt: "2026-12-22"
---

## Goal
Move device ownership and unpaid balance cleanly to a new customer without double-counting debt, then print the formal transfer contract.

## Before You Start
- Confirm the source contract/device details and verify the new owner differs from the previous owner.

## Steps
1. During transfer creation in **POS**, locate the source contract by serial, customer, or invoice number.
2. If the previous owner lacks a prior contract, complete the legacy device fields inline (soft/physical serial, SIM, username, plan, remaining installments).
3. Review the summary under **مراجعة واعتماد نقل الملكية** and confirm.
4. Open this print route for the official signed document (app chrome and `?` button hide automatically in print).

## Result & How to Verify
Remaining installments plus transfer fees appear on the new transfer contract under the new owner; the source contract keeps historical paid amounts and freezes unpaid items as **Ownership Transferred**.

## Financial/Stock Impact & Rollback
**Executes immediately on confirmation** even when review is enabled. Reversal is blocked if a newer transfer exists for the device or if any payment was collected on the transfer contract.

## Common Errors and Solutions
- **Where are the active installments now?** Cause: migrated to the transfer contract under the new owner; Fix: open the new owner's transfer contract.
- **Cannot revert older transfer:** Cause: newer transfer or collected transfer payment exists; Fix: inspect device transfer history.
- **Transfer fees separated on CEO Dashboard:** Cause: prevents double-counting carried principal debt; Fix: inspect the Transfer Fees KPI.
