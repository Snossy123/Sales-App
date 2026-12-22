---
id: inventory-transfers-returns
locale: en
section: inventory
routes: ["/inventory/transfers", "/inventory/returns"]
roles: [super_admin, admin]
permissions: [stock.distribute.view, stock.distribute, stock.return.view, stock.return]
permissionMode: any
modules: []
flags: []
keywords: ["distribute stock", "return stock", "transfer", "trf", "توزيع المخزون", "استرجاع مخزون"]
title: "Stock Distribution & Returns"
summary: "Transfer GPS units between central stock and branch warehouses with numbered TRF- vouchers."
related: [inventory-gps, inventory-branch, device-movements]
updatedAt: "2026-12-22"
---

## Goal
Move available GPS units between central storage and branches with full voucher traceability (`TRF-`).

## Before You Start
- Verify units are available (not reserved on contracts or stuck in transfer).

## Steps
1. Open **Stock Transfers** to send units from central stock to a branch warehouse.
2. Open **Stock Returns** to pull surplus units back to central storage.
3. Confirm the source, destination, quantity/units, and submit.
4. Keep the generated `TRF-` voucher number for reconciliation.

## Result & How to Verify
Source count drops and destination count rises immediately; verify updated totals in **Branch Inventory**.

## Financial/Stock Impact & Rollback
**Moves stock between warehouses immediately.** Correct mistakes via a reversing return/distribution voucher to preserve audit history.

## Common Errors and Solutions
- **Not enough available units:** Cause: stock reserved or in transit; Fix: check central or branch inventory availability first.
- **Destination branch missing:** Cause: branch has no linked warehouse; Fix: configure it under Warehouses.
