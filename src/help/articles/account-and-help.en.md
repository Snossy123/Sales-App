---
id: account-and-help
locale: en
section: system
routes: ["/profile", "/change-password", "/notifications", "/messages", "/help/faq", "/help/manual", "/feedback"]
roles: [super_admin, admin, sales, reviewer, collector, call_center, crm, accountant, hr_manager, support]
permissions: []
permissionMode: all
modules: []
flags: []
keywords: ["profile", "change password", "notifications", "messages", "faq", "user manual", "feedback", "حسابي", "رسائل"]
title: "Profile, Notifications, Messages & Manuals"
summary: "Manage your account, password updates, notifications, internal chat, FAQs, feedback, and the full user manual."
related: [global-search, dashboard, system-settings]
updatedAt: "2026-12-22"
---

## Goal
Give every authenticated user quick access to personal account controls, internal messaging, alerts, and reference manuals.

## Before You Start
- If prompted to change your password on sign-in, complete that step before accessing other pages.

## Steps
1. Open **My Profile** to inspect your role and branch scope, or **Change Password** to update credentials safely.
2. Check **Notifications** and open header **Display Tools** to adjust font scale, notification sound, and browser alert permission.
3. Use **Messages** for internal chat with colleagues inside your organization.
4. Visit **FAQ**, the **Full User Manual** (admins), or **Feedback** to share improvements.

## Result & How to Verify
Alert preferences persist across reloads, and messages/manuals open cleanly without disturbing active work.

## Financial/Stock Impact & Rollback
Account, messaging, and help screens only. Never affect contracts, balances, or inventory.

## Common Errors and Solutions
- **Redirected to `/change-password`:** Cause: first-login password reset is required; Fix: choose a strong password meeting the minimum length.
- **No browser pop-ups:** Cause: permission not granted yet; Fix: click Enable Browser Notifications inside Display Tools.
- **Cannot message yourself:** Cause: sender equals recipient; Fix: pick another colleague inside your organization.
