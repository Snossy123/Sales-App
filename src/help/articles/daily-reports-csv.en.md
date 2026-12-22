---
id: daily-reports-csv
locale: en
section: reports
routes: ["/daily-reports", "/daily-reports/:id/print"]
roles: [super_admin, admin, sales, reviewer, collector]
permissions: [daily_reports.view]
permissionMode: all
modules: []
flags: []
keywords: ["daily branch report", "csv", "export", "cash", "transfers", "البيان اليومي"]
title: "Daily Branch Report & CSV Exports"
summary: "Review and print daily branch cash/transfer/expense summaries and export filtered CSV sheets."
related: [dashboard, daily-reconciliation, payments-reversal, admin-activity-log]
updatedAt: "2026-12-22"
---

## Goal
Reconcile daily branch totals using server-inferred transaction math and export consistent CSV files matching active screen filters.

## Before You Start
- Select the exact branch and date; remember distributor commission balances are excluded from cash totals.

## Steps
1. Open **Daily Branch Report** and pick the branch and date.
2. Inspect separated totals: wallet/InstaPay count under transfers, other active methods (including negative refunds) count under transactions, and paid non-rejected expenses deduct for net cash.
3. Open Print for a clean sheet hiding app chrome and the `?` button.
4. Click **Export CSV** on Dashboard, CEO Dashboard, Payments, Collections, Customers, Contracts, Inventory, Review queues, or Activity Log to download matching filtered rows.

## Result & How to Verify
Net totals match actual confirmed collections minus paid expenses for that branch and date.

## Financial/Stock Impact & Rollback
**Server-inferred totals override manual overrides on save.** Approving locks the daily report; rejected-expense refunds appear on the cash confirmation date.

## Common Errors and Solutions
- **Distributor balance payments missing from cash:** Cause: non-cash commission credit; Fix: inspect under Payments.
- **Manual number reverted after saving:** Cause: automatic inference from source records; Fix: fix the source transaction instead.
- **Report is locked:** Cause: already approved; Fix: review reconciliation reopen permissions if needed.
