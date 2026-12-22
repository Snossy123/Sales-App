---
id: global-search
locale: en
section: system
routes: ["/search"]
roles: [super_admin, admin, sales, reviewer, collector, call_center, crm, accountant, hr_manager, support]
permissions: []
permissionMode: all
modules: []
flags: []
keywords: ["global search", "find", "lookup", "serial search", "بحث", "دور"]
title: "Global Search"
summary: "Quickly locate permitted customers, contracts, devices, and payments with PII masking."
related: [dashboard, customers, contracts-list, inventory-gps]
updatedAt: "2026-12-22"
---

## Goal
Find any permitted ERP record immediately from the header search box or full results screen.

## Before You Start
- Use any partial name, invoice number, serial, SIM, or code.

## Steps
1. Enter your query in the header search box or on `/search`.
2. Arabic/Persian digits normalize automatically to Latin digits.
3. Click any categorized result to open its detail view.
4. To search help guides instead of ERP data, use the search field inside this `?` drawer.

## Result & How to Verify
Categorized results reflect only records permitted by your role, scope, and enabled modules.

## Financial/Stock Impact & Rollback
Read-only search view. Never changes data, money, or inventory.

## Common Errors and Solutions
- **Sensitive fields masked:** Cause: privacy protection without sensitive-view access; Fix: verify via an authorized user when required.
- **Colleague finds a record you cannot:** Cause: scope, role, or disabled-module differences; Fix: check your account access.
- **No results found:** Cause: typo or extra characters; Fix: try a shorter term, invoice number, or serial.
