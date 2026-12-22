---
id: global-search
locale: en
section: system
routes: ["/search"]
roles: [super_admin, admin, sales, reviewer, collector, call_center, crm, accountant, hr_manager, support]
permissions: []
modules: []
flags: []
title: "Global Search"
summary: "Quickly locate customers, contracts, devices, and payments across authorized records with PII masking."
related: [dashboard, customers, contracts-list-detail, inventory-serial]
updatedAt: "2026-12-22"
---

## Goal
Find permitted ERP records immediately from the header search bar or the full `/search` results page.

## Steps
1. Type a customer name, invoice number, serial, or phone snippet in the header search box (or visit `/search`).
2. Arabic/Persian numerals are normalized automatically for consistent matching.
3. Select any categorized result to open its detail screen.
4. To search help guides instead of ERP records, use the instant search input inside this `?` drawer.

## Common Errors and Solutions
- **Sensitive fields are masked:** Phone, national ID, and address remain masked without `customers.view_sensitive`, `customers.edit`, or `customers.manage`.
- **A colleague sees a record you cannot:** Search results strictly respect your data scope and role permissions.
- **No matches found:** Double-check spelling/serial format and verify the relevant module is enabled.
