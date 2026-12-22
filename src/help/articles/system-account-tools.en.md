---
id: system-account-tools
locale: en
section: system
routes: ["/profile", "/change-password", "/notifications", "/messages", "/help/faq", "/help/manual", "/feedback"]
roles: [super_admin, admin, sales, reviewer, collector, call_center, crm, accountant, hr_manager, support]
permissions: []
modules: []
flags: []
title: "Profile, Notifications, Messages & Manuals"
summary: "Manage your profile, required password changes, notifications, internal chat, FAQs, feedback, and the full user manual."
related: [global-search, dashboard, system-settings]
updatedAt: "2026-12-22"
---

## Goal
Give every staff member quick access to account controls, internal messaging, alerts, and deeper reference docs.

## Steps
1. Open **My Profile** (`/profile`) to inspect your account and scope, or complete **Change Password** (`/change-password`) when prompted.
2. Check **Notifications** (`/notifications`) and configure sound/browser notification permissions from the header display-tools menu.
3. Use **Messages** (`/messages`) for internal staff communication within your organization.
4. Visit **FAQ** (`/help/faq`), the **Full User Manual** (`/help/manual`, for admins), or submit suggestions via **Feedback** (`/feedback`).

## Common Errors and Solutions
- **Redirected to `/change-password`:** Your account requires setting a new password before accessing other pages.
- **No browser pop-up alerts:** Open the header display-tools icon and grant browser notification permission.
- **Cannot message yourself (422):** Pick a different colleague within the same organization.
