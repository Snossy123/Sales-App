---
id: crm-tasks
locale: en
section: crm
routes: ["/crm/tasks"]
roles: [super_admin, admin, crm]
permissions: [crm.tasks.view]
permissionMode: all
modules: [crm]
flags: [crm_tasks_enabled]
keywords: ["crm tasks", "kanban", "calendar", "overdue tasks", "follow up", "مهام المبيعات"]
title: "CRM Follow-Up Tasks"
summary: "Organize sales follow-ups across pipeline stages (To Do, In Progress, Done), calendar view, and quick filters."
related: [crm-referrals, crm-activities, crm-call-logs-reports]
updatedAt: "2026-12-22"
---

## Goal
Turn referral follow-ups and call outcomes into owned tasks with clear priority and deadlines so no lead falls through the cracks.

## Before You Start
- Confirm follow-up tasks are enabled for your administration and target staff appear as active employees.

## Steps
1. Toggle between **Pipeline** columns (**To Do**, **In Progress**, **Done**) and the monthly **Calendar** view.
2. Narrow priorities with quick filters: **All**, **Today**, **Late**, and **Mine**.
3. Create a task with title, description, assignee, priority, deadline, and optional tags, then save.
4. Move the card to **In Progress** while working it and to **Done** upon completion.
5. Open any task card to adjust notes, owner, or due date.

## Result & How to Verify
Tasks immediately appear in the matching stage and calendar day; marking Done updates team activity completion rates.

## Financial/Stock Impact & Rollback
Internal productivity tool only. Never alters contracts, payments, or stock, and statuses can be moved back anytime.

## Common Errors and Solutions
- **Page or guide hidden:** Cause: follow-up tasks are turned off for your administration, CRM module is off, or you lack task-view access; Fix: ask an admin to verify settings and role access.
- **Task missing from Late or Today filters:** Cause: empty deadline or task already marked Done; Fix: check deadline and stage.
- **Assignee missing from dropdown:** Cause: employee profile is inactive; Fix: verify active status in HRM.
