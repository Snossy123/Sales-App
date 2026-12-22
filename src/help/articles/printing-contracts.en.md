---
id: printing-contracts
locale: en
section: printing
routes: ["/invoices/:id/contract-print", "/invoices/:id/service-contract", "/invoices/:id/service-contract/:lineId", "/invoices/:id/warranty-card", "/contract-templates", "/contract-templates/:key/preview"]
roles: [super_admin, admin, reviewer, sales]
permissions: [sales.invoices.view, review.view_contracts, contract_templates.view]
modules: []
flags: []
title: "Contract Printing, Warranty Cards & Templates"
summary: "Preview and print sales/installment contracts, service sheets, warranty cards, and manage contract templates."
related: [ownership-transfer, printing-receipt, contracts-list-detail]
updatedAt: "2026-12-22"
---

## Goal
Produce clean, print-ready legal documents matching contract terms, device identifiers, and installment schedules with app chrome automatically hidden.

## Steps
1. From a contract detail view, open **Contract Print** (`/invoices/:id/contract-print`), **Service Contract** (`/invoices/:id/service-contract`), or **Warranty Card** (`/invoices/:id/warranty-card`).
2. Verify serial, username, SIM, vehicle details, and installment due dates.
3. Click **Print**; sidebars, headers, and the `?` help button hide automatically during printing (`print:hidden`).
4. Users with `contract_templates.view` can inspect templates at `/contract-templates`.

## Common Errors and Solutions
- **Full customer info shows in print even though lists mask it:** Official printed contracts include complete customer details while list/search views mask PII without `customers.view_sensitive`.
- **Paid date column is blank on service contract:** The paid column displays a date only after an installment is fully paid.
- **Printed due dates mismatch:** Both print views and installment tabs share the exact same end-of-month schedule calculation.
