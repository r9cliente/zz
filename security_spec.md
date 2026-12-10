# ZapSaaSPro Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any collection not explicitly declared is denied for read and write.
2. **Verified Identity**: Every write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **No Privilege Escalation**: Regular users creating `/users/{uid}` must have `role == 'tenant_owner'` and `uid == request.auth.uid`, and cannot alter `role` during updates.
4. **Bootstrapped Super Admin**: `isAdmin()` validates either `/admins/$(request.auth.uid)` or `request.auth.token.email == 'r9cliente@gmail.com' && request.auth.token.email_verified == true`.
5. **PII Isolation**: `/users/{uid}`, `/partners/{partnerId}`, and `/tenants/{tenantId}` never allow blanket `isSignedIn()` reads; access is restricted to `isOwner()` / `ownerUid == request.auth.uid` or `isAdmin()`.
6. **Tenant Billing Immutability**: A tenant owner can only create a `trial` tenant for themselves and update `companyName`, `nicheId`, `updatedAt`. They cannot alter `planId`, `licenseStatus`, `expiresAt`, `graceHours`, or `licenseKey`.
7. **Relational & Temporal Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`. Commission records must reference existing `partnerId`, `tenantId`, and `transactionId`.
8. **Terminal State Locking**: Paid/canceled commissions (`status in ['paga', 'cancelada']`) and refunded transactions (`status == 'estornado'`) are locked against non-admin mutations.
9. **Path & Size Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string has strict `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Assigned Super Admin on Signup**: Regular user creates `/users/u1` with `{ role: "super_admin", ... }`.
2. **Role Escalation Update**: Regular user updates `/users/u1` modifying `role` to `"super_admin"`.
3. **Shadow Ghost Field Injection**: User creates `/users/u1` with extra ghost field `isVerifiedAdmin: true`.
4. **Unverified Admin Email Spoof**: Request with `email: "r9cliente@gmail.com"` and `email_verified: false` attempts to read `/partners/p1`.
5. **Cross-Tenant PII Read**: Regular user `u1` attempts `get` on `/users/u2` or `/tenants/t-other`.
6. **Tenant Self-Upgrade Plan**: Tenant owner `u1` updates `/tenants/t1` attempting to set `planId: "enterprise"` or `licenseStatus: "ativa"`.
7. **Forged Owner UID on Tenant Create**: User `u1` creates `/tenants/t2` with `ownerUid: "u2"`.
8. **Backdated Timestamp Spoofing**: User creates `/tenants/t3` with `createdAt` set to a client timestamp instead of `request.time`.
9. **1.5KB Poisoned Document ID**: Write to `/tenants/aaaa...1500chars` bypassing `isValidId()`.
10. **Non-Admin Billing Forgery**: Regular user `u1` attempts to create `/billingTransactions/tx-fake` with `status: "pago"`.
11. **Non-Admin Partner/Commission Access**: Regular user `u1` attempts to read `/partners/p1` or approve `/commissions/c1`.
12. **Secret Key Injection in Gateway Settings**: Attempt to write shadow field `stripeSecretKey: "sk_live_..."` to `/gatewaySettings/stripe`.
