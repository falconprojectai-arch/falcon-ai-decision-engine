# Order and Audit Atomicity

Status: code changes prepared; **not runtime-validated or deployed**.

## Scope changed

- `src/orders.js`
  - New order creation and its `order_created` event use one D1 batch.
  - Status updates and their audit events use one D1 batch.
  - Status updates include the previously-read status in the UPDATE predicate. A stale concurrent update returns HTTP 409.
  - The audit INSERT is conditional on SQLite `changes() = 1`, so a failed conditional UPDATE cannot produce a success event.
- `src/x402-order-ledger.js`
  - Facilitator-reported order and its `x402_settlement_reported` event use one D1 batch.
- `src/settlement-reconciler.js`
  - Chain-verified status update and its `x402_chain_verified` event use one D1 batch.
  - The update is conditional on the order still being `under_review` and retaining the same transaction hash.
  - A concurrent worker that loses the conditional update does not append a verification event.
- `migrations/0003_order_events_immutable.sql`
  - Adds database triggers rejecting UPDATE and DELETE against `order_events`.

## Transaction contract

D1 batch is used as the transaction boundary. If a statement fails, the batch must roll back as a unit. For conditional transitions, the event insert immediately follows the UPDATE and is guarded by SQLite `changes() = 1`. The application also checks the first statement's D1 `meta.changes` and fails closed if the expected single-row change is not reported.

The refund recording service already uses a single four-statement D1 batch to claim the order, insert verified evidence, append the matching audit event, and finalize the state. It remains internal and is not connected to an HTTP route.

## Deliberately not done

- No test command, CI test suite, or runtime smoke test was executed for these changes, as explicitly requested.
- No Worker deployment was initiated for these changes.
- Migration `0002_refund_evidence.sql` remains unapplied to production.
- Migration `0003_order_events_immutable.sql` remains unapplied to production.
- Operator JWT verification remains isolated and no refund route was added.
- Cloudflare Access is not enabled; real operator identity, MFA, and allowlist claims remain unverified.
- No wallet, payment, refund, payout, or account configuration was changed.

## Required completion gate

Before production deployment, run the deferred CI suite and specifically cover:
1. Order insert + audit atomic rollback on audit failure.
2. Status update + audit atomic rollback on audit failure.
3. Two concurrent status transitions from the same prior status; exactly one may succeed.
4. Two concurrent settlement reconciliations; exactly one event may be recorded.
5. x402 order insert + audit rollback on event failure.
6. D1 trigger rejection of audit UPDATE and DELETE.
7. Existing refund DB and operator JWT security suites.

Only after those checks pass should migration 0003 be applied and the Worker deployed. Do not apply migration 0002 or activate refund functionality until Cloudflare Access, two named operators, MFA claims, and the complete approved refund workflow are independently configured and reviewed.
