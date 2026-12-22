---
id: pos-contract
locale: en
section: sales
routes: ["/pos", "/pos/services", "/pos/flow"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.new, sales.pos.services, sales.pos.accessories, sales.pos]
modules: []
flags: []
title: "POS & Contract Creation"
summary: "Create new GPS contracts, subscription renewals, service contracts, SIM programming, or cash/installment sales."
related: [invoice-review, ownership-transfer, subscription-renewal, inventory-serial, printing-contracts]
updatedAt: "2026-12-22"
---

## Goal
Create accurate device, renewal, or service contracts with real-time validation for serials, SIM numbers, down payments, and installment schedules.

## Steps
1. Verify your active **Working Branch** in the header, then select (or add) the customer and optional distributor/sales rep.
2. Add line items (inventory device, subscription renewal, service, or ownership transfer).
3. For a new device contract, enter the **Serial**, **SIM number**, **Username**, vehicle type, and plate or chassis number (use generic examples when testing).
4. On **Service Contracts** (`/pos/services`), selecting **Programming** requires choosing the customer's device and entering a **New SIM** different from the current SIM so both appear on the receipt.
5. Choose cash or installment payment: enter the down payment and installment count within `max_installment_months`; monthly due dates follow end-of-month no-overflow rules.
6. Apply any eligible active coupon for matching renewals or services, review totals, and confirm checkout.
7. Clicking **Clear Data** asks for confirmation before clearing the form; saved drafts remain accessible from the banner/shortcut.

## Common Errors and Solutions
- **"Serial number is used in another contract":** That serial or SIM belongs to an active confirmed contract. Check existing contracts or reject/cancel the conflicting contract first.
- **Invalid down payment or installment amount:** Negative down payments, zero/negative installments, down payments ≥ net device price, or counts above the configured limit are blocked.
- **Device missing during renewal:** Use **Register device not in system**, enter serial, physical serial, SIM, and username once, then finish the renewal.
- **Contract stays pending after save:** When review is enabled, device contracts enter **Pending Review** and may require installation completion before approval.
