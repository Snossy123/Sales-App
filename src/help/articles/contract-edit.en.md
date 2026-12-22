---
id: contract-edit
locale: en
section: contracts
routes: ["/invoices/:id/edit"]
roles: [super_admin, admin]
permissions: [sales.invoices.edit]
permissionMode: all
modules: []
flags: []
keywords: ["edit contract", "modify invoice", "rebuild contract", "تعديل عقد"]
title: "Edit Contract"
summary: "Safely update contract lines and terms while preserving collected installment snapshots, tasks, and cases."
related: [contract-detail, pos-contract, invoice-review]
updatedAt: "2026-12-22"
---

## Goal
Correct an existing contract cleanly without losing historical collections or linked support tasks.

## Before You Start
- Requires explicit contract-edit permission (strictly enforced, never bypassed automatically).
- Check collected payments before modifying pricing or payment terms.

## Steps
1. Open Edit from the **Contract Detail** screen.
2. Adjust required fields (customer, serial, SIM, pricing, or installment plan).
3. Review totals; previously collected amounts carry forward as down payment while tasks/cases re-link.
4. Save changes and confirm success.

## Result & How to Verify
Open **Contract Detail** and check the **Installments** and **Payments** tabs to confirm historical payments remain intact.

## Financial/Stock Impact & Rollback
**Editing rebuilds contract lines, linked stock, and unpaid installments.** Verify every figure carefully before saving because receivables and accounting entries recalculate.

## Common Errors and Solutions
- **Edit button or page blocked:** Cause: edit permission is strictly restricted; Fix: request explicit assignment from an admin.
- **Serial conflict error:** Cause: serial belongs to another confirmed contract; Fix: verify and enter the correct serial.
