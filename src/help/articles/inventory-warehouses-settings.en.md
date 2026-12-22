---
id: inventory-warehouses-settings
locale: en
section: inventory
routes: ["/inventory/warehouses", "/inventory/settings"]
roles: [super_admin, admin]
permissions: [warehouses.view, inventory.product.view]
permissionMode: any
modules: []
flags: []
keywords: ["warehouses", "product settings", "minimum stock", "low stock", "المخازن", "اعدادات المنتج"]
title: "Warehouses & Product Settings"
summary: "Configure administration/branch warehouses, GPS pricing defaults, and low-stock alert thresholds."
related: [inventory-gps, inventory-add-stock, pricing-catalog]
updatedAt: "2026-12-22"
---

## Goal
Ensure every branch has a linked warehouse and accurate GPS pricing and minimum-stock thresholds.

## Before You Start
- Updating requires warehouse-edit or product-edit permissions (view-only is safe).

## Steps
1. Open **Warehouses** to verify central and branch warehouses are active and properly linked.
2. Open **Product Settings** to manage default cash/installment prices, installation fees, and min-stock thresholds.
3. Save changes and confirm updates reflect in **Pricing Catalog** and Dashboard alerts.

## Result & How to Verify
New warehouses appear in receipt/transfer forms; Dashboard low-stock alerts react to updated thresholds.

## Financial/Stock Impact & Rollback
Product price changes affect **new contracts only**. Warehouses holding stock or historical records cannot be deleted.

## Common Errors and Solutions
- **Branch missing from transfer screen:** Cause: branch lacks an active warehouse; Fix: create or sync hubs on the Warehouses page.
- **Low-stock alert too noisy:** Cause: threshold too high for branch volume; Fix: tune minimum stock under Product Settings.
