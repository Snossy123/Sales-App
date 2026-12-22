---
id: daily-reconciliation
locale: en
section: review
routes: ["/review/daily-reconciliation", "/review/daily-reconciliation/:branchId/:date"]
roles: [super_admin, admin, reviewer]
permissions: [review.daily_reconciliation.view]
permissionMode: all
modules: []
flags: []
keywords: ["daily reconciliation", "close day", "settlement", "reopen", "اقفال اليوميه"]
title: "Daily Financial Reconciliation & Closing"
summary: "Match branch cash, transfers, and expenses per day, record settlements, and close the day."
related: [daily-reports-csv, review-collections, review-expenses]
updatedAt: "2026-12-22"
---

## Goal
Verify cash-on-hand, transfers, and expenses for each branch-date and lock reconciled totals cleanly.

## Before You Start
- Finish reviewing the day's collections and expense requests first.
- Entering balances, settling differences, closing, and reopening each require separate explicit permissions.

## Steps
1. Open **Daily Reconciliation** and select the target branch and date.
2. Open the branch-date detail screen and compare expected vs actual cash, transfers, and expenses.
3. Record actual balances and document any settlement notes.
4. Approve settlement and close the day once figures reconcile.

## Result & How to Verify
The branch-date displays as closed/reconciled, with every action logged in the reconciliation audit trail.

## Financial/Stock Impact & Rollback
**Closing locks the day's financial summary**. Reopening requires explicit reopen permission and creates an audit record.

## Common Errors and Solutions
- **Settle/close/reopen buttons missing:** Cause: each workflow step has its own permission; Fix: ask an admin to grant the required reconciliation action.
- **Cash mismatch:** Cause: unrecorded expense or misclassified cash/transfer payment; Fix: inspect collection and expense details before closing.
