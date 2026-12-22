---
id: inventory-accessories
locale: en
section: inventory
routes: ["/inventory/accessories", "/inventory/accessory-packages", "/inventory/accessory-stock"]
roles: [super_admin, admin]
permissions: [accessories.view, accessory_packages.view, accessory_stock.view]
permissionMode: any
modules: []
flags: []
keywords: ["accessories catalog", "accessory packages", "accessory stock", "اكسسوارات", "باكدج"]
title: "Accessories Catalog, Packages & Stock"
summary: "Define accessory items, bundle packages, and manage branch accessory inventory."
related: [sales-accessories, pos-contract, inventory-gps]
updatedAt: "2026-12-22"
---

## Goal
Keep accessory items, bundles, and branch stock counts synchronized with direct sales and POS.

## Before You Start
- Define individual items in the catalog before bundling them or recording stock.

## Steps
1. Open **Accessories Catalog** to add or update items and prices.
2. Open **Accessory Packages** to bundle multiple items together.
3. Open **Accessory Stock** to receive, distribute, or return branch quantities.

## Result & How to Verify
Updated accessories, bundles, and stock counts appear immediately in **Accessory Sales** and **Pricing Catalog**.

## Financial/Stock Impact & Rollback
Stock receipts, distributions, and returns **adjust balances immediately**. Price changes apply to future sales only.

## Common Errors and Solutions
- **Item missing while building a package:** Cause: not created in catalog yet; Fix: add it in Accessories Catalog first.
- **Package fails to sell:** Cause: one component is out of stock in the active branch; Fix: distribute that component.
