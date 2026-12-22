---
id: support-tasks-admin
locale: en
section: support
routes: ["/support/tasks"]
roles: [super_admin, admin]
permissions: [support.view_all_tasks, support.assign_tasks]
permissionMode: any
modules: []
flags: []
keywords: ["assign task", "installation", "support admin", "technician", "تركيب", "فني"]
title: "Support & Installation Tasks Admin"
summary: "Monitor all installation, uninstall, and support tasks and assign them to technicians."
related: [support-my-tasks, invoice-review, contract-problems]
updatedAt: "2026-12-22"
---

## Goal
Assign field installation, uninstall, and support work promptly so contract review and installment activation stay on schedule.

## Before You Start
- Confirm target technicians exist as active employee records.

## Steps
1. Open **Support Tasks** and filter by status or branch.
2. Pick a pending task, select the technician, and save assignment.
3. Monitor execution dates and completion status.

## Result & How to Verify
Assigned tasks appear instantly under the technician's **My Tasks** view and unlock contract review once finished.

## Financial/Stock Impact & Rollback
Assigning tasks changes no money or stock. **Completing installation** activates installment due dates, technician commission, and referral promotion rewards if linked.

## Common Errors and Solutions
- **Task cannot be marked complete:** Cause: no technician assigned yet; Fix: assign an employee here first.
- **Contract blocked from approval:** Cause: installation is still pending; Fix: follow up until completed.
