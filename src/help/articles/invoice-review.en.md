---
id: invoice-review
locale: en
section: review
routes: ["/invoices/review", "/invoices/review/:id"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_queue, review.view_detail]
modules: []
flags: []
title: "Contract Review & Approval"
summary: "Verify pending contracts before or after installation, then approve or reject with a documented reason."
related: [pos-contract, installation-support, contracts-list-detail, review-operations]
updatedAt: "2026-12-22"
---

## Goal
Validate customer info, serial/SIM identity, pricing, down payments, and installment terms before finalizing a contract.

## Steps
1. Open the **Contract Review Queue** (`/invoices/review`) and filter or search for pending contracts.
2. Open a contract (`/invoices/review/:id`) to inspect customer details, device identifiers, amounts, and attachments.
3. Verify the installation task status if your organization blocks approval before installation.
4. Click **Approve** when accurate, or **Reject** with a clear reason.
5. Click **Export CSV** when needed to export the currently filtered review queue.

## Common Errors and Solutions
- **"Device is reserved until installation" (422):** The support technician must complete the installation task before review approval is allowed.
- **Customer PII appears masked:** Phone, national ID, and address remain masked unless you have `customers.view_sensitive`, `customers.edit`, or `customers.manage`.
- **Effect of rejection:** The contract is reversed and the unit returns to inventory once with its serial cleared for reuse.
