---
id: hrm-attendance-payroll
locale: en
section: hrm
routes: ["/hrm/attendance", "/hrm/zk-devices", "/hrm/leaves", "/hrm/leave-types", "/hrm/shifts", "/hrm/holidays", "/hrm/allowances", "/hrm/payroll", "/hrm/payroll-groups", "/hrm/reports"]
roles: [super_admin, admin, hr_manager]
permissions: [hrm.attendance.manage, hrm.leave.manage, hrm.shift.manage, hrm.holiday.manage, hrm.allowance.manage, hrm.payroll.manage, hrm.reports.view]
modules: [hrm]
flags: []
title: "Attendance, Biometrics, Leaves & Payroll"
summary: "Manage attendance logs, ZKTeco devices, shifts, leave balances, allowances/advances, payroll previews, and HR reports."
related: [hrm-core, review-operations]
updatedAt: "2026-12-22"
---

## Goal
Calculate working days, leave deductions, allowances, and debt repayments accurately before finalizing payroll runs.

## Steps
1. Monitor **Attendance** (`/hrm/attendance`) and **Biometric Devices** (`/hrm/zk-devices`); earliest punch logs clock-in, latest logs clock-out, with duplicate punches deduplicated.
2. Configure **Shifts** (`/hrm/shifts`) with grace windows (default 15 minutes) and **Holidays** (`/hrm/holidays`).
3. Process **Leaves** (`/hrm/leaves`) and **Leave Types** (`/hrm/leave-types`); remaining quota deducts approved days inside the period.
4. Review **Allowances & Advances** (`/hrm/allowances`) before running payroll.
5. In **Payroll** (`/hrm/payroll`) and **Payroll Groups** (`/hrm/payroll-groups`), preview gross, deductions, absences, and net pay (default cycle: 21st of previous month to 20th of current month) before marking paid.
6. Export summaries from **HRM Reports** (`/hrm/reports`).

## Common Errors and Solutions
- **"Payroll already recorded for this employee this month":** Duplicate monthly payroll entries per employee are blocked.
- **Overnight shifts split across two days:** Known limitation of calendar-day ZKTeco punch grouping; verify overnight entries manually.
- **Advance still deducting:** Active employee debts deduct automatically when payroll is marked `paid` until `remaining_balance` reaches zero (`settled`).
