---
id: collection-assignments
locale: en
section: installments
routes: ["/installments/assignments"]
roles: [super_admin, admin]
permissions: [installments.assign]
permissionMode: all
modules: []
flags: []
keywords: ["assignments", "assign collector", "unassigned", "توزيع التحصيل", "اسناد"]
title: "Collection Assignments"
summary: "Assign overdue and upcoming installment contracts to collectors by branch and status."
related: [installments-collection, external-collections]
updatedAt: "2026-12-22"
---

## Goal
Ensure every overdue or due installment contract has a clear responsible collector without duplicate outreach.

## Before You Start
- Confirm target collectors are active and scoped to the right branch.

## Steps
1. Open **Collection Assignments** and review branch counts (All, Overdue, Due Soon, Upcoming).
2. Filter by **Collector** (All, Unassigned, or a specific collector) and **Installment Status**.
3. Select contracts to assign, pick the target collector, and save.
4. Recheck the **Unassigned** filter to confirm zero neglected overdue items remain.

## Result & How to Verify
Contracts move under the selected collector immediately and the Unassigned count drops.

## Financial/Stock Impact & Rollback
Operational routing only — moves no money and alters no due dates. Assignments can be changed at any time.

## Common Errors and Solutions
- **Collector missing from dropdown:** Cause: user lacks collector role or branch access; Fix: check Users & Branches.
- **Items remain Unassigned:** Cause: assignment not saved yet; Fix: click save and refresh the list.
