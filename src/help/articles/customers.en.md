---
id: customers
locale: en
section: customers
routes: ["/customers", "/customers/add", "/customers/:id", "/customers/:id/edit"]
roles: [super_admin, admin, sales, collector]
permissions: [customers.manage, customers.view, customers.add, customers.edit]
modules: []
flags: []
title: "Customers & Public Profile"
summary: "Create and edit customers, understand PII masking, track devices/rewards/contracts, and share read-only profile links."
related: [distributors, pos-contract, global-search]
updatedAt: "2026-12-22"
---

## Goal
Maintain a unified customer record spanning devices, contracts, installments, referral rewards, and secure read-only sharing.

## Steps
1. Open **Customers** (`/customers`) and search by name, phone, or code (scoped to organization or administration, independent of the header working branch).
2. Add new records at `/customers/add` and verify contact details to prevent duplicates.
3. Open a **Customer Profile** (`/customers/:id`) to view devices, contracts, installments, reward balance, coupons, and gifts (with **Mark Delivered** when permitted).
4. Share the stable **Public Profile Link** so customers can check progress and recent payments (national ID masked except last 4 digits).
5. Use **Export CSV** to export the filtered list.

## Common Errors and Solutions
- **Phone, national ID, or address is masked:** PII is masked (last 4 of national ID, last 3 of phone, hidden address) unless you hold `customers.view_sensitive`, `customers.edit`, or `customers.manage`.
- **Cannot delete customer:** The deletion guard blocks deleting customers with confirmed contracts.
- **Public profile link failed to load:** Check network connectivity and customer view permission; an inline error is shown on fetch failure.
