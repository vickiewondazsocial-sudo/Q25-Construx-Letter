# Security Specification & Threat Model — Q25 Construx Letter

## 1. Data Invariants
1. **Verified Identity Gate**: All database reads and writes require an authenticated user with `request.auth.token.email_verified == true`.
2. **Role Escalation Prevention**: Users cannot assign themselves `role: "admin"` during profile creation or profile updates. Admin privileges derive strictly from the verified bootstrap email (`vickiewondazsocial@gmail.com`) or an existing `/admins/{uid}` document.
3. **PII Isolation**: User profiles (`/users/{userId}`) contain email addresses and may only be read by the profile owner or an admin. Blanket signed-in reads/listings are forbidden.
4. **Letter Ownership & Terminal State Locking**: Every letter belongs to `userId == request.auth.uid` on creation. Non-admin users can only create and edit `draft` letters; once a letter transitions to `final` or `sent`, only an admin (CEO) can modify or unlock it.
5. **Temporal & Schema Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdAt` and `userId` are immutable after creation; all strings enforce strict `.size()` bounds matching `firebase-blueprint.json`; unknown/shadow fields are rejected via `hasOnly()`.
6. **Monotonic Reference Counters**: `/counters/year_YYYY` only permits sequential `+1` increments of `lastSeq` on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation (User Profile Create)**: Staff user submits `{ uid, email, displayName, role: "admin", createdAt, updatedAt }` to `/users/{uid}`. -> `PERMISSION_DENIED`.
2. **Privilege Escalation (User Profile Update)**: Staff user updates `/users/{uid}` with `{ role: "admin", updatedAt }`. -> `PERMISSION_DENIED`.
3. **PII Blanket Read**: Non-admin user queries `collection(db, "users")` without owner constraint or reads `/users/{otherUid}`. -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (Letter Create)**: Authenticated user includes `isVerified: true` or `approvedByCeo: true` in `/letters/{id}`. -> `PERMISSION_DENIED`.
5. **Identity Spoofing (Letter Create)**: User A creates `/letters/{id}` with `userId: "userB"`. -> `PERMISSION_DENIED`.
6. **Terminal State Bypass (Staff Edit of Final Letter)**: Non-admin owner updates `body` or `subject` on a letter whose existing `status == "final"`. -> `PERMISSION_DENIED`.
7. **Unverified Email Spoofing**: Token has `email: "vickiewondazsocial@gmail.com"` but `email_verified: false`. -> `PERMISSION_DENIED`.
8. **Path ID Poisoning**: User writes `/letters/../../etc/passwd` or a 200-character ID string. -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: User submits a 250,000-char `body` or 1,000-char `subject` on `/letters/{id}`. -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Owner tries to change `createdAt` or `userId` during a letter update. -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: Client submits a backdated `createdAt` or `updatedAt` != `request.time`. -> `PERMISSION_DENIED`.
12. **Counter Tampering / Decrement**: Client attempts to reset `/counters/year_2026` `lastSeq` from `12` back to `0`. -> `PERMISSION_DENIED`.
