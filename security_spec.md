# Security Specification & Threat Model - LancerPro

## 1. Data Invariants
- Only authenticated users can access, create, read, update, and delete their own operational data.
- System records (leads, clients, projects, contracts, proposals, payments, etc.) must be owned and managed by the authenticated developer (`request.auth.uid == resource.data.createdBy`).
- User settings documents are tied directly to `request.auth.uid` (`/settings/{userId}`).
- Immutable fields like `createdAt` and `createdBy` cannot be modified upon document updates.
- All documents must satisfy maximum payload length limits to prevent Denial of Wallet attacks.

## 2. The Dirty Dozen Attack Payloads
1. Anonymous unauthenticated read of `/leads` collection -> Expect PERMISSION_DENIED.
2. Anonymous unauthenticated create of `/payments` -> Expect PERMISSION_DENIED.
3. User A attempting to read User B's `/contracts/{contractId}` -> Expect PERMISSION_DENIED.
4. User A attempting to update User B's `/clients/{clientId}` -> Expect PERMISSION_DENIED.
5. User A attempting to delete User B's `/proposals/{proposalId}` -> Expect PERMISSION_DENIED.
6. Identity spoofing write: Authenticated user sending `createdBy: "different_uid"` -> Expect PERMISSION_DENIED.
7. Injection of oversized 1MB string into Lead companyName -> Expect PERMISSION_DENIED.
8. Modifying immutable `createdBy` during update -> Expect PERMISSION_DENIED.
9. Modifying immutable `createdAt` during update -> Expect PERMISSION_DENIED.
10. Malformed Document ID with path traversal or illegal symbols -> Expect PERMISSION_DENIED.
11. User attempting to tamper with another user's `/settings/{otherUserId}` -> Expect PERMISSION_DENIED.
12. Attempt to write to arbitrary unmapped collection `/hacked_data/{id}` -> Expect PERMISSION_DENIED by default deny rule.
