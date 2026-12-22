---
id: pricing-catalog
locale: en
section: sales
routes: ["/pricing/catalog"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.catalog, sales.pos]
permissionMode: any
modules: []
flags: []
keywords: ["price list", "catalog", "cash price", "installment price", "devices", "services", "accessories", "الاسعار"]
title: "Pricing Catalog"
summary: "Browse approved cash and installment prices across All, Devices, Services, and Accessories tabs."
related: [pos-contract, pricing-promotions, services-catalog]
updatedAt: "2026-12-22"
---

## Goal
Verify official cash and installment pricing before quoting customers or creating POS orders.

## Before You Start
- Confirm you are browsing the right organization catalog.

## Steps
1. Use the search box to find an item by name.
2. Switch between the tabs: **All**, **Devices**, **Services**, and **Accessories**.
3. Compare cash price, installment price, and installation fee details before opening POS.
4. Clear filters to return to the full catalog view.

## Result & How to Verify
Displayed prices match the values auto-populated inside POS when selecting the same item.

## Financial/Stock Impact & Rollback
Read-only reference screen. Does not change prices, contracts, or stock levels.

## Common Errors and Solutions
- **Devices tab appears empty:** Cause: GPS product pricing is not configured yet; Fix: ask an admin to check Product Settings.
- **Search returns nothing:** Cause: active tab excludes the item category; Fix: switch to the **All** tab and retry.
- **Expecting promotion discounts here:** Cause: active promotions reward referring customers rather than altering catalog prices; Fix: check Promotions.
