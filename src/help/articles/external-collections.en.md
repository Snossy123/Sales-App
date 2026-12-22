---
id: external-collections
locale: en
section: installments
routes: ["/call-center/collections"]
roles: [super_admin, admin, call_center]
permissions: [external_collections.collect]
permissionMode: all
modules: []
flags: []
keywords: ["external collections", "call center", "wallet", "instapay", "التحصيلات الخارجية"]
title: "External Collections (Call Center)"
summary: "Log customer wallet, InstaPay, or bank transfer payments collected by the call center team."
related: [installments-collection, collection-accounts, review-collections]
updatedAt: "2026-12-22"
---

## Goal
Let call center staff record verified transfer payments accurately against the right active transfer account.

## Before You Start
- Confirm transfer proof, sender number, exact amount, and an active transfer account below its monthly limit.

## Steps
1. Open **External Collections** and locate the customer or contract.
2. Select the installment, enter amount, transfer method, transfer account, and sender reference.
3. Confirm no open reconciliation hold or active action lock exists.
4. Submit the entry and keep the voucher reference for review.

## Result & How to Verify
The payment shows in **Review Collections** and **Payments**, and the selected transfer account total updates immediately.

## Financial/Stock Impact & Rollback
**Creates a real payment voucher and increments the transfer account cap.** Mistakes must be undone via **Reverse Payment** by an authorized user.

## Common Errors and Solutions
- **Transfer account missing:** Cause: auto-disabled after hitting monthly limit or manually paused; Fix: select another active account or alert an admin.
- **Blocked by reconciliation:** Cause: open settlement hold; Fix: close reconciliation before collecting.
