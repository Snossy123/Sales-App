---
id: review-collections
locale: en
section: review
routes: ["/review/collections", "/review/collections/:id"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_collections]
permissionMode: all
modules: []
flags: []
keywords: ["review collections", "confirm collection", "no answer", "مراجعة التحصيلات"]
title: "Review Collections"
summary: "Audit collected installments and confirm matching payment references before daily reconciliation."
related: [installments-collection, daily-reconciliation, payments-reversal]
updatedAt: "2026-12-22"
---

## Goal
Verify amounts, payment methods, and transfer references recorded by collectors before closing the financial day.

## Before You Start
- Confirm you hold collection review permission (plus confirmation permission to mark entries verified).

## Steps
1. Open **Review Collections** and filter by date, collector, branch, or status.
2. Open a record to compare amount, method, and transfer reference.
3. Verify wallet/InstaPay/bank transfers against real receipts.
4. Click **Confirm Collection Review** once matched.

## Result & How to Verify
The entry updates to confirmed and logs a verification item in the contract's collection history.

## Financial/Stock Impact & Rollback
Audit confirmation only — creates no duplicate payment and moves no money. Fix wrong amounts via **Reverse Payment** on the Payments page.

## Common Errors and Solutions
- **Contracts missing from this queue:** Cause: follow-ups logged only as "No Answer" or "No Answer Appointments" do not require review confirmation; Fix: view them in Collection Follow-up.
- **Amount differs from bank/wallet statement:** Cause: typo or partial transfer; Fix: do not confirm — request reversal and re-entry.
