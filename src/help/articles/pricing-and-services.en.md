---
id: pricing-and-services
locale: en
section: sales
routes: ["/pricing/catalog", "/pricing/promotions", "/sales/accessories", "/sales/maintenance", "/services", "/services/add", "/services/:id/edit"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.catalog, sales.pos, promotions.view, sales.pos.accessories, sales.pos.services, services.view, services.add, services.edit]
modules: []
flags: []
title: "Pricing, Promotions, Services & Accessories"
summary: "Manage price catalogs, referral reward promotions, direct accessory sales, maintenance, and service items."
related: [pos-contract, inventory-serial, crm-operations]
updatedAt: "2026-12-22"
---

## Goal
Keep device and service pricing consistent, run referral-based reward promotions, and complete fast accessory or maintenance sales.

## Steps
1. Open **Pricing Catalog** (`/pricing/catalog`) to verify approved cash and installment pricing before quoting.
2. Manage active referral rewards in **Promotions** (`/pricing/promotions`) — cash/installment credit, free service, or gift issued to the referring customer after installation.
3. Use **Accessory Sales** (`/sales/accessories`) for direct accessory checkouts.
4. Use **Maintenance Services** (`/sales/maintenance`) for standalone service invoices; service and accessory sales confirm immediately without entering the contract review queue.
5. Manage reusable service definitions under **Services** (`/services`) if you hold the required service permissions.

## Common Errors and Solutions
- **Promotion does not discount the invoice:** Active promotions reward the referring customer after the referral reaches `installed` (valid for 30 days) rather than discounting checkout directly.
- **Coupon or gift rejected:** Confirm it has not expired and matches the selected service or renewal type.
- **Add/edit service buttons are missing:** Service management uses dedicated permissions (`services.view`, `services.add`, `services.edit`, `services.delete`).
