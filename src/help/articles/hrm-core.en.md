---
id: hrm-core
locale: en
section: hrm
routes: ["/hrm", "/hrm/employees", "/hrm/employees/:id", "/hrm/sales-targets", "/hrm/jobs", "/hrm/settings"]
roles: [super_admin, admin, hr_manager]
permissions: [hrm.dashboard.view, hr.employees.manage, hrm.sales_target.manage, hrm.jobs.manage, hrm.settings.manage]
modules: [hrm]
flags: []
title: "HRM: Employees, Jobs & Sales Targets"
summary: "Manage employee records, job titles, sales targets linked to confirmed contracts, and HRM module settings."
related: [hrm-attendance-payroll, users-roles-permissions]
updatedAt: "2026-12-22"
---

## Goal
Centralize staff profiles, job definitions, and sales target tracking under strict HRM permissions.

## Steps
1. Open the **HRM Dashboard** (`/hrm`) for attendance and payroll summaries.
2. Manage staff files at `/hrm/employees` and open `/hrm/employees/:id` to inspect attendance, advances, and debts.
3. Maintain job titles at `/hrm/jobs` and monthly targets at `/hrm/sales-targets` (automatically updated from confirmed contracts).
4. Configure defaults and policies under **HRM Settings** (`/hrm/settings`).

## Common Errors and Solutions
- **HRM section is hidden:** Verify the `hrm` module is enabled in System Settings and your account holds the strict `hrm.*` / `hr.employees.manage` permissions.
- **Cannot delete job or employee:** Active linked records may block deletion for data integrity.
