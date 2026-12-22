---
id: inventory-branch
locale: en
section: inventory
routes: ["/inventory/branch"]
roles: [super_admin, admin, sales]
permissions: [inventory.branch.view, inventory.branch.add, inventory.branch.edit, inventory.branch.delete, inventory.branch.receive.view, inventory.branch.receive.add, inventory.branch.issue.view, inventory.branch.issue.add, inventory.branch.maintenance]
permissionMode: any
modules: []
flags: []
keywords: ["branch inventory", "custody", "maintenance visit", "receive voucher", "مخزون الفرع", "عهده"]
title: "Branch Inventory, Custody & Maintenance"
summary: "Manage active branch stock, receive/issue custody vouchers, and maintenance visit history."
related: [inventory-gps, device-movements, sales-maintenance, pos-contract]
updatedAt: "2026-12-22"
---

## Goal
Keep accurate custody and availability status for every unit sitting inside the active branch warehouse.

## Before You Start
- Verify your active **Working Branch** in the header.
- Manual custody issuing requires a prior receive voucher.

## Steps
1. Open **Branch Inventory** and filter by status (available, reserved, custody, maintenance).
2. Receive customer devices by creating a `CV-` voucher linked to customer/staff.
3. Log maintenance check-in and check-out (exit fee + notes); previous visits are preserved automatically.
4. Issuing a custody device to a customer with a fee > 0 automatically creates a linked service invoice.

## Result & How to Verify
Unit status and `CV-` voucher update immediately and link cleanly to visit history and billing invoices.

## Financial/Stock Impact & Rollback
**Custody operations immediately change unit availability and holder records.** Issuing maintenance with a positive fee creates a real service invoice and payment record.

## Common Errors and Solutions
- **Manual custody issue blocked:** Cause: missing active receive voucher; Fix: record a receive voucher first.
- **Action buttons hidden:** Cause: branch inventory permissions are granular per action; Fix: request the specific key from an admin.
- **POS says out of stock despite shelf units:** Cause: units are in custody/maintenance instead of available; Fix: distribute available stock.
