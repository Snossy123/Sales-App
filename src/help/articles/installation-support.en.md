---
id: installation-support
locale: en
section: support
routes: ["/support/tasks", "/support/my-tasks"]
roles: [super_admin, admin, support]
permissions: [support.view_assigned_tasks, support.view_all_tasks, support.assign_tasks]
modules: []
flags: []
title: "Installation & Support Tasks"
summary: "Assign and complete installation, uninstall, and support tasks; activate installment schedules and trigger evaluations."
related: [invoice-review, contracts-list-detail, contract-problems, device-movements]
updatedAt: "2026-12-22"
---

## Goal
Coordinate technician field work and safely complete installations, which unlock contract approval, activate installment schedules, and record technician commissions.

## Steps
1. Supervisors open **Support Tasks** (`/support/tasks`) to view all tasks and assign them to technicians.
2. Technicians open **My Tasks** (`/support/my-tasks`) to process only assigned tasks.
3. On completion, enter the mandatory **Execution Date** (`executed_at`), notes, and customer receipt flag if applicable.
4. Click **Complete Task** to activate/reschedule installments, generate the service evaluation request, and calculate technician installation commission.
5. If linked to a CRM referral in `installation_scheduled`, completion moves it to `installed` and awards any active referral promotion once.

## Common Errors and Solutions
- **Cannot complete without execution date:** `executed_at` is required to anchor installment due dates.
- **Installment rescheduling blocked (422):** Rescheduling on completion is disallowed when any installment on the contract is already paid.
- **Completing support task does not resume contract:** On problem cases (`/problems`), completing a support task does not move the contract back to `active`; use **Revert Case** instead.
- **Task stays in progress:** Assign an employee (`employee_id`) before marking a task complete.
