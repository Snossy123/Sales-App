---
id: hrm-payroll-reports
locale: en
section: hrm
routes: ["/hrm/allowances", "/hrm/payroll", "/hrm/payroll-groups", "/hrm/reports"]
roles: [super_admin, admin, hr_manager]
permissions: [hrm.allowance.manage, hrm.payroll.manage, hrm.reports.view]
permissionMode: any
modules: [hrm]
flags: []
keywords: ["payroll", "salary", "payroll groups", "allowances", "advances", "hrm reports", "مرتب", "راتب", "سلفه"]
title: "Allowances, Payroll & HR Reports"
summary: "Manage allowances/deductions, preview the 21st-to-20th payroll cycle, finalize runs, and export HR reports."
related: [hrm-attendance-zk, hrm-overview-employees, review-expenses]
updatedAt: "2026-12-22"
---

## Goal
Preview and finalize accurate monthly payroll runs including allowances, absences, daily deductions, and active employee debts.

## Before You Start
- Finalize attendance, approved leaves, and active allowance/advance entries for the default 21st–20th payroll cycle.

## Steps
1. Open **Allowances & Advances** to review active recurring items.
2. Open **Payroll** or **Payroll Groups** and inspect the **Preview** (gross, deductions, absences, net) before saving.
3. Finalize and mark the run **paid** upon disbursement.
4. Use **HRM Reports** to inspect and export financial summaries.

## Result & How to Verify
Paid runs update employee debt remaining balances until automatically marked settled.

## Financial/Stock Impact & Rollback
**Marking payroll paid permanently deducts scheduled debt repayments.** Always preview before finalizing — employee advances cannot be edited once deducted in payroll.

## Common Errors and Solutions
- **"Payroll already recorded for this employee this month":** Cause: duplicate monthly record blocked; Fix: open the existing payroll record.
- **Unexpected net pay:** Cause: active debt deduction, absence, or daily deduction; Fix: check the breakdown in Payroll Preview.
