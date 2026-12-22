---
id: sync-debug
locale: en
section: branches
routes: ["/sync-debug"]
roles: [super_admin, admin]
permissions: [sync.manage]
permissionMode: all
modules: []
flags: []
keywords: ["sync debug", "offline branch", "retry", "conflict", "مزامنه", "اوفلاين"]
title: "Offline Sync Diagnostics"
summary: "Monitor queued and failed branch-to-cloud sync operations and safely retry after resolving conflicts."
related: [departments-branches, accounting-core]
updatedAt: "2026-12-22"
---

## Goal
Ensure offline branch contracts and collections reach the cloud reliably without losing local records.

## Before You Start
- Confirm network connectivity to the cloud endpoint before triggering manual sync.

## Steps
1. Open **Sync Debug** to inspect connection health, outbox count, and failures.
2. Click **Sync Now** to push queued batches immediately.
3. Inspect any conflicted/failed record, resolve the underlying issue, and click **Retry**.

## Result & How to Verify
Queued count drops to zero and synced contracts/payments appear in the cloud with accounting entries posted automatically.

## Financial/Stock Impact & Rollback
**Conflicts never erase local records.** Failed items open a reconciliation record so data stays intact until resolved; accounting posts once applied in the cloud.

## Common Errors and Solutions
- **Schema version mismatch (409):** Cause: cloud and branch run different sync schemas; Fix: align deployment versions before retrying.
- **Review/HRM unavailable offline:** Cause: cloud-only modules; Fix: connect to the cloud server.
- **Circuit breaker paused sync:** Cause: temporary cloud outage; Fix: wait briefly and click **Sync Now**.
