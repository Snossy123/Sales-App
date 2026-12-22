---
id: subscription-renewal
locale: en
section: contracts
routes: ["/review/subscription-renewals"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_subscription_renewals]
permissionMode: all
modules: []
flags: []
keywords: ["renewal", "renew subscription", "legacy device", "تجديد", "اشتراك"]
title: "Subscription Renewals"
summary: "Review GPS subscription renewals, register legacy devices, and apply eligible reward coupons."
related: [pos-contract, contract-detail, pricing-promotions]
updatedAt: "2026-12-22"
---

## Goal
Keep recurring subscription renewals accurate without creating duplicate new-device contracts.

## Before You Start
- Requires cloud connectivity (unavailable in offline branch mode).
- Prepare serial, physical serial, SIM, and username if registering a legacy device.

## Steps
1. Open **Subscription Renewals** and inspect pending or due renewals.
2. Verify customer, serial, SIM, username, and subscription plan.
3. To create a renewal, open **POS** and pick the customer and device — or click **Register device not in system** for legacy units.
4. Apply any valid unexpired referral reward coupon matching the renewal item.
5. Confirm payment status and verify the renewal record.

## Result & How to Verify
The renewal appears separately under **All Contracts** and under **Renewal Sales** on the CEO Dashboard.

## Financial/Stock Impact & Rollback
Renewals do not deduct new GPS unit stock; they record renewal revenue/payments only. Reverse via review rejection (if pending) or audited contract deletion.

## Common Errors and Solutions
- **Device missing during renewal:** Cause: legacy unit not yet in system; Fix: use **Register device not in system** instead of opening a new device contract.
- **Unavailable offline:** Cause: cloud-only module; Fix: reconnect to the cloud server.
- **Coupon rejected:** Cause: passed 30-day expiry or mismatched item type; Fix: inspect rewards on the Customer Profile.
