# Security Specification & Payload TDD

## 1. Data Invariants
1. Every user document `/users/{userId}` can only be read or modified by its authenticated, email-verified owner (`request.auth.uid == userId`) or platform admin.
2. Every workspace `/workspaces/{workspaceId}` must be created atomically alongside `/workspaces/{workspaceId}/members/{request.auth.uid}` with `role == 'owner'`.
3. Subcollections (`agents`, `knowledgeDocs`, `chunks`, `conversations`, `messages`, `apiKeys`, `channels`) enforce the Master Gate: the caller must be an active member of `/workspaces/{workspaceId}/members/{request.auth.uid}` with the required role (`owner`/`admin`/`editor`/`viewer`).
4. List queries never perform `get()` calls and always filter against `resource.data.ownerId` or `resource.data.uid`.
5. `leads/{leadId}` permits public `create` with strict field/size validation and server timestamp enforcement, while `read`/`update`/`delete` are locked to platform admins.
6. All timestamps (`createdAt`, `updatedAt`) must equal `request.time` on write and `createdAt`/`ownerId` are immutable on update.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Lead**: `{ "email": "a@b.com", "company": "Co", "mode": "trial", "language": "fr", "emailDeliveryStatus": "sent", "isAdmin": true, "createdAt": "<serverTime>" }`
2. **Oversized ID Poisoning**: Creating `/leads/${"x".repeat(200)}`
3. **Spoofed Owner on Workspace Creation**: `/workspaces/ws1` with `ownerId: "victim_uid"`
4. **Privilege Escalation on Member Update**: Editor updating own member doc `role` from `"editor"` to `"owner"`
5. **Unauthenticated User Profile Read**: Reading `/users/user123` while `request.auth == null`
6. **Cross-Tenant Agent Read**: Authenticated user A reading `/workspaces/wsB/agents/agt1`
7. **Unverified Email Mutation**: Creating workspace with `request.auth.token.email_verified == false`
8. **Client-Spoofed Timestamp**: Creating lead with `createdAt: Timestamp(2020-01-01)`
9. **Immutable Owner Mutation**: Updating `/workspaces/ws1` to change `ownerId`
10. **PII Blanket Listing**: Authenticated non-admin calling `list` on `/leads` or `/users`
11. **Unbounded Array Exhaustion**: Creating an Agent with 50 `flowNodes` (`> 30`)
12. **Terminal Conversation Reopen by Non-Member**: Non-member updating `/workspaces/ws1/conversations/c1`
