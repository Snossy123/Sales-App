---
id: audit-and-trash
locale: en
section: admin
routes: ["/admin/activity-log", "/admin/trash"]
roles: [super_admin, admin]
permissions: [audit.view, trash.view]
modules: []
flags: []
title: "Audit Activity Log & Trash"
summary: "Inspect audited operations across 5 channels, export full filtered CSV logs, and safely restore or purge soft-deleted items."
related: [users-roles-permissions, payments-reversal, contracts-list-detail]
updatedAt: "2026-12-22"
---

## Goal
Guarantee accountability for sensitive actions while preventing unsafe restores or unauthorized permanent deletions.

## Steps
1. Open **Activity Log** (`/admin/activity-log`) and filter by channel (`admin`, `crm`, `sales`, `payments`, `installments`), actor, or date range.
2. Top KPI totals (total, today, last 7 days, active users) are server-computed over the full filtered scope; **Export CSV** downloads the entire filtered result set.
3. Open **Trash** (`/admin/trash`) to browse the latest 50 soft-deleted items per registered type.
4. Click **Restore** for eligible records; permanent deletion requires `trash.force_delete` and typing the confirmation word (irreversible).

## Common Errors and Solutions
- **Cannot restore cancelled contract:** Cancelled contracts already reversed their inventory and financial entries and cannot be restored.
- **"Permanent delete requires special permission":** `trash.force_delete` is restricted to super admins unless explicitly assigned.
- **Restoring a suspended contract does not resume installments:** Open cases must be resolved via **Revert Case**.
