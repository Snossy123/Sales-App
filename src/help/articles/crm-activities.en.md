---
id: crm-activities
locale: en
section: crm
routes: ["/crm/activities"]
roles: [super_admin, admin, crm]
permissions: [crm.activities.view]
modules: [crm]
flags: [crm_activities_enabled]
title: "CRM Activities"
summary: "Review aggregated calls, meetings, and tasks (visible when enabled for your administration)."
related: [crm-operations, crm-tasks]
updatedAt: "2026-12-22"
---

## Goal
Monitor sales activity execution across calls, meetings, and tasks in one chronological feed.

## Steps
1. Open **CRM Activities** (`/crm/activities`) and filter by type, owner, or date range.
2. Review outcomes and record concise, non-sensitive follow-up notes.
3. Activity completion rate is computed as `done_activities / (calls + meetings + tasks) * 100`.

## Common Errors and Solutions
- **Page or article is hidden:** `crm_activities_enabled` may be turned off for your administration or the `crm` module is disabled.
- **Access denied:** Requires the `crm.activities.view` permission.
