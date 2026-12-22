---
id: ownership-transfer
locale: en
section: printing
routes: ["/invoices/:id/ownership-transfer-contract"]
roles: [super_admin, admin, reviewer, sales]
permissions: [sales.invoices.view, review.view_contracts]
modules: []
flags: []
title: "Ownership Transfer & Contract Print"
summary: "Transfer a device and remaining installments to a new owner, freeze unpaid source installments, and print the transfer contract."
related: [pos-contract, contracts-list-detail, printing-contracts, ceo-dashboard]
updatedAt: "2026-12-22"
---

## Goal
Transfer device ownership and remaining balances cleanly while preserving historical payments on the original contract and preventing double-counted debt.

## Steps
1. When starting a transfer in **POS** (`/pos`), locate the source contract by serial, customer, or invoice number.
2. If the previous owner has no existing record, fill the legacy device fields (soft/physical serial, SIM, username, plan, and remaining installments) directly in the form.
3. On confirmation, unpaid source installments freeze with the **Ownership Transferred** label while remaining installments plus transfer fees schedule onto the new transfer contract under the new owner.
4. Open `/invoices/:id/ownership-transfer-contract` to print the formal transfer contract (the `?` button automatically hides in print).

## Common Errors and Solutions
- **Where are the active installments after transfer?** They live on the new ownership-transfer contract under the new owner (remaining installments first, transfer fee scheduled after the last transferred installment).
- **Cannot revert an older transfer (422):** Reversal is blocked if a newer transfer exists for the same device or if collections occurred on the transfer contract.
- **No double-counted receivables:** Dashboards count remaining debt once and report transfer fees separately from rolled-over balances.
