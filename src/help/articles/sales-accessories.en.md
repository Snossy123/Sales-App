---
id: sales-accessories
locale: en
section: sales
routes: ["/sales/accessories"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.accessories, sales.pos]
permissionMode: any
modules: []
flags: []
keywords: ["accessory sale", "accessories", "bundle", "اكسسوارات", "بيع"]
title: "Direct Accessory Sales"
summary: "Complete standalone accessory and package sales with immediate stock deduction."
related: [inventory-accessories, pos-contract, payments-reversal]
updatedAt: "2026-12-22"
---

## Goal
Sell accessories or accessory bundles quickly without going through device contract review queues.

## Before You Start
- Confirm the active **Working Branch** and verify sufficient accessory quantity exists.

## Steps
1. Select the customer (if applicable).
2. Add individual accessories or packages and set quantities.
3. Review totals, choose the payment method (and transfer account if needed).
4. Confirm checkout; accessory invoices confirm immediately.

## Result & How to Verify
Invoice and payment records appear immediately and branch accessory stock drops by the sold quantity.

## Financial/Stock Impact & Rollback
**Immediately deducts accessory stock and posts payment records**. Undo only via audited refund/contract deletion with proper permission.

## Common Errors and Solutions
- **Insufficient quantity:** Cause: low branch accessory stock; Fix: replenish stock or verify the selected branch.
- **Item missing from picker:** Cause: not defined in catalog yet; Fix: add it under Accessory Catalog first.
- **Not listed in Review Queue:** Cause: accessory sales auto-confirm without review; Fix: view in All Contracts or Payments.
