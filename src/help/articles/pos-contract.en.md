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
keywords: ["new contract", "checkout", "sell device", "serial", "down payment", "suspend contract", "suspended contracts", "wallet", "instapay", "clear data", "my contracts", "pos", "بيع", "تعاقد جديد"]
title: "POS — New GPS Contract"
summary: "Single source of truth for the New Contract (Devices) screen: customer, source, serial, fees, discount, payment, summary, explicit suspend, and review."
related: [pos-services, invoice-review, ownership-transfer, subscription-renewal, inventory-branch]
updatedAt: "2026-12-28"
---

## Goal
Create an accurate GPS device contract on the **New Contract (Devices)** screen on the first try, strictly enforcing business rules and stopping any broken or unverified behavior instead of teaching it as normal.

## Before You Start
- Confirm the active **Working Branch** in the header (branch counters are indicative only and do not guarantee a specific serial is available).
- Prepare customer details (full name, valid mobile and owner, 14-digit national ID, address), real contract source (branch/sales rep/distributor), digits-only serial, SIM, vehicle details, and payment/transfer reference if non-cash.
- **Core rules:** There are NO automatic drafts (every new sale starts clean; explicit **Suspend Contract** is the only option). Promotions are referral rewards, not contract discounts. Non-cash methods are never labeled Cash. No contract is Active before approval and payment conditions. Pressing Enter must not submit. Double-clicking must not create duplicate contracts.
- **Current screen controls:** **New Contract (Devices)**, **Service Contract**, **Sell Accessory**, **Start Tour**, **My Contracts**, **Suspended Contracts**, **Suspend Contract**, **Clear Data** (requires confirmation), **Complete Contract**.

## Steps
1. Open the **New Contract (Devices)** tab and verify the active **Working Branch** in the header.
2. Search for the **Customer** by name or phone first to avoid duplicates; if missing, click **Add Customer** and return without losing form data.
3. If an incomplete-data warning appears, click **Complete Data Now** and update the same customer record without creating duplicates or losing contract/referrer data.
4. Choose the real **Contract Source** (**Branch**, **Sales Rep**, or **Distributor**) and select the corresponding party. Do not leave an incorrect default sales rep.
5. Verify **Branch** and **Contract Date**; only change the date with a valid business reason and permission.
6. Set **Device Count**, then for each device choose/scan an available **Serial** (digits only) and complete SIM and vehicle/installation fields.
7. Review **Installation Fee** and **Transport Fee** (outside contract total), enabling only agreed charges and checking the summary updates identically.
8. Enter **General Discount** or **Device Discount** if applicable and ensure no negative values or inconsistent summary appear.
9. Pick payment term (**Cash** or **Installment**); on the current screen, installment mode asks for **Down Payment** and **Installment Amount** and auto-calculates **Installment Count**. For **Wallet / InstaPay / Bank Transfer**, pick the active receiving account and enter the sender reference number.
10. Review the **Contract Summary** line by line with the customer: customer, source, branch, date, serials, fees, discount, total, due now, and remaining/installments.
11. Click **Complete Contract** once and wait (never press Enter instead or double-click).
12. Record the contract number, verify its status (pending review or approved), and open the right print link or **My Contracts** to confirm no duplicate exists and payment labeling is accurate.

## Result & How to Verify
Exactly one contract with a clear number, valid customer/source/branch/serial, matching total/down-payment/remaining amounts, consistent review and payment status, and no duplicate in **My Contracts**. Never tell the customer it is Active before approval and payment conditions are met.

## Financial/Stock Impact & Rollback
Confirming **immediately deducts stock**, records the amount due at checkout, credits distributor commissions, creates an installation task, and posts accounting entries. Before approval, roll back via **Reject Contract** with a mandatory reason and visible stock/refund handling; after approval, reversal requires audited deletion with special permission and reason. Wrong customer fixes during review must use the authorized transfer path with a reason, never manual delete-and-recreate.

## Common Errors and Solutions
- **Incomplete customer data:** Click **Complete Data Now** and fill mobile/owner/14-digit national ID/address on the same customer record. Verification note: in-place referral customer completion requires live verification.
- **Customer not found:** Search by phone and name first, then click **Add Customer** and return to the contract.
- **Missing contract source/party:** Pick the real source and party and verify attribution before submitting.
- **Serial unavailable/not found:** Do not bypass; verify working branch and unit state (sold/custody/maintenance/transfer) or notify inventory.
- **Device count mismatch:** Add/remove lines so count matches unique serials, then recheck **Contract Summary**.
- **Wallet/transfer missing account or reference:** Pick the active receiving account and enter the transfer reference. Guardrail: if Wallet/InstaPay/Transfer prints or displays as Cash, stop and report it.
- **Discount exceeds value / negative installment:** Stop immediately and fix the discount; discounts >= 100% must be rejected clearly. Any negative number after a valid discount is a bug.
- **Zero-down-payment installment or renewal:** Safety stop — do not teach as normal due to historical review/payment deadlock. First-payment rules must be finalized and tested before publishing.
- **Summary total mismatch:** Recheck fees, discount, down payment, installment amount, and calculated count before submitting.
- **Submit button disabled:** Read the first missing-field warning; never press Enter or retry blindly.
- **Clicked submit twice:** Wait for the result and check **My Contracts** before retrying.
- **Suspended contract missing or notes lost:** Check **Suspended Contracts** under the same user and browser. Known bug warning: contract notes are NOT currently persisted in the suspend snapshot and are lost on resume; copy notes externally before suspending until fixed and tested.
- **Pending review or cancelled contract:** Do not mark Pending Review as Active, and do not show a refunded/cancelled contract as Unpaid.
- **Wrong customer selected:** Never delete and recreate manually; use the authorized customer-correction flow with a mandatory reason.
- **Active subscription renewal / pricing & date rule:** Safety stop — renewal pricing/date rule (today vs expiry, 825 fixed vs 25%) is not finalized by the client yet, and active extension requires explicit confirmation plus live verification against duplicate serials.
