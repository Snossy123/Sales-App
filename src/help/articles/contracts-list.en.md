---
id: contracts-list
locale: en
section: contracts
routes: ["/invoices", "/invoices/mine"]
roles: [super_admin, admin, reviewer, sales]
permissions: [review.view_contracts, sales.invoices.view]
permissionMode: any
modules: []
flags: []
keywords: ["all contracts", "my contracts", "invoices list", "csv", "عقود", "تعاقدات"]
title: "All Contracts & My Contracts"
summary: "Search, filter, and export all permitted contracts or your own created contracts."
related: [contract-detail, pos-contract, invoice-review, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Locate contracts quickly by kind, status, date, or branch and monitor review and payment states.

## Before You Start
- **My Contracts** shows only contracts you created; **All Contracts** shows everything in your allowed scope.

## Steps
1. Open **All Contracts** or **My Contracts**.
2. Filter by contract kind, status, period, branch, or search by customer/invoice/serial.
3. Click any row to open **Contract Detail** and its tabs.
4. Click **Export CSV** to export the currently filtered rows.

## Result & How to Verify
Rows match active filters and show operational status badges (Pending Review, In Problem, Exchanged, Returned, etc.).

## Financial/Stock Impact & Rollback
Read-only listing and export view. Does not alter contracts, money, or stock.

## Common Errors and Solutions
- **Customer PII is masked:** Cause: sensitive view permission is missing; Fix: use an authorized account or printed contract view.
- **Missing a colleague's contract:** Cause: viewing **My Contracts** or wrong filter/scope; Fix: switch to **All Contracts** and clear filters.
