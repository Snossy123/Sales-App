---
id: admin-activity-log
locale: en
section: admin
routes: ["/admin/activity-log"]
roles: [super_admin, admin]
permissions: [audit.view]
permissionMode: all
modules: []
flags: []
keywords: ["audit log", "activity log", "history", "csv", "تدقيق", "لوج"]
title: "Audit Activity Log"
summary: "Trace sensitive actions across 5 audit channels with server-side KPI totals and full filtered CSV export."
related: [admin-trash, payments-reversal, admin-roles]
updatedAt: "2026-12-22"
---

## Goal
Provide non-repudiable visibility into who changed critical records, when, and with what attributes.

## Before You Start
- Narrow by channel, actor, or date range for quick investigation.

## Steps
1. Open **Activity Log** and apply channel, user, or date filters.
2. Check total, today, last 7 days, and active-user KPIs (computed server-side over the full filtered scope).
3. Inspect any row to view recorded event properties.
4. Click **Export CSV** to download the entire filtered dataset, not just the current page.

## Result & How to Verify
Key events (contract created, approved/rejected, payment reversed, customer deleted, settings changed) display accurately under their channel.

## Financial/Stock Impact & Rollback
Read-only immutable audit screen. Makes no financial or stock modifications.

## Common Errors and Solutions
- **Old logs stay retained despite retention setting:** Cause: automatic purge scheduling is not active; Fix: archive periodically via CSV if needed.
- **Record from another org missing:** Cause: strict tenant isolation; Fix: verify you are signed into the correct organization.
