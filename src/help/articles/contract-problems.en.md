---
id: contract-problems
locale: en
section: contracts
routes: ["/problems"]
roles: [super_admin, admin, reviewer, collector]
permissions: [contract_cases.manage]
modules: []
flags: []
title: "Contract Cases: Exchange, Return, Cancel & Support"
summary: "Handle contract exceptions atomically across stock, installments, and refunds, with safe revert support."
related: [contracts-list-detail, installation-support, inventory-serial, installments-collection]
updatedAt: "2026-12-22"
---

## Goal
Resolve post-sale contract issues safely without corrupting inventory serials, customer balances, or installment ledgers.

## Steps
1. Open **Contract Cases** (`/problems`) or create a case from a contract page; the contract becomes `in_problem` and installments suspend automatically.
2. **Support:** Creates a support task that must be assigned to an employee before completion (does not resume the contract automatically).
3. **Exchange:** Enter the new real serial (and optional physical serial); an available branch unit is deducted, ownership/SIM/username move over, and the old unit returns to `available/new` (`good`) or `custody_maintenance` (`faulty` with voucher `CV-`).
4. **Return:** Compares total paid (down payment + cash + paid installments, excluding installation and travel fees) vs device debt; surplus creates a refund payout, while deficit can be settled immediately, deferred, or by installment plan.
5. **Cancel:** Allowed only before installation completes; refunds confirmed payments and returns the unit with its serial cleared.
6. **Revert Case:** Restores the contract to `active`, resumes installments, and restores old serials/ownership when no payout or return-debt collection prevents reversal.

## Common Errors and Solutions
- **Cancel blocked after installation (422):** Use a **Return** case instead, or audited contract deletion if you hold `sales.invoices.delete`.
- **"Serial is already registered on another device":** Pick a fresh available branch stock unit without an existing real serial.
- **"Username is used by another device":** The transferred username conflicts with another record.
- **Exchange rejected due to empty stock:** Replenish available units in the branch warehouse first.
- **Exchanged contract still shows unpaid:** Remaining installments resume after exchange; `payment_status` reflects the real unpaid balance.
