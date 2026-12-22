---
id: crm-call-logs-reports
locale: en
section: reports
routes: ["/crm/call-logs", "/crm/reports", "/crm/reports/leaderboard", "/crm/reports/owner-detail", "/crm/reports/owner-pipeline", "/crm/reports/owners/:userId"]
roles: [super_admin, admin, crm]
permissions: [crm.view_own_call_log, crm.view_all_call_log, crm.reports.referrals, crm.reports.leaderboard, crm.reports.owner_detail, crm.reports.pipeline]
permissionMode: any
modules: [crm]
flags: []
keywords: ["call logs", "crm reports", "leaderboard", "owner performance", "سجل المكالمات", "المتصدرين"]
title: "CRM Call Logs & Performance Reports"
summary: "Log calls, convert outcomes to tasks, and analyze referral conversion, leaderboards, and owner pipelines."
related: [crm-referrals, crm-tasks, ceo-dashboard]
updatedAt: "2026-12-22"
---

## Goal
Keep call outcomes documented and give managers clear conversion and leaderboard metrics per sales owner.

## Before You Start
- Use identical date ranges when cross-checking owner performance vs leaderboard figures.

## Steps
1. Open **Call Logs** to document call outcomes or convert a call directly into a follow-up task.
2. Open **CRM Reports** to inspect conversion rates (`installed / total × 100`).
3. Review **Leaderboard** and **Owner Detail / Pipeline** pages to compare team progress.

## Result & How to Verify
Logged calls appear immediately on the referral profile and inside period reports.

## Financial/Stock Impact & Rollback
Tracking and reporting only. Never modifies contracts, balances, or stock.

## Common Errors and Solutions
- **Only own calls are visible:** Cause: account holds own-call-log permission only; Fix: ask a manager for team-wide call-log access if required.
- **Conversion rate reads 0%:** Cause: no referrals reached installed inside the period; Fix: widen the date range or inspect installation statuses.
