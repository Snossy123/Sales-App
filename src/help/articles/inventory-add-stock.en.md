---
id: inventory-add-stock
locale: en
section: inventory
routes: ["/inventory/add"]
roles: [super_admin, admin]
permissions: [inventory.stock.add, inventory.stock.receipts.view]
permissionMode: any
modules: []
flags: []
keywords: ["add stock", "receive stock", "receipt", "تسجيل مخزون", "وارد"]
title: "Add Stock Receipt"
summary: "Receive new GPS device shipments into central stock and generate placeholder IMEIs."
related: [inventory-gps, inventory-transfers-returns, inventory-warehouses-settings]
updatedAt: "2026-12-22"
---

## Goal
Record incoming GPS shipments with an auditable stock receipt before distributing units to branches.

## Before You Start
- Confirm target administration, warehouse, model, and exact received quantity.

## Steps
1. Open **Add Stock**.
2. Select administration, warehouse, and model, enter quantity and optional notes, and save.
3. Confirm the new receipt appears in the receipts history table.

## Result & How to Verify
New available units appear immediately in **GPS Inventory** with 17-digit `356...` placeholder IMEIs ready for transfer.

## Financial/Stock Impact & Rollback
**Immediately increases central inventory counts.** Double-check quantity before saving to keep audits accurate.

## Common Errors and Solutions
- **Quantity rejected:** Cause: zero or negative number; Fix: enter a positive integer.
- **Warehouse missing:** Cause: not created or inactive for that administration; Fix: inspect Warehouses settings.
