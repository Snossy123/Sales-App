---
id: printing-receipt
locale: en
section: printing
routes: ["/payments/:id/receipt"]
roles: [super_admin, admin, collector, reviewer, sales]
permissions: [payments.view]
modules: []
flags: []
title: "Payment Receipt Printing (POS-80)"
summary: "Print thermal 80mm collection receipts cleanly with print-background and printer troubleshooting guidance."
related: [payments-reversal, installments-collection, printing-contracts]
updatedAt: "2026-12-22"
---

## Goal
Output crisp thermal receipts on 80mm POS printers without any navigation chrome or help buttons appearing on paper.

## Steps
1. Verify the displayed receipt details (customer, contract reference, paid amount, method, and timestamp).
2. Click **Print Receipt** (or open with `?print=1` for automatic print triggering).
3. In the browser print dialog, choose **Receipt 80mm** paper size and enable **Print backgrounds**.
4. Click **Back** to return to Payments; the `?` button hides automatically during printing.

## Common Errors and Solutions
- **Receipt prints faint or missing borders:** Enable **Print backgrounds** in the print dialog.
- **Printer paused or stuck:** Open OS printer settings, click **Resume**, and retry.
- **Content clipped horizontally:** Confirm paper size is set to **Receipt 80mm** instead of A4.
