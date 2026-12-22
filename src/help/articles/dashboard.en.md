---
id: dashboard
locale: en
section: dashboard
routes: ["/"]
roles: [super_admin, admin, sales, reviewer, collector]
permissions: [dashboard.view]
modules: []
flags: []
title: "Main Dashboard"
summary: "Daily starting screen for monitoring sales, available inventory, pending reviews, and overdue contracts."
related: [ceo-dashboard, pos-contract, installments-collection, branches-and-switching, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Give staff and managers an immediate snapshot of operational KPIs (inventory, sales, customers, pending reviews, overdue contracts, and outstanding balance) with direct links to filtered lists.

## Steps
1. Use **Quick Actions** at the top to jump straight to tasks permitted for your role (new sale, new customer, review queue, collections, or inventory).
2. Select a **Period Filter** (day, week, month by default, year, or all) to update period sales, contract counts, and the **Recent Contracts** table.
3. Adjust **Display Scope** (administration/branch for multi-branch users) to filter dashboard metrics without changing your active **Working Branch** in the header.
4. Review **Insights** and KPI cards; click any card to drill down into the matching list with the same filters, or click **Export CSV** to export KPI values and definitions.
5. Expand **Overdue Contracts** (collapsed by default) to browse oldest-due items (10 rows per server page) and click **Collect** to jump directly to collections or contract details.
6. Check the **Last 3 Months** collection % indicator: green (≥ 80%), amber (50%–79.9%), and red (< 50%).

## Common Errors and Solutions
- **Metrics do not change when switching the header branch:** The header switcher sets the active working branch for operations (POS/inventory), whereas dashboard numbers follow **Display Scope**.
- **Customer count ignores the selected branch:** Customer totals follow your user scope (organization or administration), not the active working branch.
- **Rejected or cancelled contracts disappear from due balances:** They are intentionally excluded from overdue counts, due-this-week lists, and review queues.
- **Recent contracts table is empty:** Broaden the period filter to Year or All, or confirm your selected display scope.
