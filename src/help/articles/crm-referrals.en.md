---
id: crm-referrals
locale: en
section: crm
routes: ["/crm/referrals", "/crm/referrals/add", "/crm/referrals/list", "/crm/referrals/network", "/crm/referrals/:id"]
roles: [super_admin, admin, crm]
permissions: [crm.referrals.pipeline, crm.referrals.list, crm.referrals.network]
permissionMode: any
modules: [crm]
flags: []
keywords: ["referrals", "pipeline", "kanban", "referral network", "lead", "ترشيحات", "ترشيح"]
title: "CRM Referrals Pipeline, List & Network"
summary: "Track referral leads from initial call through POS conversion, installation, and reward credit."
related: [crm-tasks, crm-activities, crm-call-logs-reports, pricing-promotions, pos-contract]
updatedAt: "2026-12-22"
---

## Goal
Guide every referral lead smoothly from first contact through completed installation and referring-customer reward eligibility.

## Before You Start
- Ensure the Sales/CRM module is enabled and resolve the source to an actual customer before attaching a promotion.

## Steps
1. Browse leads via **Kanban Pipeline**, **List**, or **Network** view.
2. Add a lead with contact details, source, and optional active promotion.
3. On a referral profile, click **Log Call** or **New Contract** (if permitted) to jump to POS pre-filled without altering lead status.
4. Moving a lead to installation-scheduled or installed automatically links/creates the customer record.

## Result & How to Verify
Lead status updates across all views; completing installation issues any linked referral reward once.

## Financial/Stock Impact & Rollback
Moving leads creates no stock or cash impact until a contract is confirmed in POS or installation triggers a promotion reward.

## Common Errors and Solutions
- **Promotion dropdown disabled:** Cause: source is not resolved to a customer; Fix: pick a customer source first.
- **Duplicate customer phone:** Cause: customer already exists; Fix: the system links the existing record automatically.
