---
id: pos-flow
locale: en
section: sales
routes: ["/pos/flow"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.new, sales.pos.services, sales.pos.accessories, sales.pos]
permissionMode: any
modules: []
flags: []
keywords: ["guided pos", "step by step", "pos flow", "تعاقد تجريبي"]
title: "Guided POS Flow"
summary: "Step-by-step checkout flow that always starts clean with no automatic restore and mirrors standard POS validation."
related: [pos-contract, pos-services, sales-accessories]
updatedAt: "2026-12-28"
---

## Goal
Guide staff sequentially through customer selection, item details, payment setup, and confirmation using the exact validation rules of **New Contract (Devices)**.

## Before You Start
- Confirm your active **Working Branch** in the header and prepare real customer/item data.
- This screen always opens clean with no automatic restore of previous form data.

## Steps
1. Follow each guided step to select the transaction type and customer (searching by phone first to prevent duplicates).
2. Fill device, service, or accessory details accurately.
3. Review pricing, discount, down payment, and installment summary with no negative values.
4. Click confirm once to submit the contract (never press Enter instead of the submit button).

## Result & How to Verify
A confirmation message displays the contract number; open **My Contracts**, **All Contracts**, or **Contract Review Queue** to inspect the created record.

## Financial/Stock Impact & Rollback
Final confirmation creates a **real contract, deducts stock, and records financial entries**. Never confirm test/fake data in live databases; roll back via review rejection or audited contract deletion.

## Common Errors and Solutions
- **Cannot advance to the next step:** Cause: missing required field or invalid serial/down payment; Fix: address the highlighted validation message.
- **Pausing a contract:** This screen always opens clean without automatic restore. To pause a contract explicitly, use **Suspend Contract** on the main **New Contract (Devices)** screen (`/pos`), keeping in mind the known notes-loss warning on suspend/resume.
- **Stock looks wrong:** Cause: wrong working branch selected; Fix: check **Working Branch** in the top bar.
- **Broken or unverified discount, payment, or renewal behavior:** Stop immediately and report any negative discount, wallet labeled Cash, zero-down-payment deadlock, or active renewal missing explicit confirmation.
