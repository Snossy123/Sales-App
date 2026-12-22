---
id: payments-reversal
locale: en
section: installments
routes: ["/payments"]
roles: [super_admin, admin, collector, reviewer]
permissions: [payments.view]
modules: []
flags: []
title: "Payments Ledger & Collection Reversal"
summary: "Browse payment vouchers, reprint thermal receipts, export CSV, and reverse collections with a mandatory reason."
related: [installments-collection, printing-receipt, audit-and-trash]
updatedAt: "2026-12-22"
---

## Goal
Maintain an auditable record of all payments and refunds, using negative reversal vouchers instead of destructive deletion.

## Steps
1. Open **Payments** (`/payments`) and filter by date, payment method, status, customer, or branch.
2. Click the print icon to open the **Thermal Receipt** (`/payments/:id/receipt`).
3. Users with `payments.refund` can click **Reverse Payment** and provide a mandatory **Reason**.
4. Reversal creates a linked negative voucher (`refund_of_id`), restores installment/distributor/account balances, posts a reverse accounting entry (`sell_payment_refund`), and logs an audit entry.
5. Click **Export CSV** to export the currently filtered rows.

## Common Errors and Solutions
- **Reverse button is hidden:** `payments.refund` is strictly denylisted from automatic manager bypass and must be explicitly granted.
- **Reason required:** Reversals cannot be submitted without a documented audit reason.
- **Daily report mismatch:** `distributor_balance` payments are excluded from cash daily reports, while negative refunds impact the date on which the refund occurred.
