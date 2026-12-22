---
id: departments-branches
locale: en
section: branches
routes: ["/departments", "/departments/:id", "/branches", "/branches/:id", "/sections", "/gps/management"]
roles: [super_admin, admin]
permissions: [branches.manage]
permissionMode: all
modules: []
flags: []
keywords: ["branches", "departments", "sections", "branch switcher", "switch branch", "فروع", "تبديل فرع"]
title: "Administrations, Branches & Branch Switching"
summary: "Manage organizational structure and understand the difference between BranchSwitcher and dashboard display scope."
related: [dashboard, sync-debug, admin-users, inventory-warehouses-settings]
updatedAt: "2026-12-22"
---

## Goal
Maintain an accurate hierarchy of administrations, branches, and sections and always operate inside the right active branch.

## Before You Start
- Multi-branch access controls whether you can switch branches; branch managers remain locked to their assigned branch.

## Steps
1. Open **Administrations**, **Branches**, or **Sections** to add or update organizational units.
2. Use the header **BranchSwitcher** to change your active **Working Branch** for POS, branch inventory, and collection entry.
3. Super admins can pick an **Administration** first; branches filter automatically and select the first available branch.
4. Open **Management Dashboard** to compare branch performance.

## Result & How to Verify
The active branch label updates in the header, and POS / Branch Inventory immediately scope to that branch.

## Financial/Stock Impact & Rollback
Switching your working branch never modifies historical contracts or Dashboard **Display Scope**. Deletion guards block removing units with linked branches, stock, or invoices.

## Common Errors and Solutions
- **BranchSwitcher is locked:** Cause: single-branch account scope; Fix: ask an admin to grant multi-branch access if needed.
- **Dashboard KPIs unchanged after switching branch:** Cause: Dashboard has its own Display Scope filter; Fix: switch Display Scope inside Dashboard.
- **Cannot delete branch/administration:** Cause: active stock, invoices, or child branches exist; Fix: deactivate instead of deleting.
