---
id: crm-activities
locale: en
section: crm
routes: ["/crm/activities"]
roles: [super_admin, admin, crm]
permissions: [crm.activities.view]
permissionMode: all
modules: [crm]
flags: [crm_activities_enabled]
keywords: ["crm activities", "activities board", "calls", "installations", "tasks", "انشطة المبيعات"]
title: "CRM Activities Board"
summary: "Unified monitoring board for calls, installations, and tasks filtered by employee, referral, status, date, and mobile."
related: [crm-referrals, crm-tasks, crm-call-logs-reports]
updatedAt: "2026-12-22"
---

## Goal
Give sales leads one chronological view across calls, installation status, and follow-up tasks.

## Before You Start
- Confirm the activities board is enabled for your administration and pick the date range to inspect.

## Steps
1. Use the filter panel to pick **Employee**, **Referral Lead**, **Status**, **From/To dates**, or **Mobile**.
2. Apply filters to load unified calls, installations, and tasks tables.
3. Read status pills (**Pending**, **Assigned**, **In Progress**, **Completed**, **Done**, **Open**, or **Cancelled**).
4. Follow row links directly to the referral profile or task detail when action is needed.

## Result & How to Verify
Tables refresh to match active filters and accurately track completed vs open activities.

## Financial/Stock Impact & Rollback
Read-only monitoring board. Never changes money, contracts, or inventory.

## Common Errors and Solutions
- **Page or guide hidden:** Cause: activities board disabled for your administration, CRM module off, or missing activity-view permission; Fix: contact an admin.
- **Board looks empty:** Cause: narrow date range or leftover employee/phone filter; Fix: broaden dates and clear filters.
- **Installation stuck at Pending:** Cause: no technician assigned yet; Fix: assign under Support Tasks Admin.
