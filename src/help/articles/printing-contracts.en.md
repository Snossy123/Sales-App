---
id: printing-contracts
locale: en
section: printing
routes: ["/invoices/:id/contract-print", "/invoices/:id/service-contract", "/invoices/:id/service-contract/:lineId", "/invoices/:id/warranty-card", "/contract-templates", "/contract-templates/:key/preview"]
roles: [super_admin, admin, reviewer, sales]
permissions: [sales.invoices.view, review.view_contracts, contract_templates.view]
permissionMode: any
modules: []
flags: []
keywords: ["contract print", "service contract", "warranty card", "templates", "طباعه", "ضمان"]
title: "Contract Printing, Warranty Cards & Templates"
summary: "Print clean contracts, service sheets, and warranty cards and preview official contract templates."
related: [ownership-transfer, printing-receipt, contract-detail]
updatedAt: "2026-12-22"
---

## Goal
Produce print-ready official contracts matching serials, vehicle details, and installment schedules without app chrome or the `?` button.

## Before You Start
- Confirm serial, username, SIM, vehicle details, and schedule accuracy on the contract first.

## Steps
1. Open the required document from Contract Detail (**Contract Print**, **Service Contract**, or **Warranty Card**).
2. Inspect preview values and due dates.
3. Click **Print**; sidebars, header, and `?` button automatically hide in print.
4. Authorized users can preview templates under **Contract Templates**.

## Result & How to Verify
Printed output contains no UI chrome and matches the Contract Detail **Installments** tab dates.

## Financial/Stock Impact & Rollback
Read-only print/preview views. Never modify money, contracts, or stock.

## Common Errors and Solutions
- **Full customer info shows in print though masked in lists:** Cause: official contracts render complete info while lists mask PII; Fix: expected behavior.
- **Paid date column blank on service sheet:** Cause: populates only when an installment is fully paid; Fix: check partial payments on the contract.
- **Tables clipped on print:** Cause: wrong paper size/margins; Fix: select A4 with default margins in print dialog.
