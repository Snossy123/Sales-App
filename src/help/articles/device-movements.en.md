---
id: device-movements
locale: en
section: inventory
routes: ["/inventory/movements", "/inventory/movements/new", "/inventory/movements/:id"]
roles: [super_admin, admin, sales]
permissions: [device_movements.view, device_movements.create, device_movements.confirm, device_movements.reject, device_movements.cancel, device_movements.transfer_quantity, device_movements.transfer_branch]
modules: []
flags: []
title: "Device Movements, Custody & Maintenance"
summary: "Transfer devices between warehouses/branches with recipient confirmation and track custody/maintenance vouchers."
related: [inventory-serial, installation-support, contract-problems]
updatedAt: "2026-12-22"
---

## Goal
Keep an auditable chain of custody for every device moved between staff, branches, or maintenance benches.

## Steps
1. Open **Device Movements** (`/inventory/movements`) to monitor pending, confirmed, rejected, and cancelled transfers.
2. Start a transfer at `/inventory/movements/new`, selecting source warehouse, destination, recipient, and units (creates `DM-` voucher; units enter `in_transfer`).
3. The **recipient** opens `/inventory/movements/:id` to **Confirm Receipt** or **Reject** with a reason.
4. Senders can cancel pending movements to return units to their original warehouse state.
5. Custody and maintenance workflows issue `CV-` vouchers and retain full visit history per device.

## Common Errors and Solutions
- **Cannot initiate movement to yourself (422):** Choose a different recipient user.
- **Unit unavailable for sale:** Check whether it is locked in a pending `in_transfer` movement.
- **Manual custody issue blocked:** Manual custody issuing requires an active receive voucher first.
