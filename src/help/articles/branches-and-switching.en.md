---
id: branches-and-switching
locale: en
section: branches
routes: ["/departments", "/departments/:id", "/branches", "/branches/:id", "/sections", "/gps/management", "/sync-debug"]
roles: [super_admin, admin]
permissions: [branches.manage, sync.manage]
modules: []
flags: []
title: "Branches, Switching & Offline Sync"
summary: "Manage administrations, branches, and sections; understand BranchSwitcher vs display scope; inspect offline branch sync status."
related: [dashboard, inventory-serial, users-roles-permissions, system-settings]
updatedAt: "2026-12-22"
---

## Goal
Keep the organizational hierarchy accurate, operate in the right active branch, and recover safely from offline sync conflicts.

## Steps
1. Use **Administrations** (`/departments`), **Branches** (`/branches`), and **Sections** (`/sections`) to maintain organizational units.
2. Use the header **BranchSwitcher** to change your active **Working Branch** (affects POS, branch stock, and collection entry points).
3. Super admins also see an **Administration** selector; switching it filters branches automatically and selects the first branch.
4. For offline-branch setups, open **Sync Debug** (`/sync-debug`) to inspect queued items or `sync_failures` and trigger **Sync Now** or **Retry**.

## Common Errors and Solutions
- **Branch Manager cannot switch branches:** Active branch is locked to the user's assigned branch scope.
- **Header switch does not change Dashboard KPIs:** Use **Display Scope** inside the Dashboard page; customer lists follow org/administration scope.
- **HTTP 409 schema or conflict error during sync:** Review conflict details in `/sync-debug` without discarding local records.
- **Cannot delete branch or administration:** Deletion guard blocks removal while linked stock, invoices, or child branches exist.
