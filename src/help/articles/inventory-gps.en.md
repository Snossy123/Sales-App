---
id: inventory-gps
locale: en
section: inventory
routes: ["/inventory"]
roles: [super_admin, admin, sales]
permissions: [inventory.gps.view]
permissionMode: all
modules: []
flags: []
keywords: ["gps inventory", "stock overview", "placeholder imei", "356", "csv", "مخزون"]
title: "GPS Inventory Overview"
summary: "Monitor GPS unit counts across administrations and branches, including placeholder 356... IMEIs."
related: [inventory-branch, inventory-add-stock, inventory-transfers-returns, device-movements]
updatedAt: "2026-12-22"
---

## Goal
Verify exact available, reserved, sold, and custody unit counts across visible warehouses before selling or distributing stock.

## Before You Start
- Keep your data scope (org, administration, or branch) in mind when comparing counts.

## Steps
1. Open **GPS Inventory** and check available, sold, reserved, and custody totals.
2. Search by serial or placeholder IMEI, or filter by branch/status.
3. Click **Export CSV** for filtered inventory sheets.
4. Jump to **Stock Transfers** or **Branch Inventory** for operational actions.

## Result & How to Verify
Available count matches the **Available GPS Stock** KPI on the Dashboard for the same scope.

## Financial/Stock Impact & Rollback
Read-only monitoring and export view. Does not alter stock or balances.

## Common Errors and Solutions
- **Units display `356...` numbers:** Cause: placeholder 17-digit inventory IMEIs assigned until real serials are entered at sale or exchange; Fix: normal behavior.
- **Shelf count exceeds available count:** Cause: units reserved on pending contracts or stuck in pending transfer; Fix: inspect Device Movements.
