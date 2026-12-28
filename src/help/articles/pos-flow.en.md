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
summary: "Step-by-step checkout flow mirroring the exact validation rules of standard POS."
related: [pos-contract, pos-services, sales-accessories]
updatedAt: "2026-12-22"
---

## Goal
Guide staff sequentially through customer selection, item details, payment setup, and confirmation.

## Before You Start
- Confirm your active **Working Branch** in the header and prepare real customer/item data.

## Steps
1. Follow each guided step to select the transaction type and customer.
2. Fill device, service, or accessory details.
3. Review pricing, down payment, and installment summary.
4. Click confirm to submit the contract using standard POS validation.

## Result & How to Verify
A confirmation message displays the contract number; open **All Contracts** or **Contract Review Queue** to inspect the created record.

## Financial/Stock Impact & Rollback
Final confirmation creates a **real contract, deducts stock, and records financial entries**. Never confirm test/fake data in live databases; roll back via review rejection or audited contract deletion.

## Common Errors and Solutions
- **Cannot advance to the next step:** Cause: missing required field or invalid serial/down payment; Fix: address the highlighted validation message.
- **No autosaved drafts:** This screen always opens clean with no automatic draft restore. If you need to pause a contract and return later, use the explicit **تعليق التعاقد (Suspend Contract)** button inside the main POS screen (`/pos`).
- **Stock looks wrong:** Cause: wrong working branch selected; Fix: check the header BranchSwitcher.
