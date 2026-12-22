---
id: inventory-serial
locale: en
section: inventory
routes: ["/inventory", "/inventory/branch", "/inventory/add", "/inventory/transfers", "/inventory/returns", "/inventory/warehouses", "/inventory/settings", "/inventory/accessories", "/inventory/accessory-packages", "/inventory/accessory-stock"]
roles: [super_admin, admin, sales]
permissions: [inventory.gps.view, inventory.branch.view, inventory.stock.add, stock.distribute.view, stock.return.view, warehouses.view, inventory.product.view, accessories.view, accessory_packages.view, accessory_stock.view]
modules: []
flags: []
title: "Inventory, Serials, Warehouses & Accessories"
summary: "Manage central and branch GPS inventory, stock placeholder IMEIs, distributions/returns, warehouses, and accessories."
related: [device-movements, pos-contract, contract-problems, branches-and-switching]
updatedAt: "2026-12-22"
---

## Goal
Keep GPS units and accessories accurately tracked across central and branch warehouses with strict serial integrity.

## Steps
1. Open **GPS Inventory** (`/inventory`) or **Branch Inventory** (`/inventory/branch`) to inspect available, sold, reserved, and custody buckets.
2. Receive new stock at `/inventory/add`; receipts generate units with placeholder 17-digit `356...` IMEIs until real serials are assigned at sale or exchange.
3. Distribute stock to branches via `/inventory/transfers` and return stock via `/inventory/returns` (`TRF-` vouchers).
4. Configure warehouses at `/inventory/warehouses` and minimum-stock thresholds at `/inventory/settings`.
5. Manage accessory catalogs, packages, and branch quantities via `/inventory/accessories*`.
6. Use **Export CSV** to export filtered inventory lists.

## Common Errors and Solutions
- **Units show `356...` numbers instead of real serials:** These are placeholder inventory IMEIs replaced when sold or exchanged.
- **Sale or exchange fails for lack of stock:** Confirm available units without real serials exist in the active **branch warehouse**.
- **Low-stock alert on Dashboard:** Check minimum thresholds in Product Settings or distribute more units from central stock.
