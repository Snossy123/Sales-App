---
id: support-my-tasks
locale: en
section: support
routes: ["/support/my-tasks"]
roles: [super_admin, admin, support]
permissions: [support.view_assigned_tasks]
permissionMode: all
modules: []
flags: []
keywords: ["my tasks", "complete installation", "executed at", "technician", "مهامي", "تركيب"]
title: "My Support & Installation Tasks"
summary: "Process assigned field tasks and submit mandatory execution dates to finish installations or support calls."
related: [support-tasks-admin, invoice-review, contract-problems]
updatedAt: "2026-12-22"
---

## Goal
Close assigned installation, uninstall, and support jobs accurately with the real completion date.

## Before You Start
- Confirm physical work is complete and customer device receipt status is verified.

## Steps
1. Open **My Tasks** to see tasks assigned directly to you.
2. Open a task, enter the mandatory **Execution Date**, and add concise technical notes.
3. Confirm customer receipt flag if applicable, then complete the task.

## Result & How to Verify
Task moves to completed, a customer evaluation request spawns automatically, and the contract becomes eligible for review approval.

## Financial/Stock Impact & Rollback
**Completing installation activates/reschedules installments** from the execution date, applies technician commission, and marks linked CRM referrals as installed (awarding promotions once).

## Common Errors and Solutions
- **Execution date required:** Cause: due dates anchor on completion date; Fix: enter the actual execution date.
- **Installment reschedule blocked:** Cause: an installment is already paid; Fix: escalate to review/admin before changing dates.
- **Support task completion did not resume contract:** Cause: support completion does not reactivate problem contracts; Fix: use **إرجاع الحالة** on the contract page.
