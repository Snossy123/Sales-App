---
id: services-catalog
locale: en
section: sales
routes: ["/services", "/services/add", "/services/:id/edit"]
roles: [super_admin, admin]
permissions: [services.view]
permissionMode: all
modules: []
flags: []
keywords: ["services", "add service", "edit service", "الخدمات", "اضافة خدمة"]
title: "Services Management"
summary: "Browse, add, and edit reusable services offered across POS and the pricing catalog."
related: [pos-services, pricing-catalog, printing-contracts]
updatedAt: "2026-12-22"
---

## Goal
Keep service names, codes, and pricing standardized across sales and service contracts.

## Before You Start
- Confirm you hold view permission (plus explicit add/edit/delete permissions for changes).

## Steps
1. Review active services, codes, names, and prices in the list.
2. Open Add Service to define a unique code, Arabic/English names, and price.
3. Open Edit on any existing row to update pricing or status and save.
4. Verify the service appears inside **Pricing Catalog** and **Service Contracts**.

## Result & How to Verify
New or updated services immediately display in the catalog and service checkout screens.

## Financial/Stock Impact & Rollback
Price edits apply only to **new orders**; existing confirmed contracts keep their recorded prices.

## Common Errors and Solutions
- **Add/edit/delete controls hidden:** Cause: service actions are gated individually; Fix: request the specific service permission from an admin.
- **Duplicate service code:** Cause: code already exists; Fix: enter a unique code.
