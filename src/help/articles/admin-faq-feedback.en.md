---
id: admin-faq-feedback
locale: en
section: admin
routes: ["/admin/faq", "/admin/feedback"]
roles: [super_admin, admin]
permissions: [faq.manage, feedback.view]
permissionMode: any
modules: []
flags: []
keywords: ["faq admin", "user feedback", "knowledge base", "ادارة الاسئله"]
title: "FAQ Management & User Feedback"
summary: "Maintain FAQ answers used by staff help pages and review submitted employee feedback."
related: [account-and-help, system-settings]
updatedAt: "2026-12-22"
---

## Goal
Keep self-service answers accurate and act on recurring staff feedback and suggestions.

## Before You Start
- Use generic examples only inside FAQ answers — never include real customer records.

## Steps
1. Open **FAQ Management** to add, edit, or reorder questions and answers.
2. Open **User Feedback** to read submissions and track follow-ups.
3. Update FAQ entries whenever recurring questions surface.

## Result & How to Verify
Published entries appear immediately in the staff FAQ view (`/help/faq`).

## Financial/Stock Impact & Rollback
Content management only. Never affects money, stock, or contracts.

## Common Errors and Solutions
- **New FAQ missing for staff:** Cause: saved inactive or page not refreshed; Fix: ensure active flag is saved.
- **Cannot edit FAQ:** Cause: feedback-view access only without FAQ-manage permission; Fix: ask an admin.
