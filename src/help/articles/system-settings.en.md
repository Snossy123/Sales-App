---
id: system-settings
locale: en
section: admin
routes: ["/admin/settings"]
roles: []
permissions: [system.settings.manage]
permissionMode: all
modules: []
flags: []
keywords: ["system settings", "branding", "regional", "sales", "whatsapp messaging", "security", "modules", "contextual help", "اعدادات"]
title: "System Settings & 6 Tabs"
summary: "Manage branding, regional options, the contextual help (?) toggle, sales rules, WhatsApp templates, security, and modules."
related: [admin-roles, departments-branches, account-and-help]
updatedAt: "2026-12-28"
---

## Goal
Adjust organization-level policies, branding, optional modules, and contextual help visibility centrally.

## Before You Start
- Confirm installment, late-fee, and module changes with stakeholders before saving.

## Steps
1. Switch between the 6 tabs:
   - **Branding**: logo, theme color, tax number, and commercial registration.
   - **Regional**: currency, timezone, default locale, date/time format, and **Contextual Help (? button)** toggle.
   - **Sales & Installments**: invoice prefix, review enforcement, max installment months, grace days, and late-fee policy.
   - **WhatsApp Messaging**: message switches, placeholder-only templates, and message logs.
   - **Security**: minimum password length, force password change, and audit retention setting.
   - **Modules**: enable or disable CRM, HRM, and Accounting.
2. Save settings and wait for confirmation toast.

## Result & How to Verify
Navigation, optional modules, and the `?` button update immediately after saving.

## Financial/Stock Impact & Rollback
**Sales & Installments** settings impact future contracts and fee accrual calculations. Toggling the **?** help button is UI-only and never touches business data, money, or stock.

## Common Errors and Solutions
- **Settings page blocked:** Cause: the account lacks the explicit `system.settings.manage` permission; Fix: ask a system admin to grant `system.settings.manage` to the role or sign in with an account that has it.
- **Secrets or real customer details pasted in templates:** Cause: hardcoded values instead of placeholders; Fix: use template placeholders only.
- **Help articles vanished after disabling a module:** Cause: strict fail-closed module filtering; Fix: re-enable the module only if needed.
