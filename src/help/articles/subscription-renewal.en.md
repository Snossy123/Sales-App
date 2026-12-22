---
id: subscription-renewal
locale: en
section: contracts
routes: ["/review/subscription-renewals"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_subscription_renewals]
modules: []
flags: []
title: "Subscription Renewals"
summary: "Track and review GPS subscription renewals, including unregistered legacy devices and eligible coupons."
related: [pos-contract, contracts-list-detail, pricing-and-services]
updatedAt: "2026-12-22"
---

## Goal
Keep recurring subscription renewals accurate, link legacy devices cleanly, and prevent duplicate or missed renewals.

## Steps
1. Open **Subscription Renewals** (`/review/subscription-renewals`) to view queued or pending renewal records.
2. Confirm the customer, serial, SIM, username, and target subscription plan.
3. To create a renewal, go to **POS** (`/pos`), pick the customer and device — or use **Register device not in system** for legacy units.
4. Apply any valid, unexpired referral reward coupon that matches the renewal item before checkout.
5. Confirm payment status and verify the renewal appears accurately in the contracts list.

## Common Errors and Solutions
- **Device not listed for renewal:** Use **Register device not in system** and enter serial, physical serial, SIM, and username once rather than opening a fake new contract.
- **Unavailable in offline branch mode:** Subscription renewal queues require cloud connectivity.
- **Coupon rejected:** Verify the coupon has not passed its 30-day expiry and matches the service/renewal type.
