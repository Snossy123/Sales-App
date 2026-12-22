---
id: ceo-dashboard
locale: en
section: dashboard
routes: ["/crm/ceo"]
roles: [super_admin, admin, crm]
permissions: [crm.ceo.view]
modules: [crm]
flags: []
title: "Executive (CEO) Dashboard"
summary: "Executive overview separating new device sales, renewals, ownership transfer fees, and service fees."
related: [dashboard, crm-operations, daily-reports-csv]
updatedAt: "2026-12-22"
---

## Goal
Provide leadership with accurate, non-duplicated sales figures by separating new device contracts from renewals, carried transfer balances, and installation/travel fees.

## Steps
1. Choose the reporting period and available scope at the top of the page.
2. Review **Device Sales**, which counts confirmed non-rejected new contracts minus travel fees.
3. Inspect **Renewal Sales**, **Transfer Fees** (fees only, excluding rolled-over debt), and **Fees** (installation and travel) independently.
4. Review conversion and referral performance metrics tied to sales activity.
5. Click **Export CSV** to download metrics alongside their exact calculation definitions.

## Common Errors and Solutions
- **Totals are lower than raw invoice sums:** Rejected and cancelled contracts are excluded, and ownership-transfer debt balances are not double-counted.
- **Page is hidden or blocked:** Requires the CRM module (`crm`) to be enabled and the `crm.ceo.view` permission.
- **Numbers differ from another report:** Verify that both screens use the exact same date range and branch/administration scope.
