---
id: accounting-core
locale: en
section: accounting
routes: ["/accounting", "/accounting/chart-of-accounts", "/accounting/chart-of-accounts/:id/ledger", "/accounting/journal-entries", "/accounting/transfers", "/accounting/transactions"]
roles: [super_admin, admin, accountant]
permissions: [accounting.access_accounting_module, accounting.manage_accounts, accounting.view_journal, accounting.view_transfer, accounting.map_transactions]
permissionMode: any
modules: [accounting]
flags: []
keywords: ["accounting", "chart of accounts", "ledger", "journal entry", "mapping", "محاسبه", "قيد"]
title: "Accounting: Accounts, Ledger & Journals"
summary: "Manage chart of accounts, ledgers, balanced journal entries, transfers, and sales transaction mapping."
related: [accounting-reports-budgets, payments-reversal, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Keep sales, collections, and refunds automatically mapped to balanced double-entry accounting books.

## Before You Start
- Ensure the Accounting module is enabled and you hold the matching accounting permission.

## Steps
1. Open the **Accounting Overview** for posting health and balances.
2. Browse **Chart of Accounts** (20 default accounts plus branch accounts) and click any row to open its **Ledger**.
3. Review **Journal Entries** and **Transfers**, verifying debits equal credits within `0.0001`.
4. Verify **Transaction Mapping** routes sales, payments, and refunds to the intended accounts.

## Result & How to Verify
Saved balanced entries reflect immediately inside each affected account's **Ledger**.

## Financial/Stock Impact & Rollback
**Journal entries and transfers update accounting balances immediately.** Fix mistakes with reversing entries to maintain audit integrity.

## Common Errors and Solutions
- **Unbalanced journal rejected:** Cause: debits and credits differ by more than `0.0001`; Fix: balance both sides before saving.
- **Offline branch entries missing:** Cause: posting defers locally until cloud sync runs; Fix: confirm sync completes in Sync Debug.
- **Module hidden:** Cause: Accounting disabled in System Settings or missing permission; Fix: ask an admin.
