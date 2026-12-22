---
id: hrm-overview-employees
locale: en
section: hrm
routes: ["/hrm", "/hrm/employees", "/hrm/employees/:id", "/hrm/jobs", "/hrm/sales-targets", "/hrm/settings"]
roles: [super_admin, admin, hr_manager]
permissions: [hrm.dashboard.view, hr.employees.manage, hrm.jobs.manage, hrm.sales_target.manage, hrm.settings.manage]
permissionMode: any
modules: [hrm]
flags: []
keywords: ["hrm", "hr", "employees", "jobs", "sales targets", "settings", "موظفين", "موارد بشريه"]
title: "HRM: Employees, Jobs & Targets"
summary: "Manage employee profiles, job titles, sales targets linked to contracts, and HRM module settings."
related: [hrm-attendance-zk, hrm-payroll-reports, admin-users]
updatedAt: "2026-12-22"
---

## Goal
Centralize staff profiles, jobs, and monthly sales targets under strict HRM permissions.

## Before You Start
- Ensure the HRM module is enabled and your role carries the required HRM permission.

## Steps
1. Open the **HRM Overview** to inspect attendance and payroll status.
2. Manage staff profiles under **Employees** and inspect attendance/debts in each detail view.
3. Configure job definitions under **Jobs** and monthly quotas under **Sales Targets**.
4. Adjust module defaults in **HRM Settings**.

## Result & How to Verify
Updated staff profiles immediately appear in Attendance, Payroll, and Support task assignments.

## Financial/Stock Impact & Rollback
Target and title edits do not alter finalized payroll runs. Avoid deleting staff who hold historical payroll or task records.

## Common Errors and Solutions
- **HRM menu is hidden:** Cause: module disabled or missing explicit HRM permission; Fix: check System Settings and Roles.
- **Cannot delete job/employee:** Cause: linked payroll/attendance records exist; Fix: deactivate instead of deleting.
