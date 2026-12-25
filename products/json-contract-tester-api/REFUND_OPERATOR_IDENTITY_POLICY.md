# Refund operator identity and dual-control policy

Status: policy implementation and synthetic tests only. No route, identity provider,
production secret, database migration, or refund action is enabled by this document.

## Mandatory identity model

- The existing shared `ORDERS_ADMIN_TOKEN` is not an individual identity and MUST NOT
  be accepted as proof of who requested or approved a refund.
- A future route must use an established OIDC-compatible identity provider and verify
  token signature, issuer, audience, expiry, not-before, and nonce/session binding.
- The authentication adapter, not request JSON, must construct the trusted identity
  claims passed to `buildRefundApproval`.
- Both requester and approver require a recent MFA-authenticated session (maximum age
  10 minutes) from the same configured issuer.
- Requester and approver must be distinct stable subject IDs. The approver must review
  the order's independently verified settlement and the exact refund amount/destination.
- The approval endpoint must be unavailable unless the identity provider, issuer/audience
  allowlist, MFA claim mapping, session revocation policy, and operator offboarding process
  have been reviewed and configured.

## Approval invariants

- Only an order already `paid_chain_verified` on Base native USDC is eligible.
- Approval binds one order, original settlement hash, exact destination, exact six-decimal
  USDC base-unit amount, reason, requester, approver, server timestamp, and partial-refund
  permission.
- No partial refund unless the approval explicitly enables it. The amount may never exceed
  the original settlement amount; reconciliation later enforces the cumulative remaining
  amount across previous verified refunds.
- Destination must be a valid non-zero EVM address and must not be the service receiver.
- Approval records are append-only. A changed amount or destination requires a new
  approval and a new review; never update an existing approval.
- The future persistence layer must enforce unique approval IDs, immutable records,
  and a transactionally consistent relationship to the verified order.

## Current implementation boundary

`src/refund-approval-policy.js` validates trusted identity claims and creates a record
shape; it does not authenticate users or persist anything. Its inputs are safe only when
provided by a future reviewed authentication adapter. The module is not wired to HTTP.
Synthetic tests do not establish production identity assurance.

## Required before any route is considered

1. Select and document an identity provider without placing credentials in source.
2. Implement and independently review token verification and MFA claim mapping.
3. Configure distinct named operator identities and an offboarding/revocation process.
4. Apply the D1 migration only to a confirmed disposable test database first.
5. Add D1 integration tests for immutable approvals, duplicate IDs, foreign keys,
   amount caps, concurrent approvals, and race-safe refund reconciliation.
6. Perform a security review of authentication, authorization, CSRF, rate limits,
   audit logging, and secret handling.
7. Keep payment/refund activity inquiry-only until all separate payment and settlement
   safety gates are satisfied.

No transaction, signature, wallet access, transfer, payment setting, or customer contact
is part of this implementation.
