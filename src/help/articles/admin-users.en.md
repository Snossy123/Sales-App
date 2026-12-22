---
id: admin-users
locale: en
section: admin
routes: ["/admin/users"]
roles: [super_admin, admin]
permissions: [users.manage]
permissionMode: all
modules: []
flags: []
keywords: ["users", "invite", "password invite", "create employee", "مستخدمين", "يوزر"]
title: "Users & Password Invites"
summary: "Create staff accounts via invite-only password links, optionally link employee records, and set data scopes."
related: [admin-roles, departments-branches, admin-activity-log]
updatedAt: "2026-12-22"
---

## Goal
Manage staff login accounts securely without admins handling user passwords directly.

## Before You Start
- Decide the exact role and branch/administration scope before creating the account.
- Pick a primary branch if opting to create a linked HRM employee record.

## Steps
1. Open **Users** and click Add User.
2. Enter name, email, role, and data scope (optionally enable Create Employee with a primary branch).
3. Save and send the generated **Password Invite** link so the user sets their own password.
4. Edit existing accounts to deactivate departing staff or resend password invites.

## Result & How to Verify
The account lists with the assigned role and scope; after setting a password, the user can log in and see only permitted screens.

## Financial/Stock Impact & Rollback
Account creation does not affect money or stock. Deactivate departing users instead of deleting them to preserve audit attribution.

## Common Errors and Solutions
- **Password field rejected on create/update:** Cause: security policy forbids admin-set passwords; Fix: use **Send Password Invite**.
- **Employee creation failed:** Cause: no primary branch selected; Fix: assign a primary branch before saving.
- **User logs in and sees almost no screens:** Cause: role has zero assigned permissions; Fix: check **Roles & Permissions**.
