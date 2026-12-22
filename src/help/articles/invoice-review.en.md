---
id: invoice-review
locale: en
section: review
routes: ["/invoices/review", "/invoices/review/:id"]
roles: [super_admin, admin, reviewer]
permissions: [review.view_queue, review.view_detail]
permissionMode: any
modules: []
flags: []
keywords: ["review", "approve", "reject", "app password", "checklist", "مراجعه", "اعتماد", "رفض"]
title: "Contract Review & Approval"
summary: "Inspect pending contracts, record optional audit checkboxes, and approve or reject with a documented reason."
related: [pos-contract, support-tasks-admin, contract-detail, review-collections]
updatedAt: "2026-12-22"
---

## Goal
Verify customer details, serial/SIM identity, pricing, and installment schedules before approving a contract — or reject with a clear reason.

## Before You Start
- Check whether the installation task must finish before approval under your org policy.
- **Important:** There is NO mandatory approval password prompt in the current UI — only an optional audit checkbox tracking whether the customer's app password was updated.

## Steps
1. Open the **Contract Review Queue**, select a contract, and open its detail screen.
2. Verify customer info, device identity, amounts, and schedule (use **تحويل من كاش لقسط** or **استبدال** if visible and permitted).
3. Optionally tick the audit checkboxes (logged to audit, never blocking approval):
   - **Customer data reviewed (optional documentation)**
   - **Customer app password updated (optional, app account owner only)**
4. Click Approve when ready, or enter a mandatory **Rejection Reason** and click **رفض العقد**.
5. Click **رجوع للقائمة** to return or **Export CSV** for the filtered queue.

## Result & How to Verify
Approved contracts leave the pending queue with checkbox states recorded in the Activity Log. Rejected contracts show the rejection reason banner and release the unit back to stock.

## Financial/Stock Impact & Rollback
**Rejection is unavailable after approval.** Rejecting a pending contract reverses it once and clears the unit serial for reuse. Reversing an **approved** contract requires **Delete Contract & Reverse Transactions** with explicit delete permission and a reason.

## Common Errors and Solutions
- **"Device reserved until support task completes":** Cause: pre-installation approval gate is enabled; Fix: finish the installation task first.
- **Customer PII is masked:** Cause: missing sensitive-data permission; Fix: verify with a user who has sensitive view access.
- **Cannot reject contract:** Cause: already approved or missing rejection reason; Fix: enter a reason for pending contracts, or use audited delete for approved ones.
