---
id: users-roles-permissions
locale: en
section: admin
routes: ["/admin/users", "/admin/roles", "/admin/roles/:roleId/permissions"]
roles: [super_admin, admin]
permissions: [users.manage, roles.manage]
modules: []
flags: []
title: "Users, Roles & Permissions"
summary: "Invite staff users without setting passwords directly, optionally link employee records, and manage role permissions."
related: [audit-and-trash, branches-and-switching, system-settings]
updatedAt: "2026-12-22"
---

## Goal
Enforce least-privilege RBAC across staff accounts with server-side permission checks and optional administration-level overrides.

## Steps
1. Open **Users** (`/admin/users`) to create accounts with name, email, role, and data scope; staff set their own passwords via the generated invite link.
2. Optional **Create Employee** runs only during creation and requires a primary branch (`branch_id`).
3. Open **Roles** (`/admin/roles`) and select **Permissions** (`/admin/roles/:roleId/permissions`) to configure module-level keys.
4. Administration-scoped overrides adjust role permissions for one administration without changing others.

## Common Errors and Solutions
- **Password rejected on create/update (422):** Admins cannot set staff passwords directly; use **Send Password Invite** instead.
- **Denylisted permissions stay restricted for managers:** Keys like `payments.refund`, `roles.manage`, `trash.force_delete`, `sales.invoices.delete`, and `sales.invoices.edit` require explicit assignment.
- **Feature hidden despite permission:** Confirm the module (`crm`, `hrm`, `accounting`) is enabled in System Settings and not hidden for the administration.
