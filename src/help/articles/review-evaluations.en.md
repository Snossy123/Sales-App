---
id: review-evaluations
locale: en
section: review
routes: ["/review/evaluation-queue", "/review/evaluation-queue/:id", "/review/evaluation-questions"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_evaluation_queue, review.manage_evaluation_questions]
permissionMode: any
modules: []
flags: []
keywords: ["evaluation", "quality", "survey", "questions", "تقييم"]
title: "Customer Evaluations & Questions"
summary: "Record post-installation service quality feedback and manage evaluation question sets."
related: [support-tasks-admin, support-my-tasks, customer-detail]
updatedAt: "2026-12-22"
---

## Goal
Track customer satisfaction and technician quality after every completed installation task.

## Before You Start
- Confirm the installation task has been marked complete — evaluation requests generate automatically upon completion.

## Steps
1. Open the **Evaluation Queue** to view pending and finished requests.
2. Open a record, enter the customer's answers and general notes, then save.
3. Users with question management access can maintain prompts under **Evaluation Questions**.

## Result & How to Verify
The record marks complete and displays inside the **Evaluations** tab on the Customer Profile.

## Financial/Stock Impact & Rollback
Quality-tracking only. Does not affect payments, installments, or inventory.

## Common Errors and Solutions
- **No evaluation entry for a recent contract:** Cause: technician has not completed installation yet; Fix: check Support Tasks status.
- **Cannot edit question list:** Cause: missing evaluation-question management permission; Fix: ask an admin for access.
