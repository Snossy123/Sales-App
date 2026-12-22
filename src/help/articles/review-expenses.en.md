---
id: review-expenses
locale: en
section: review
routes: ["/review/expenses", "/review/expenses/:id", "/expenses/new"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_expenses, expenses.submit]
permissionMode: any
modules: []
flags: []
keywords: ["expenses", "new expense", "employee advance", "customer reward payout", "مصروف", "سلفه"]
title: "Expenses, Advances & Reward Payouts"
summary: "Submit operating expenses, employee advances, or customer reward payouts and review/approve them."
related: [daily-reconciliation, hrm-payroll-reports, customer-detail]
updatedAt: "2026-12-22"
---

## Goal
Record and audit every branch expense, staff advance, and customer reward payout accurately against daily cash and payroll.

## Before You Start
- Confirm the branch, expense category, and amount. Financial impact starts on submission while status stays pending until approved.

## Steps
1. Open **New Expense** to submit type, branch, amount, and notes.
2. For customer/distributor rewards, select **Customer Reward Payout** and choose whether to deduct from valid reward balance.
3. Reviewers open **Review Expenses** and inspect supporting notes and amount details.
4. Approve to mark **paid**, or reject to log the reason and reflect the refund on the cash confirmation date.

## Result & How to Verify
Expenses show in the review list and **Daily Branch Report**; employee advances create an active staff debt visible in HRM.

## Financial/Stock Impact & Rollback
**Financial impact executes immediately on submit.** Employee advances reduce payroll once finalized. "Deduct from customer balance" only deducts upon **approval** (FIFO).

## Common Errors and Solutions
- **Cannot edit/delete an employee advance:** Cause: part of the debt was already deducted in payroll; Fix: review payroll deductions before making adjustments.
- **Legacy distributor payout type rejected:** Cause: disabled for new requests; Fix: use **Customer Reward Payout**.
- **Customer reward balance unchanged after submit:** Cause: deduction happens on approval, not submission; Fix: approve the expense request.
