---
id: dashboard
locale: en
section: dashboard
routes: ["/"]
roles: [super_admin, admin, sales, reviewer, collector]
permissions: [dashboard.view]
permissionMode: all
modules: []
flags: []
keywords: ["home", "main", "kpi", "overdue", "sales", "export", "الرئيسية", "متاخر", "لوحه"]
title: "Main Dashboard"
summary: "Daily starting screen for sales, inventory, pending reviews, and overdue contracts."
related: [ceo-dashboard, pos-contract, installments-collection, departments-branches, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Give a live overview of daily operations (available stock, new contracts, customers, pending reviews, overdue contracts, and outstanding balance) with direct drill-downs.

## Before You Start
- Confirm you are signed into the correct staff account.
- Understand the difference between the header **Working Branch** (for POS/stock actions) and the page **Display Scope** filter (dashboard metrics only).

## Steps
1. Use **Quick Actions** at the top to jump straight into tasks available for your role.
2. Select a **Period Filter** (day, week, month by default, year, or all) to update period metrics and the **Recent Contracts** table.
3. Adjust **Display Scope** (administration/branch for multi-branch accounts) to filter metrics without changing your active working branch.
4. Click any KPI card to open its matching filtered list, or click **Export CSV** to download values with definitions.
5. Expand **Overdue Contracts** (collapsed by default) to browse oldest-due items (10 rows per server page) and click **Collect** to jump directly to collection or contract details.
6. Read the **Last 3 Months** collection % indicator: green (≥ 80%), amber (50%–79.9%), red (< 50%).

## Result & How to Verify
Cards and tables update immediately to match the selected period and scope. Cross-check the pending-review KPI count against the total on the Contract Review Queue.

## Financial/Stock Impact & Rollback
Read-only screen. Changing filters or exporting CSV never alters contracts, money, or inventory and requires no rollback.

## Common Errors and Solutions
- **Metrics ignore header branch switches:** Cause: header switcher changes operational branch only; Fix: adjust **Display Scope** inside the Dashboard.
- **Customer count differs from branch totals:** Cause: customer scope follows organization or administration; Fix: compare at the same scope level.
- **Rejected or cancelled contracts disappeared from balances:** Cause: excluded intentionally from receivables; Fix: filter by status in All Contracts.
- **Recent contracts table is empty:** Cause: no new contracts in the chosen period; Fix: switch to Year or All.
