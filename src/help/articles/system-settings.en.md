---
id: system-settings
locale: en
section: admin
routes: ["/admin/settings", "/admin/faq", "/admin/feedback"]
roles: [super_admin, admin]
permissions: [system.settings.manage, faq.manage, feedback.view]
modules: []
flags: []
title: "System Settings, FAQ & Feedback Admin"
summary: "Configure branding, regional preferences, the contextual help (?) toggle, sales/installment rules, WhatsApp templates, and enabled modules."
related: [users-roles-permissions, branches-and-switching, system-account-tools]
updatedAt: "2026-12-22"
---

## Goal
Control organization-wide behavior safely from one settings console, including optional module gates and contextual help visibility.

## Steps
1. Open **System Settings** (`/admin/settings`) and switch between **Branding**, **Regional**, **Sales & Installments**, **WhatsApp Messaging**, **Security**, and **Modules**.
2. Under **Regional**, choose the default locale (`ar`/`en`) and toggle **Contextual Help (? button)** per organization (enabled by default).
3. Under **Sales & Installments**, configure invoice prefix, review enforcement, max installment months, grace days, and late-fee settings.
4. Under **Modules**, enable or disable `crm`, `hrm`, and `accounting` — navigation and help articles update automatically.
5. Moderate FAQs and user feedback at `/admin/faq` and `/admin/feedback`.

## Common Errors and Solutions
- **System Settings link is missing:** Restricted strictly to system `Admin` users with `system.settings.manage`.
- **Turning off contextual help affects nothing operational:** It is a help-only UI flag and never alters business logic, balances, or stock.
- **Messaging templates:** Use placeholder variables only (e.g., `{customer_name}`, `{invoice_number}`); never paste real customer data or API secrets into text templates.
