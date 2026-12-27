# Refund database integration tests

Status: local, synthetic integration tests. They do not connect to or mutate production D1.

## Test method

test/refund-db-integration.test.js uses Node.js node:sqlite against an in-memory SQLite database. It applies the real 0001_orders.sql and 0002_refund_evidence.sql migrations, then exercises the production reconcileAndRecordRefund service through a small D1-compatible adapter implementing prepare, bind, first, all, and transactional batch behavior.

This checks the actual SQL schema, triggers, constraints, and service persistence logic without a Cloudflare account, live D1 database, RPC endpoint, wallet, or transfer. SQLite compatibility is useful evidence but is not a substitute for a later Cloudflare D1 local or disposable-database test.

## Coverage

- Both migrations apply cleanly to a fresh database.
- Only a Base native-USDC order with matching original settlement evidence can receive an approval.
- Requester and approver must be different identities.
- Approval IDs and refund transaction hashes are unique.
- Amount base units and EVM addresses must satisfy schema constraints.
- A verified refund can only be recorded for a refund_pending order and must match the approval's exact sender, destination, and amount.
- Approval and verified-refund evidence reject UPDATE and DELETE.
- Successful synthetic reconciliation commits evidence, audit event, and order status.
- A simulated audit insert failure rolls back the entire batch.
- Concurrent duplicate reconciliation cannot create two verified refund records.

The service remains responsible for cumulative refund limits and chain receipt validation. The SQL trigger does not independently prove a transaction occurred on Base.

## Run

From this directory, using Node.js 22.5 or later:

```sh
npm run test:refund-db
npm test
```

The general API CI test command includes this test file through Node's test discovery. The deployment workflow still applies only 0001_orders.sql; it does not apply 0002_refund_evidence.sql. Production D1 must remain unchanged until an explicit, reviewed migration plan targets a confirmed database and the separate deployment gate is approved.

- Concurrent, distinct approvals and transaction hashes cannot both claim and finalize the same refund-pending order; the database trigger requires evidence and the matching audit event before finalization.
