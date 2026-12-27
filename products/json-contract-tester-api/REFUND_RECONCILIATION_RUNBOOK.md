# Refund reconciliation runbook

## Current state

The refund reconciler and persistence service are implemented as internal modules.
They are **not exposed by an HTTP route** and do not initiate, sign, or submit a transfer.
The migration is not automatically applied by the worker deployment workflow.
Do not claim refunds are operational until the migration, approval workflow, RPC trust setup,
and route-level security review are complete.

## Required database migration

Apply `migrations/0002_refund_evidence.sql` to the intended D1 database only after
reviewing the target database identity and taking the normal deployment backup/snapshot.
Verify the migration result and inspect the created tables/triggers. Do not apply it to
production merely because a Worker deployment workflow passed.

The migration adds immutable approval and verified-refund evidence tables. It does not
create refund approvals, approve a refund, or move an order to `refunded`.

## RPC source trust requirements

The service accepts two RPC adapters by dependency injection. Before production use:

1. Configure two HTTPS RPC endpoints operated by distinct organizations, not two URLs,
   API keys, regions, or aliases backed by the same upstream provider.
2. Record provider legal/operator identity, endpoint ownership, chain support, and
   operational contact in deployment-controlled documentation.
3. Keep credentials in Worker secrets; never commit credentials or place them in client
   input, order records, logs, or evidence returned to customers.
4. Implement bounded timeouts, response-size limits, strict JSON-RPC parsing, and
   rate-limit handling in the adapter layer.
5. Test disagreement, unavailable provider, malformed responses, wrong chain, and
   stale-head behavior. Any uncertainty must fail closed.
6. Reassess independence periodically; distinct `sourceId` strings are not proof.

No endpoint URLs or provider identities are currently approved by this runbook.
Consequently no production RPC adapters are configured by this change.

## Required approval workflow before route exposure

- Approval must be created only by an authenticated operator after reviewing the
  independently verified original settlement and refund request.
- Persist the exact Base native-USDC amount in six-decimal base units, exact destination,
  original settlement hash, reason, actor, and timestamp.
- The approval record is immutable. A changed destination or amount requires a new
  approval record and a reviewed workflow; never silently overwrite an approval.
- The current shared admin token does not establish individual operator identity or
  dual control. Resolve actor attribution and approval policy before exposing creation.
- The current `refund_pending` transition remains intent-only. Never accept transaction
  hash, amount, or destination claims from an ordinary order PATCH body.

## Verification and recording

`reconcileAndRecordRefund` loads the order, approval, prior verified refunds, and globally
used refund transaction hashes from D1. It then invokes the read-only verifier against
both injected RPC sources. Only an exact matching Base native-USDC Transfer event with
at least 12 confirmations can proceed to a D1 batch that appends evidence and an audit
event and conditionally updates `refund_pending` to `refunded`.

The database triggers bind evidence to the pending order, immutable approval, original
receiver, approved destination, and exact approved amount. The verifier additionally
checks receipt status, transaction hash, source agreement, and cumulative refund cap.

The D1 migration and service module are not yet wired to an HTTP endpoint. Do not invoke
the service from an externally reachable route until the RPC adapters, operator approval
flow, D1 migration, concurrency behavior, and full integration tests have been reviewed.

## Non-goals

This workflow never constructs, signs, broadcasts, or submits a transfer. It only verifies
an outgoing transaction that has already occurred independently. No wallet access,
payment destination changes, payment activation, or test transfers are permitted.


## Operator identity and approval policy — 2026-12-25

A separate policy module now validates refund approval inputs and requires two distinct operator subjects, recent MFA-backed identities from the same issuer, a verified Base native-USDC settlement, an exact positive base-unit amount, a valid destination distinct from the service receiver, and an explicit partial-refund permission. The module only builds an approval record shape; it does not authenticate operators or write to D1. The shared admin bearer token is not accepted as individual identity. See [REFUND_OPERATOR_IDENTITY_POLICY.md](./REFUND_OPERATOR_IDENTITY_POLICY.md). No identity provider is configured, no approval route exists, and the migration remains unapplied.


## Operator authentication review — 2026-12-25

The preferred architecture is Cloudflare Access in front of a dedicated internal hostname,
federated to an existing managed OIDC provider. Access must allow only two named operator
identities and enforce MFA; prefer a FIDO2/WebAuthn security key with TOTP backup. The
Worker adapter must validate the signed Access JWT against the correct JWKS, issuer and
application audience, then map only verified stable subject IDs and documented recent-MFA
claims into the approval policy. Do not treat the shared ORDERS_ADMIN_TOKEN as individual
identity, do not infer MFA from JWT presence or iat, and do not expose refund approval on a
public route that can bypass Access. No provider or Access configuration has been selected
or changed. See REFUND_OPERATOR_AUTH_OPTIONS.md.

## Database integration test evidence — 2026-12-25

A new in-memory SQLite integration suite applies both real migrations and exercises the
refund persistence service through a D1-compatible transactional adapter. It covers schema
triggers, dual-control identity constraint, exact approval binding, append-only evidence,
atomic rollback, and concurrent duplicate reconciliation. It uses synthetic data only and
does not connect to production D1. See REFUND_DB_INTEGRATION_TESTS.md.

The deployment workflow still applies only 0001_orders.sql. Migration 0002 remains unapplied
to production. The SQLite integration suite is useful migration/service evidence, not a
substitute for a later disposable Cloudflare D1 test.


## Atomic concurrent reconciliation — 2026-12-25

The refund persistence batch now claims `refund_pending -> refund_recording` as its first conditional statement. Evidence and audit inserts are conditional on that claim, and the final status transition is guarded by a database trigger requiring both evidence and the matching audit event. This prevents two concurrent, distinct refund transactions from both finalizing the same order after reading stale `refund_pending` state. The migration-backed test covers competing approvals and transaction hashes. This remains synthetic SQLite evidence; production D1 migration and refund route remain disabled.
