---
id: payments-reversal
locale: en
section: installments
routes: ["/payments"]
roles: [super_admin, admin, collector, reviewer]
permissions: [payments.view]
permissionMode: all
modules: []
flags: []
keywords: ["payments", "reverse payment", "refund", "void", "csv", "عكس التحصيل", "استرداد"]
title: "Payments Ledger & Reversal"
summary: "Browse payment and payout records, reprint thermal receipts, and export filtered CSV lists."
related: [installments-collection, printing-receipt, admin-activity-log]
updatedAt: "2026-12-22"
---

## Goal
Provide a complete, auditable history of collections, payouts, and refunds without destructive deletion.

## Before You Start
- Set date, branch, and payment-method filters before reviewing totals or exporting CSV.

## Steps
1. Open **Payments** and filter by date, customer, method, status, or branch.
2. Click the print icon on any voucher to open its **Thermal Receipt**.
3. Click **تصدير CSV** to export the filtered list.

<!-- requires: payments.refund -->
4. **Reverse Payment (authorized users only):** Click **عكس التحصيل** next to the target voucher, enter a mandatory reason, and confirm.
<!-- /requires -->

## Result & How to Verify
Vouchers display chronologically with matching receipts.
<!-- requires: payments.refund -->
After reversal, a linked negative voucher appears and the installment's remaining balance updates immediately.
<!-- /requires -->

## Financial/Stock Impact & Rollback
Viewing, printing, and exporting never change balances.
<!-- requires: payments.refund -->
**Reversing a payment creates a permanent negative voucher**, restores installment/distributor/account balances, posts a reverse accounting entry, and records an audit log.
<!-- /requires -->

## Common Errors and Solutions
- **Distributor-balance payments excluded from cash daily reports:** Cause: non-cash commission credit; Fix: inspect them here in Payments.
- **Wrong amount entered during collection:** Cause: typo on collection; Fix: have an authorized user run **عكس التحصيل** and re-collect correctly.
<!-- requires: payments.refund -->
- **Reversal rejected:** Cause: missing reason or payment already fully refunded; Fix: provide a clear reason and check prior refunds.
<!-- /requires -->
