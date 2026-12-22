---
id: collection-accounts
locale: en
section: installments
routes: ["/admin/collection-accounts"]
roles: [super_admin, admin]
permissions: [collection_accounts.view, collection_accounts.manage]
permissionMode: any
modules: []
flags: []
keywords: ["collection accounts", "transfer accounts", "monthly cap", "wallet limit", "حسابات التحويل"]
title: "Collection & Transfer Accounts"
summary: "Manage approved wallet/InstaPay/bank transfer numbers, monthly caps, and auto-disable behavior."
related: [external-collections, installments-collection, accounting-core]
updatedAt: "2026-12-22"
---

## Goal
Control approved receiving accounts and prevent wallets or bank lines from exceeding monthly transaction limits.

## Before You Start
- Requires view or management access for collection accounts.
- Only register official company-approved receiving accounts.

## Steps
1. Open **Collection Accounts** to inspect collected-to-date vs monthly limits and active status.
2. Click **حساب تحويل جديد** to add a receiving account name, number, and monthly limit.
3. Click **تعديل حساب** to adjust limits or active status.

## Result & How to Verify
Active accounts under their monthly limit immediately appear in POS, Installment Collection, and External Collection dropdowns.

## Financial/Stock Impact & Rollback
Disabling an account never deletes prior payments; it only prevents new receipts against it. Accounts hitting their cap auto-disable and automatically reset on the 1st of each month.

## Common Errors and Solutions
- **Account suddenly stopped appearing in POS:** Cause: collected amount reached the monthly cap; Fix: activate a backup account or update the cap after approval.
- **Add/edit buttons missing:** Cause: view-only access; Fix: ask an admin for account-management permission.
