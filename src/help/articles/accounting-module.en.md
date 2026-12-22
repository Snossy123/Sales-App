---
id: accounting-module
locale: en
section: accounting
routes: ["/accounting", "/accounting/chart-of-accounts", "/accounting/chart-of-accounts/:id/ledger", "/accounting/journal-entries", "/accounting/transfers", "/accounting/transactions", "/accounting/reports", "/accounting/budgets", "/accounting/settings"]
roles: [super_admin, admin, accountant]
permissions: [accounting.access_accounting_module, accounting.manage_accounts, accounting.view_journal, accounting.view_transfer, accounting.map_transactions, accounting.view_reports, accounting.manage_budget]
modules: [accounting]
flags: []
title: "Accounting, Accounts, Journals & Reports"
summary: "Manage chart of accounts, ledgers, journal entries, transaction mapping, budgets, and AR ageing reports."
related: [daily-reports-csv, payments-reversal, system-settings]
updatedAt: "2026-12-22"
---

## Goal
Keep sales, payments, and refunds automatically mapped to balanced double-entry accounting books.

## Steps
1. Open **Accounting Dashboard** (`/accounting`) for financial summaries and posting health.
2. Browse **Chart of Accounts** (`/accounting/chart-of-accounts`) and open any account ledger.
3. Review **Journal Entries** (`/accounting/journal-entries`) and **Transfers** (`/accounting/transfers`); entries must balance within `0.0001`.
4. Verify **Transaction Mapping** (`/accounting/transactions`) for `sell`, `sell_payment`, and `sell_payment_refund`.
5. Run **Reports** (`/accounting/reports`) including AR ageing buckets (`current`, `1–30`, `31–60`, `61–90`, `>90`), plus **Budgets** and **Settings**.

## Common Errors and Solutions
- **Accounting module hidden:** Confirm `accounting` is enabled in System Settings and you have the matching accounting permission.
- **Unbalanced entry error:** Debits and credits must match within `0.0001`.
- **Offline branch entries pending:** Accounting posting is skipped locally in offline mode and runs automatically upon cloud sync.
