---
id: review-operations
locale: en
section: review
routes: ["/review/collections", "/review/collections/:id", "/review/daily-reconciliation", "/review/daily-reconciliation/:branchId/:date", "/review/branch-inventory", "/review/expenses", "/review/expenses/:id", "/expenses/new", "/review/evaluation-queue", "/review/evaluation-queue/:id", "/review/evaluation-questions"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_collections, review.daily_reconciliation.view, review.view_branch_inventory, review.view_expenses, expenses.submit, review.view_evaluation_queue, review.manage_evaluation_questions]
modules: []
flags: []
title: "Review Operations, Expenses & Reconciliation"
summary: "Audit daily collections, close daily branch reconciliations, review expenses/advances, inspect branch stock, and record customer evaluations."
related: [invoice-review, installments-collection, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Ensure financial accuracy across collections, daily closings, expense approvals, branch stock audits, and post-installation quality evaluations.

## Steps
1. **Review Collections** (`/review/collections`): inspect pending collection entries and confirm accuracy.
2. **Daily Reconciliation** (`/review/daily-reconciliation`): pick a branch and date, verify cash, wallet/bank transfers, and expenses, then close the day.
3. **Expenses** (`/expenses/new`, `/review/expenses`): submit expense or employee advance requests; financial impact applies on submit (`pending`) and transitions to `paid` on approval.
4. **Branch Inventory Review** (`/review/branch-inventory`): audit available and custody units for the branch.
5. **Customer Evaluations** (`/review/evaluation-queue`, `/review/evaluation-questions`): complete post-installation evaluation records and manage question templates with proper permissions.

## Common Errors and Solutions
- **Contracts missing from Review Collections:** Follow-ups logged solely as "No Answer" or "No Answer Appointments" do not require review confirmation and are excluded.
- **Cannot edit/delete employee advance (422):** Advances cannot be modified once any portion has been deducted on payroll.
- **`distributor_payout` rejected:** New expense requests no longer accept this type; use `customer_reward_payout` for customer/distributor reward payouts.
- **Reward balance unchanged after submit:** The "Deduct from customer balance" option only deducts once the expense is **approved** (FIFO).
