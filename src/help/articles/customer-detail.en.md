---
id: customer-detail
locale: en
section: customers
routes: ["/customers/:id"]
roles: [super_admin, admin, sales, collector]
permissions: [customers.view, customers.manage]
permissionMode: any
modules: []
flags: []
keywords: ["customer profile", "tabs", "calls", "contracts", "payments", "installations", "complaints", "warranty", "referrals", "evaluations", "attachments", "public link"]
title: "Customer Profile & 10 Tabs"
summary: "Browse all 10 customer profile tabs, referral rewards, and the read-only public profile link."
related: [customers, contract-detail, pricing-promotions, crm-referrals]
updatedAt: "2026-12-22"
---

## Goal
View a customer's complete 360-degree history across contracts, payments, field work, complaints, rewards, and attachments.

## Before You Start
- Sensitive fields stay masked for staff accounts without sensitive-view access.

## Steps
1. Switch between the 10 tabs on the customer profile:
   - **Profile**: core info, public link, and referral rewards (valid credit, coupons, gifts, and **Mark Delivered**).
   - **Calls**: call log history.
   - **Contracts**: all linked contracts and statuses.
   - **Payments**: down payments, cash, installments, external collections, and payouts.
   - **Installations**: linked installation/uninstall jobs.
   - **Complaints**: contract problem cases.
   - **Warranty**: device warranty records.
   - **Referrals**: referred leads and reward status.
   - **Evaluations**: post-installation feedback records.
   - **Attachments**: uploaded customer files.
2. Copy the stable **Public Profile Link** to share read-only installment and payment progress (national ID masked except last 4 digits).

## Result & How to Verify
Contracts, payments, and rewards match individual Contract Detail records; opening the public link shows read-only progress safely.

## Financial/Stock Impact & Rollback
Browsing and sharing the link are read-only. Marking a reward gift delivered updates delivery state for users with customer-edit permission.

## Common Errors and Solutions
- **Public link failed to load:** Cause: network or permission error; Fix: retry after checking connectivity.
- **Fields appear masked:** Cause: missing sensitive-data access; Fix: official printed contracts still render full info.
- **Reward balance missing:** Cause: referral installation not finished or 30-day window expired; Fix: check the **Referrals** tab.
