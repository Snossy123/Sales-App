---
id: printing-receipt
locale: en
section: printing
routes: ["/payments/:id/receipt"]
roles: [super_admin, admin, collector, reviewer, sales]
permissions: [payments.view]
permissionMode: all
modules: []
flags: []
keywords: ["print receipt", "thermal", "pos-80", "printer", "ايصال", "ريسيت", "طباعه"]
title: "Payment Receipt Print (POS-80)"
summary: "Print crisp 80mm thermal payment receipts with Print backgrounds and printer recovery tips."
related: [payments-reversal, installments-collection, printing-contracts]
updatedAt: "2026-12-22"
---

## Goal
Output clean 80mm thermal receipts with no UI buttons or `?` help trigger appearing on paper.

## Before You Start
- Ensure the thermal printer is powered on and not paused in OS printer settings.

## Steps
1. Verify customer, contract reference, paid amount, payment method, and date.
2. Click **طباعة الإيصال** (also auto-triggers when opened with `?print=1`).
3. Choose **Receipt 80mm** paper size and enable **Print backgrounds**.
4. Click **رجوع** to return to Payments.

## Result & How to Verify
Receipt prints completely within 80mm width with clear borders and matching amount.

## Financial/Stock Impact & Rollback
Reprinting is strictly read-only. Never duplicates payments or changes balances.

## Common Errors and Solutions
- **Receipt looks faint or lacks borders:** Cause: Print backgrounds disabled; Fix: enable **Print backgrounds**.
- **Printer unresponsive/paused:** Cause: OS spooler paused; Fix: open printer settings and click **Resume**.
- **Edges clipped:** Cause: A4 paper selected; Fix: switch to **Receipt 80mm**.
