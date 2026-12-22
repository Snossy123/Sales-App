---
id: crm-tasks
locale: en
section: crm
routes: ["/crm/tasks"]
roles: [super_admin, admin, crm]
permissions: [crm.tasks.view]
modules: [crm]
flags: [crm_tasks_enabled]
title: "CRM Tasks"
summary: "Track follow-up tasks converted from calls and referral leads (visible when enabled for your administration)."
related: [crm-operations, crm-activities]
updatedAt: "2026-12-22"
---

## Goal
Turn lead follow-ups and call outcomes into scheduled, trackable tasks for the sales team.

## Steps
1. Open **CRM Tasks** (`/crm/tasks`) and filter by status, owner, or due date.
2. Create a task linked to a lead or convert a call log entry directly into a task.
3. Mark tasks complete once done so team completion metrics stay accurate.

## Common Errors and Solutions
- **Page or article is hidden:** `crm_tasks_enabled` may be disabled for your administration or the `crm` module is off.
- **Access denied:** Requires the `crm.tasks.view` permission.
