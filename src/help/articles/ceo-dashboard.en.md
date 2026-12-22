---
id: ceo-dashboard
locale: en
section: dashboard
routes: ["/crm/ceo"]
roles: [super_admin, admin, crm]
permissions: [crm.ceo.view]
permissionMode: all
modules: [crm]
flags: []
keywords: ["executive", "ceo", "renewals", "transfer fees", "device sales", "المدير", "تنفيذي"]
title: "Executive (CEO) Dashboard"
summary: "Executive overview separating new device sales, renewals, transfer fees, and service fees."
related: [dashboard, crm-call-logs-reports, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Give leadership accurate, non-duplicated sales totals by separating new device contracts from renewals, rolled-over transfer debt, and installation/travel fees.

## Before You Start
- Confirm the Sales/CRM module is enabled for your organization and you hold CEO dashboard access.
- Decide the exact date range before exporting CSV.

## Steps
1. Choose the reporting period and available scope at the top.
2. Inspect **Device Sales** (confirmed non-rejected new contracts minus travel fees).
3. Compare **Renewal Sales**, **Transfer Fees** (fees only, excluding rolled-over debt), and **Fees** (installation and travel) independently.
4. Review conversion and referral performance indicators.
5. Click **Export CSV** to download values alongside exact metric definitions.

## Result & How to Verify
Each revenue stream displays without double-counting transferred debt. Verify CSV columns match the on-screen definitions and totals.

## Financial/Stock Impact & Rollback
Read-only reporting screen. Does not alter balances, invoices, or inventory; no rollback required.

## Common Errors and Solutions
- **Totals look lower than raw invoice sums:** Cause: rejected/cancelled contracts and transferred principal debt are excluded; Fix: compare matching categories.
- **Screen hidden or blocked:** Cause: CRM module disabled or missing CEO view permission; Fix: ask an admin to verify module/role settings.
- **CSV differs from another report:** Cause: mismatched period/scope filters; Fix: align date ranges before exporting.
