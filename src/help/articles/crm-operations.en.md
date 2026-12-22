---
id: crm-operations
locale: en
section: crm
routes: ["/crm/referrals", "/crm/referrals/add", "/crm/referrals/list", "/crm/referrals/network", "/crm/referrals/:id", "/crm/call-logs", "/crm/reports", "/crm/reports/leaderboard", "/crm/reports/owner-detail", "/crm/reports/owner-pipeline", "/crm/reports/owners/:userId"]
roles: [super_admin, admin, crm]
permissions: [crm.referrals.pipeline, crm.referrals.list, crm.referrals.network, crm.view_own_call_log, crm.view_all_call_log, crm.reports.referrals, crm.reports.leaderboard, crm.reports.owner_detail, crm.reports.pipeline]
modules: [crm]
flags: []
title: "CRM Referrals, Call Logs & Reports"
summary: "Manage referral pipelines, link customers, launch POS contracts from leads, log calls, and monitor owner performance."
related: [ceo-dashboard, pricing-and-services, pos-contract, installation-support]
updatedAt: "2026-12-22"
---

## Goal
Track referrals from first contact through installation completion, reward payout eligibility, and team conversion metrics.

## Steps
1. Open the **Referrals Pipeline** (`/crm/referrals`), **List** (`/crm/referrals/list`), or **Network** (`/crm/referrals/network`).
2. Add referrals at `/crm/referrals/add` and optionally attach an active promotion when the source resolves to a customer.
3. From a referral profile (`/crm/referrals/:id`), click **Log Call** or **New Contract** (if permitted) to open `/pos` pre-filled with customer and sales owner without altering referral status.
4. Moving a referral to `installation_scheduled` or `installed` auto-links/creates the `Customer`; completing installation awards any promotion once.
5. Track team KPIs in **Call Logs** (`/crm/call-logs`) and **Reports / Leaderboard / Owner Detail** (`/crm/reports*`).

## Common Errors and Solutions
- **CRM pages hidden:** Confirm the `crm` module is enabled and you hold the exact CRM permission (enforced strictly even for managers).
- **Promotion dropdown disabled:** Referrals must have a resolved customer source to attach a promotion.
- **Conversion formula:** Conversion rate equals `installed / total * 100`.
