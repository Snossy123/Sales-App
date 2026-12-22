---
id: contract-problems
locale: en
section: contracts
routes: ["/problems"]
roles: [super_admin, admin, reviewer, collector]
permissions: [contract_cases.manage]
permissionMode: all
modules: []
flags: []
keywords: ["exchange", "return", "cancel", "swap", "replace", "revert", "problem", "استبدال", "استرجاع", "الغاء"]
title: "Contract Cases: Exchange, Return, Cancel & Support"
summary: "Manage support, serial exchange, return debt/refund settlement, pre-install cancellation, and case reversal."
related: [contract-detail, inventory-branch, device-movements, support-tasks-admin]
updatedAt: "2026-12-22"
---

## Goal
Handle post-sale exceptions atomically across stock serials, installments, and customer refunds without leaving inconsistent balances.

## Before You Start
- Check whether installation finished (cancellation is allowed only before installation; use Return afterward).
- For exchanges, verify an available branch unit without a real serial exists.

## Steps
1. Open **Contract Cases** (or start a case from the contract's **Problems** tab); the contract pauses as **In Problem**.
2. **Support:** Creates a support task that must be assigned before completion.
3. **Exchange:** Enter the new real serial (and optional physical serial); a branch unit is deducted, ownership/SIM/username move over, and the old unit returns as good stock or faulty maintenance custody.
4. **Return:** Compares total paid (down payment + cash + paid installments, excluding install/travel fees) vs device debt; surplus generates a refund payout, deficit settles immediately, deferred, or by installment.
5. **Cancel:** Pre-installation only; refunds confirmed payments and clears the returned unit's serial.
6. **Revert Case:** Restores active status, resumes installments, and recovers old serials/ownership when no payout or return-debt collection blocks reversal.

## Result & How to Verify
Check the contract badge (Exchanged, Returned, Cancelled, or Active after revert), branch inventory, and installment schedule.

## Financial/Stock Impact & Rollback
**Each case atomically updates inventory, installments, and vouchers.** Reverting is blocked once a refund payout completes or a new return-debt installment is collected.

## Common Errors and Solutions
- **Cancel blocked after installation:** Cause: device is already installed; Fix: open a **Return** case or use audited delete if authorized.
- **"Serial already registered on another device":** Cause: serial exists on another unit; Fix: use an unassigned available unit.
- **"Username used by another device":** Cause: username conflict; Fix: resolve the duplicate username first.
- **Exchange fails with empty stock:** Cause: no blank available units in branch warehouse; Fix: replenish branch stock first.
- **Exchanged contract still shows unpaid:** Cause: remaining installments resume after exchange; Fix: continue normal collection.
