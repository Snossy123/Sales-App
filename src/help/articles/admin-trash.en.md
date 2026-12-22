---
id: admin-trash
locale: en
section: admin
routes: ["/admin/trash"]
roles: [super_admin, admin]
permissions: [trash.view]
permissionMode: all
modules: []
flags: []
keywords: ["trash", "restore", "soft delete", "permanent delete", "سله المهملات", "استعاده"]
title: "Trash & Safe Restore"
summary: "Browse the latest 50 soft-deleted items per registered type and safely restore eligible records."
related: [admin-activity-log, contract-detail]
updatedAt: "2026-12-22"
---

## Goal
Recover accidentally deleted records while blocking unsafe restores of cancelled contracts whose stock was already returned.

## Before You Start
- Check **Activity Log** to confirm why a record was removed before restoring it.

## Steps
1. Open **Trash** and pick the record type (latest 50 deleted items per type).
2. Click **Restore** on eligible entries if you hold restore permission.

<!-- requires: trash.force_delete -->
3. **Permanent Delete (authorized users only):** Click permanent delete and type the confirmation word to purge forever.
<!-- /requires -->

## Result & How to Verify
Restored records return to their module lists and log a restore event in the Activity Log.

## Financial/Stock Impact & Rollback
Restoring a suspended contract keeps installments paused while an open case exists.
<!-- requires: trash.force_delete -->
**Permanent deletion is irreversible.**
<!-- /requires -->

## Common Errors and Solutions
- **Cannot restore cancelled contract:** Cause: transactions and stock were already reversed; Fix: create a new contract if genuinely needed.
- **Message saying permanent delete requires special permission:** Cause: restricted exclusively to explicit super-admin grants; Fix: leave soft-deleted or contact system admin.
