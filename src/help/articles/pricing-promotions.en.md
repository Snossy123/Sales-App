---
id: pricing-promotions
locale: en
section: sales
routes: ["/pricing/promotions"]
roles: [super_admin, admin, sales]
permissions: [promotions.view]
permissionMode: all
modules: []
flags: []
keywords: ["promotions", "referral reward", "coupon", "gift", "offers", "عروض", "مكافاه"]
title: "Promotions & Referral Rewards"
summary: "Manage referral-based reward promotions (cash/installment credit, free service, or gift) and 30-day validity rules."
related: [pricing-catalog, crm-referrals, customer-detail]
updatedAt: "2026-12-22"
---

## Goal
Track active referral reward offers granted to referring customers after installation instead of applying direct invoice discounts.

## Before You Start
- Confirm the referral source resolves to a registered customer before attaching a promotion.

## Steps
1. Browse active and paused promotions and inspect each reward type (cash credit, free service/renewal, or gift).
2. Verify target installation counts and the 30-day validity window.
3. Users with add/edit permission can create or update offers and save changes.
4. Confirm active offers appear in the top summary bar across staff screens.

## Result & How to Verify
After a linked referral reaches installed status, the reward or coupon appears on the referring customer's profile and can settle an eligible installment or service line.

## Financial/Stock Impact & Rollback
Does not alter historical invoices or stock. Legacy flat/percentage discount promotions remain paused for historical reference only.

## Common Errors and Solutions
- **Promotion does not discount checkout total:** Cause: current promotions issue post-installation referral rewards; Fix: link the offer on the referral record.
- **Coupon or gift rejected:** Cause: passed 30-day expiry or mismatched item; Fix: check reward validity on the Customer Profile.
- **Create/edit buttons missing:** Cause: view-only access; Fix: request promotion management permission from an admin.
