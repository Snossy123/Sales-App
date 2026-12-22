---
id: daily-reports-csv
locale: en
section: reports
routes: ["/daily-reports", "/daily-reports/:id/print"]
roles: [super_admin, admin, sales, reviewer, collector]
permissions: [daily_reports.view]
modules: []
flags: []
title: "Daily Branch Reports & CSV Exports"
summary: "Review and print daily branch reports, understand automatic cash/transfer/expense inference, and export filtered CSV files."
related: [dashboard, review-operations, payments-reversal, audit-and-trash]
updatedAt: "2026-12-22"
---

## Goal
Reconcile daily branch cash accurately using server-inferred totals and provide consistent CSV exports matching active screen filters.

## Steps
1. Open **Daily Branch Report** (`/daily-reports`) and select the branch and date.
2. Check separated payment totals: `wallet` and `instapay` count under transfers; other active methods (including negative refunds) sum into `total_amount`; `distributor_balance` is excluded.
3. Non-rejected paid expenses (`expenses_total`) deduct automatically to produce `net_amount = total_amount - expenses_total`.
4. Open `/daily-reports/:id/print` for clean printing without sidebars or the `?` button.
5. **Export CSV** is also available on Dashboard, CEO Dashboard, Payments, Collections, Customers, Contracts, Inventory, Review queues, and Activity Log — always matching active filters.

## Common Errors and Solutions
- **Distributor balance payments missing from cash:** `distributor_balance` is intentionally excluded because it is a non-cash commission credit.
- **Manual overrides replaced on save:** Automatic inference from actual transactions takes precedence for integrity.
- **Report locked after approval:** Approved daily reports are locked; rejected-expense refunds appear on the date cash receipt is confirmed.
