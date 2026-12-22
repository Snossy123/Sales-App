---
id: sales-maintenance
locale: en
section: sales
routes: ["/sales/maintenance"]
roles: [super_admin, admin, sales]
permissions: [sales.pos.services, sales.pos]
permissionMode: any
modules: []
flags: []
keywords: ["maintenance", "repair", "service billing", "صيانة", "اصلاح"]
title: "Maintenance Services"
summary: "Bill standalone maintenance and repair work for customer GPS devices with immediate confirmation."
related: [pos-services, device-movements, services-catalog]
updatedAt: "2026-12-22"
---

## Goal
Log maintenance charges accurately and keep customer repair history linked to the device.

## Before You Start
- Confirm the customer device exists and any custody maintenance visit has been checked out.

## Steps
1. Select the customer and device.
2. Choose the maintenance service, enter amount and concise technical notes.
3. Pick payment method and confirm; maintenance invoices confirm immediately.
4. Print the receipt if needed from Payments.

## Result & How to Verify
Invoice and payment appear in Contracts and Payments and link cleanly to the latest maintenance visit when issued from custody.

## Financial/Stock Impact & Rollback
**Creates financial payment/invoice records immediately**. Does not deduct new GPS unit stock or add distributor device commissions.

## Common Errors and Solutions
- **Maintenance fee missing from custody issue:** Cause: visit checkout amount was not saved; Fix: record maintenance exit fee on the custody record first.
- **Amount rejected:** Cause: zero or negative charge; Fix: enter a positive fee amount.
