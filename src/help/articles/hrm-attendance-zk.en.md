---
id: hrm-attendance-zk
locale: en
section: hrm
routes: ["/hrm/attendance", "/hrm/zk-devices", "/hrm/shifts", "/hrm/holidays", "/hrm/leaves", "/hrm/leave-types"]
roles: [super_admin, admin, hr_manager]
permissions: [hrm.attendance.manage, hrm.shift.manage, hrm.holiday.manage, hrm.leave.manage]
permissionMode: any
modules: [hrm]
flags: []
keywords: ["attendance", "zkteco", "biometric", "shifts", "holidays", "leaves", "حضور", "بصمه", "اجازه"]
title: "Attendance, Biometrics, Shifts & Leaves"
summary: "Monitor attendance punches, ZKTeco biometric devices, shift grace windows, holidays, and leave balances."
related: [hrm-overview-employees, hrm-payroll-reports]
updatedAt: "2026-12-22"
---

## Goal
Keep working days, absences, late flags, and approved leaves accurate before running payroll.

## Before You Start
- Define shifts (default 15-minute grace windows) and leave types before auditing attendance.

## Steps
1. Open **Attendance** to review daily clock-in (earliest punch) and clock-out (latest punch) logs.
2. Check **Biometric Devices** to confirm active sync/pull health.
3. Maintain **Shifts** and official **Holidays**.
4. Review staff requests in **Leaves** and quota rules in **Leave Types**.

## Result & How to Verify
Working days and approved leave totals match the values shown inside **Payroll Preview**.

## Financial/Stock Impact & Rollback
Attendance and leave approvals **directly affect unpaid payroll calculations**. Absences exclude days automatically; late deductions apply via manual daily deduction.

## Common Errors and Solutions
- **Overnight shifts split across two days:** Cause: known calendar-day grouping limitation on ZKTeco punches; Fix: adjust overnight records manually before payroll.
- **Duplicate punches ignored:** Cause: automatic deduplication protects attendance logs; Fix: expected behavior.
- **Leave request blocked for quota:** Cause: exceeds remaining approved days in interval; Fix: review quota rules.
