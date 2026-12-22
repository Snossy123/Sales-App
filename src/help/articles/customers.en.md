---
id: customers
locale: en
section: customers
routes: ["/customers", "/customers/add", "/customers/:id/edit"]
roles: [super_admin, admin, sales, collector]
permissions: [customers.view, customers.manage, customers.add, customers.edit]
permissionMode: any
modules: []
flags: []
keywords: ["customers", "add customer", "edit customer", "masked", "pii", "عملاء", "زبون"]
title: "Customers List, Add & Edit"
summary: "Search, add, and update customers while respecting data-masking privacy rules."
related: [customer-detail, distributors, pos-contract, global-search]
updatedAt: "2026-12-22"
---

## Goal
Keep customer records clean and duplicate-free while protecting sensitive contact details based on role permissions.

## Before You Start
- Search first to avoid creating duplicate customer records.
- Customer lists follow organization/administration scope and do not change when switching the header working branch.

## Steps
1. Open **Customers**, search by name/phone/code, or export CSV.
2. Open Add Customer to register required details (use generic placeholders during training).
3. Open Edit on an existing customer to update fields and save.
4. Click any customer name to view all 10 tabs inside **Customer Profile**.

## Result & How to Verify
New or updated customers appear immediately in the Customers list and POS customer picker.

## Financial/Stock Impact & Rollback
Customer edits move no money or stock. Deletion guards prevent deleting any customer with confirmed contracts.

## Common Errors and Solutions
- **Phone, national ID, or address masked:** Cause: privacy protection masks PII (last 4 of national ID, last 3 of phone, hidden address) without sensitive-view permission; Fix: coordinate with an authorized user when verification is required.
- **Cannot delete customer:** Cause: active/confirmed contracts exist; Fix: customers with contract history cannot be deleted.
- **List unchanged after switching branch:** Cause: customer scope is org/administration, not branch; Fix: use search filters.
