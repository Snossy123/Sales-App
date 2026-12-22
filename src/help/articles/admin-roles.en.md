---
id: admin-roles
locale: en
section: admin
routes: ["/admin/roles", "/admin/roles/:roleId/permissions"]
roles: [super_admin, admin]
permissions: [roles.manage]
permissionMode: all
modules: []
flags: []
keywords: ["roles", "permissions", "rbac", "zero permissions", "denylist", "صلاحيات", "ادوار"]
title: "Roles & Permissions"
summary: "Configure role permissions, administration overrides, fail-closed zero-permission behavior, and manager denylists."
related: [admin-users, admin-activity-log, system-settings]
updatedAt: "2026-12-22"
---

## Goal
Enforce least-privilege RBAC across server and UI so sensitive financial and destructive actions remain tightly controlled.

## Before You Start
- Decide whether the permission change applies organization-wide or as an administration override.
- Remember that **zero-permission users** are strictly denied every permission-gated screen and help article (fail-closed).

## Steps
1. Open **Roles** to inspect the 11 protected system roles and any custom roles.
2. Open Permissions for a role to toggle module-grouped permission keys.
3. Save changes carefully and notify affected staff to refresh.
4. Administration overrides adjust permissions for one administration without altering others.

## Result & How to Verify
Menus, API actions, and contextual help articles immediately mirror the user's updated effective permissions.

## Financial/Stock Impact & Rollback
**Granting sensitive permissions** (payment reversal, contract edit/delete, role management, permanent delete) unlocks real financial/destructive operations. Every change is logged to audit.

## Common Errors and Solutions
- **Manager cannot see Reverse Payment or Permanent Delete:** Cause: strictly denylisted keys are never bypassed automatically; Fix: grant explicitly only when authorized.
- **Zero-permission account only sees Search and Profile:** Cause: strict fail-closed enforcement; Fix: assign the user's actual role permissions here.
- **Permission granted but menu stays hidden:** Cause: module is disabled in System Settings; Fix: enable the module first if approved.
