---
id: pos-contract
locale: en
section: sales
routes: ["/pos"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.new, sales.pos]
permissionMode: any
modules: []
flags: []
keywords: ["new contract", "checkout", "sell device", "serial", "down payment", "pos", "بيع", "تعاقد جديد"]
title: "POS — New GPS Contract"
summary: "Create a new GPS device contract (cash or installment), renewal, or ownership transfer with serial and schedule validation."
related: [pos-services, invoice-review, ownership-transfer, subscription-renewal, inventory-branch]
updatedAt: "2026-12-22"
---

## Goal
Create an accurate GPS contract on the first try with strict checks on serials, SIM numbers, down payments, and installment due dates.

## Before You Start
- Confirm the active **Working Branch** in the header (units deduct from this branch warehouse).
- Verify an available GPS unit exists in branch stock and prepare customer, serial, SIM, and username details (generic placeholders only in training).

## Steps
1. Select or create the customer and optional distributor/sales rep.
2. Add items (new device, renewal, or ownership transfer); for transfers check the **مراجعة واعتماد نقل الملكية** step.
3. Enter **Serial**, **SIM**, **Username**, vehicle type, and plate or chassis number.
4. For renewing a legacy device missing from the system, click **Register device not in system** and enter serial, physical serial, SIM, and username once.
5. Choose cash or installment, enter down payment and installment count within the max allowed months, and pick the payment method (plus transfer account if applicable).
6. Review totals and monthly due dates (no end-of-month overflow), then confirm; **Clear Data** asks for confirmation before clearing the draft.

## Result & How to Verify
A new contract number is created and stock decreases by one unit. Confirm it appears in **Contract Review Queue** (as Pending Review when enabled) or open Contract Detail to verify schedule and print.

## Financial/Stock Impact & Rollback
Confirming **immediately deducts stock**, records down payment/cash vouchers, credits distributor commissions, opens an installation task, and posts accounting entries. Before approval, roll back via **Reject Contract**; after approval, reversal requires **Delete Contract & Reverse Transactions** with explicit delete permission and reason.

## Common Errors and Solutions
- **"Serial number is used in another contract":** Cause: serial or SIM is bound to an active confirmed contract; Fix: reject/cancel the conflicting contract or verify the serial.
- **Down payment or installment rejected:** Cause: negative value, down payment ≥ net device price, or months above max limit; Fix: adjust values within allowed bounds.
- **Pausing a contract:** Click **تعليق التعاقد (Suspend Contract)** to confirm saving it in your browser and clear the screen. Opening POS always starts clean; suspended contracts stay in **التعاقدات المعلّقة** until you explicitly resume and complete them or delete them.
- **Contract cannot be approved immediately:** Cause: installation task must finish first; Fix: complete installation via Support Tasks.
