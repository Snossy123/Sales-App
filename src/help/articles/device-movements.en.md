---
id: device-movements
locale: en
section: inventory
routes: ["/inventory/movements", "/inventory/movements/new", "/inventory/movements/:id"]
roles: [super_admin, admin, sales]
permissions: [device_movements.view, device_movements.create, device_movements.confirm, device_movements.reject, device_movements.cancel, device_movements.transfer_quantity, device_movements.transfer_branch]
permissionMode: any
modules: []
flags: []
keywords: ["device movements", "transfer", "confirm receipt", "reject movement", "حركات الاجهزه"]
title: "Device Movements"
summary: "Initiate DM- transfers between staff/branches requiring recipient confirmation, rejection, or sender cancellation."
related: [inventory-branch, inventory-gps, contract-problems]
updatedAt: "2026-12-22"
---

## Goal
Preserve an auditable chain of custody whenever devices move between warehouses or staff members.

## Before You Start
- Pick a recipient different from yourself and confirm units are not already in transit.

## Steps
1. Open **Device Movements** to review pending, confirmed, rejected, and cancelled vouchers.
2. Create a new movement selecting source warehouse, destination, recipient, and units (creates `DM-`).
3. The **recipient** opens the movement detail page to **Confirm Receipt** or **Reject** with a reason.
4. Senders can cancel pending movements to return units immediately to the source warehouse.

## Result & How to Verify
Confirmed movements transfer units into the destination warehouse; rejected/cancelled movements restore source availability immediately.

## Financial/Stock Impact & Rollback
**Units stay locked as in-transfer while pending** and cannot be sold. Roll back pending items via Cancel (sender) or Reject (recipient).

## Common Errors and Solutions
- **Cannot transfer to yourself:** Cause: sender equals recipient; Fix: select another staff user.
- **Unit missing from POS stock:** Cause: locked in a pending movement; Fix: confirm receipt or cancel the movement.
