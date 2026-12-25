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

## Sequential partial-refund state handling (prepared on a separate branch)

- A successfully verified tranche now ends in `partial_refunded` when cumulative verified refunds remain below the original settlement amount; only the tranche that brings the cumulative total exactly to the original amount ends in `refunded`.
- A `partial_refunded` order may only be moved back to `refund_pending` through a fresh admin intent. The refund service still requires a new immutable approval for each tranche.
- Migration `0004_partial_refund_state.sql` updates the approval trigger to permit a new approval after a verified partial refund and updates the finalization trigger to require the matching evidence and audit event for either partial or full completion.
- The service continues to calculate cumulative amounts with BigInt base units. This is code and migration preparation only; it has not been tested or applied to production.

## Deliberately not done

- No test command, CI test suite, or runtime smoke test was executed for these changes, as explicitly requested.
- No Worker deployment was initiated for these changes.
- Migration `0002_refund_evidence.sql` remains unapplied to production.
- Migration `0003_order_events_immutable.sql` remains unapplied to production.
- Migration `0004_partial_refund_state.sql` remains unapplied to production.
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
7. Sequential partial-refund cases: two separately approved partial tranches; partial then final tranche; cumulative over-refund rejection; missing second approval; and concurrent second-tranche attempts.
8. Existing refund DB and operator JWT security suites.

Only after those checks pass should migration 0003 be applied and the Worker deployed. Do not apply migration 0002 or activate refund functionality until Cloudflare Access, two named operators, MFA claims, and the complete approved refund workflow are independently configured and reviewed.

## Verification run

The regression suite includes sequential partial-refund tranches, D1 batch rollback, concurrent claim handling, operator JWT negative cases, and x402 ledger/reconciliation behavior. CI is the execution environment for this repository's Node.js test suite; no production database migration or deployment is part of this verification.


## Partial-refund database invariants

Migration 0004 pins the original verified gross receipt in exact six-decimal
USDC base units. The database guard limits the stored base-unit range to 18
digits so SQLite signed-integer aggregation remains exact. Approval and
evidence triggers reject any tranche above the remaining verified amount;
finalization requires the cumulative evidence total to be strictly below the
original amount for `partial_refunded`, or exactly equal for `refunded`.
The finalization audit event must reference the latest immutable refund tranche.
The original gross amount and verified receipt amount are immutable after
chain verification. The service independently repeats the cap calculation with
JavaScript BigInt before its atomic D1 batch.


## Latest CI correction

The database-level same-person approval guard can reject the insert before the
table CHECK constraint runs. The regression assertion accepts either rejection
path; both fail closed. No application behavior was weakened.

The expanded SQL regression matrix also checks the database-level rejection of malformed base-unit values before the table CHECK constraint; the test accepts either fail-closed rejection path.
