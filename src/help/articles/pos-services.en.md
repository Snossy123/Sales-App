---
id: pos-services
locale: en
section: sales
routes: ["/pos/services"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.services, sales.pos]
permissionMode: any
modules: []
flags: []
keywords: ["programming", "sim swap", "service contract", "uninstall", "برمجه", "شريحه"]
title: "Service Contracts & SIM Programming"
summary: "Sell standalone services such as SIM programming or uninstall/reinstall with before/after SIM tracking."
related: [pos-contract, services-catalog, printing-contracts]
updatedAt: "2026-12-22"
---

## Goal
Record service orders cleanly (including **Programming** SIM swaps) and print receipts showing both previous and new SIM numbers.

## Before You Start
- Confirm the customer and their GPS device are registered.
- Prepare the **New SIM** number if performing a programming swap.

## Steps
1. Select the customer and pick their existing device.
2. Select the service item (e.g., **Programming** or uninstall/reinstall).
3. For **Programming**, inspect the **Current SIM** and enter a different mandatory **New SIM**.
4. Apply any valid, unexpired service coupon if eligible.
5. Select payment method and confirm; service invoices confirm immediately without entering contract review.

## Result & How to Verify
The device's SIM updates immediately and the printed service receipt displays **SIM Before** and **SIM After**.

## Financial/Stock Impact & Rollback
Immediately creates payment/receivable records and updates the device SIM. Service-only invoices do not grant distributor device commissions. Reversal requires contract edit or audited delete permission.

## Common Errors and Solutions
- **New SIM rejected:** Cause: matches current SIM or belongs to another unit; Fix: verify and enter a distinct SIM.
- **Customer has no devices listed:** Cause: device is not linked to the customer yet; Fix: link/register the device first.
- **Coupon rejected:** Cause: expired or mismatched service category; Fix: pick an active matching coupon.
