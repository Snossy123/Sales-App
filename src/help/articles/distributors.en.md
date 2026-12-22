---
id: distributors
locale: en
section: customers
routes: ["/distributors", "/distributors/add", "/distributors/:id"]
roles: [super_admin, admin, sales, collector]
permissions: [distributors.view, customers.manage, distributors.add]
permissionMode: any
modules: []
flags: []
keywords: ["distributor", "commission", "tier upgrade", "موزع", "عموله"]
title: "Distributors & Commissions"
summary: "Manage distributor profiles, device-based commission balances, and tier upgrade alerts."
related: [customers, pos-contract, installments-collection]
updatedAt: "2026-12-22"
---

## Goal
Track distributor networks and automatically accrue per-device commissions on confirmed contracts.

## Before You Start
- Confirm agreed per-device commission terms before adding a new distributor.

## Steps
1. Open **Distributors** to search or browse records.
2. Add a distributor with contact info and agreed commission rate.
3. Open a distributor profile to inspect confirmed transaction counts, **commission balance**, and linked customers/contracts.
4. Confirming a device contract credits agreed commission per unit and sends a tier upgrade notification at thresholds.

## Result & How to Verify
Device counts and commission balance update immediately on the distributor profile when a device contract confirms.

## Financial/Stock Impact & Rollback
Installment collection consumes **distributor balance before cash or transfers**. Deletion guards block removing distributors with linked customers or contracts.

## Common Errors and Solutions
- **No commission for service-only invoice:** Cause: commissions apply only to devices; Fix: inspect contract line types.
- **Balance decreased after collection:** Cause: collection priority draws from distributor balance first; Fix: review Payments history.
- **Cannot delete distributor:** Cause: linked customers/contracts exist; Fix: keep inactive instead of deleting.
