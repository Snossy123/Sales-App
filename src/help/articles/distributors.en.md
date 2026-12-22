---
id: distributors
locale: en
section: customers
routes: ["/distributors", "/distributors/add", "/distributors/:id"]
roles: [super_admin, admin, sales, collector]
permissions: [customers.manage, distributors.view, distributors.add]
modules: []
flags: []
title: "Distributors & Commissions"
summary: "Manage distributor profiles, per-device commission balances, tier upgrade alerts, and balance deductions during collection."
related: [customers, pos-contract, installments-collection]
updatedAt: "2026-12-22"
---

## Goal
Track distributors accurately, credit device-based commissions on confirmed contracts, and keep commission balances consistent during collections.

## Steps
1. Open **Distributors** (`/distributors`) to browse or search active distributors.
2. Add a distributor at `/distributors/add` with contact info and agreed commission terms.
3. Open a **Distributor Profile** (`/distributors/:id`) to inspect confirmed transaction count, commission balance, and linked customers/contracts.
4. Confirming a device contract adds `agreed_amount` per device and notifies when reaching tier thresholds.

## Common Errors and Solutions
- **No commission added on service-only invoice:** Commissions and confirmed counts accrue per device, not service-only invoices.
- **Cannot delete distributor:** Deletion guard blocks removal while linked customers or contracts exist.
- **Balance dropped after collection:** Collection priority consumes `distributor_balance` before cash or transfer amounts.
