---
id: review-branch-inventory
locale: en
section: review
routes: ["/review/branch-inventory"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_branch_inventory]
permissionMode: all
modules: []
flags: []
keywords: ["branch stock review", "audit inventory", "custody", "مراجعة مخزون"]
title: "Review Branch Inventory"
summary: "Read-only audit screen for branch GPS units across available, reserved, custody, and maintenance states."
related: [inventory-branch, device-movements, invoice-review]
updatedAt: "2026-12-22"
---

## Goal
Let reviewers verify physical branch stock counts and custody units safely without changing inventory records.

## Before You Start
- Select the target branch and keep pending transfers in mind when comparing physical counts.

## Steps
1. Open **Review Branch Inventory** and review bucket totals (available, reserved, custody, maintenance, sold).
2. Search or filter by serial or placeholder IMEI.
3. Cross-check discrepancies against pending **Device Movements** or open custody vouchers.
4. Export CSV if needed for physical stock-take sheets.

## Result & How to Verify
Counts match actual units in the branch including devices reserved pending installation.

## Financial/Stock Impact & Rollback
Read-only audit view. Does not transfer, issue, or mutate any inventory unit.

## Common Errors and Solutions
- **Unit missing from available stock:** Cause: reserved on a pending contract or locked in an unconfirmed transfer; Fix: inspect Device Movements.
- **Customer details masked next to unit:** Cause: sensitive-data permission not assigned; Fix: request access only if operationally required.
