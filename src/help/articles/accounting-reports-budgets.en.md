---
id: accounting-reports-budgets
locale: en
section: accounting
routes: ["/accounting/reports", "/accounting/budgets", "/accounting/settings"]
roles: [super_admin, admin, accountant]
permissions: [accounting.view_reports, accounting.manage_budget, accounting.access_accounting_module]
permissionMode: any
modules: [accounting]
flags: []
keywords: ["accounting reports", "ar ageing", "balance sheet", "budgets", "variance", "ميزانيه"]
title: "Accounting Reports, Budgets & Settings"
summary: "Run AR ageing and balance-sheet reports, track budget variance, and configure accounting defaults."
related: [accounting-core, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Review financial health, receivables ageing, and budget performance against live posted entries.

## Before You Start
- Ensure period entries are posted and offline branch syncs have completed.

## Steps
1. Open **Accounting Reports** for balance sheet, income statement, and **AR Ageing** (`current`, `1–30`, `31–60`, `61–90`, `>90`).
2. Open **Budgets** to inspect planned vs actual variance (`budget − actual`).
3. Update default accounts under **Accounting Settings** only with finance-lead approval.

## Result & How to Verify
Balance sheet and receivables reconciliation match when absolute difference is below `0.01`.

## Financial/Stock Impact & Rollback
Reports are read-only. Changing default mapping accounts affects **new postings only**.

## Common Errors and Solutions
- **Receivables reconciliation mismatch:** Cause: manual unlinked entries or unsynced branch ops; Fix: check Transaction Mapping and Sync Debug.
- **Budgets page hidden:** Cause: missing budget permission; Fix: ask an admin for access.
