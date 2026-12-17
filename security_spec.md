# Security Specification & Hardening Audit — ELIT BANK Firestore Rules

## 1. Data Invariants
1. **Default Deny**: All unmatched paths deny both reads and writes.
2. **Public Visitor Read Scope (Zero PII)**: Visitors may read (`get`, `list`) only `/guilds/{guildId}`, `/guilds/{guildId}/members/{memberId}`, and `/royalMembers/{royalMemberId}` without signing in. None of these collections store email addresses, phone numbers, credentials, or audit logs.
3. **Admin Write Gate**: Only the verified Bank Manager (`request.auth != null && request.auth.token.email_verified == true && request.auth.token.email == 'bankadmin4real@gmail.com'`) may create or mutate bank records.
4. **Royal Member Immutability**: `/royalMembers/{royalMemberId}` records can NEVER be deleted (`allow delete: if false`), must always have `isInfinite == true`, and updates cannot alter `rankOrder`, `rankTitle`, `createdAt`, or `createdBy`.
5. **Guild Member Hierarchy & Master Gate**: `/guilds/{guildId}/members/{memberId}` requires `exists(/databases/$(database)/documents/guilds/$(guildId))` on create, `guildId` must match the path parameter and stay immutable, and `isInfinite` must strictly equal `(rankKey == 'admiral')`.
6. **Admin-Only Audit Trail & Security Config**: `/guilds/{guildId}/transactions/{transactionId}`, `/admins/{uid}`, and `/adminConfig/{configId}` deny all unauthenticated or non-admin reads and writes. Transaction logs are append-only (`allow update: if false`).
7. **Server Timestamps & Size Bounds**: Every `create` enforces `createdAt == request.time && updatedAt == request.time`; every `update` preserves `createdAt` and enforces `updatedAt == request.time`. Every string field has an explicit `.size()` bound.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Guild Creation**: Visitor (`auth == null`) attempts `create /guilds/g1` with valid Guild payload -> **DENIED**.
2. **Unverified Admin Email Spoof**: Signed-in user with `email: 'bankadmin4real@gmail.com'` and `email_verified: false` attempts `create /guilds/g1` -> **DENIED**.
3. **Non-Admin User Write**: Verified user `intruder@example.com` attempts `create /guilds/g1` or `update /guilds/g1/members/m1` -> **DENIED**.
4. **Self-Assigned Admin Escalation**: Non-admin user attempts `create /admins/$(request.auth.uid)` -> **DENIED**.
5. **Shadow / Ghost Field Injection**: Admin attempts `create /guilds/g1` with extra field `isVerified: true` -> **DENIED** by `keys().hasOnly(...)`.
6. **ID Poisoning**: Admin attempts `create /guilds/<150-char-invalid$id>` -> **DENIED** by `isValidId(guildId)`.
7. **Orphaned Guild Member**: Admin attempts `create /guilds/nonexistent_guild/members/m1` -> **DENIED** by `exists(...)` Master Gate.
8. **Royal Member Deletion**: Even Admin attempts `delete /royalMembers/rm1` -> **DENIED** (`allow delete: if false`).
9. **Royal Member Rank Mutation**: Even Admin attempts `update /royalMembers/rm1` changing `rankOrder` from `1` to `2` -> **DENIED** by immutability invariant.
10. **Non-Admiral Infinite Balance Bypass**: Admin attempts `create /guilds/g1/members/m1` with `rankKey: 'member'` and `isInfinite: true` -> **DENIED** by `isInfinite == (rankKey == 'admiral')`.
11. **Timestamp Forgery / Backdating**: Admin attempts `create /guilds/g1` with client-supplied past timestamp in `createdAt` -> **DENIED** by `createdAt == request.time`.
12. **Visitor Audit Log / Vault Config Read**: Visitor or non-admin attempts `get` or `list` on `/guilds/g1/transactions` or `/adminConfig/security` -> **DENIED**.
