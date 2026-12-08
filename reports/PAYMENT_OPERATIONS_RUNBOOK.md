# Payment Operations Runbook — JSON Contract Tester

Status: **PAUSED / INQUIRY ONLY**  
Last reviewed: 2026-11-29  
Product: JSON Contract Tester API and human-reviewed contract diagnostic service.

## 1. Current verified facts

- No receiving destination is currently accepted as owner-controlled for customer settlement under the current no-sign/no-transfer policy.
- A previous wallet-auth message-signature check appears in historical records, but it is not accepted as sufficient proof for this workflow and must not be repeated.
- Candidate future rail only: Base Mainnet (chain ID `8453`) and native USDC. This is not an active payment instruction or a verified receiving rail.
- No receiving address is published in this runbook.
- The payment processor, order intake, reconciliation, refund operation, and settlement process are not ready.

## 2. Non-negotiable launch gate

Keep payment disabled and the public page inquiry-only until every item below is implemented, reviewed, and tested:

1. Owner-controlled receiving destination is rechecked without exposing secrets.
2. Exact chain, native token contract, receiver, decimal precision, and quoted amount are fixed in an approved order instruction.
3. Order reference creation and customer acknowledgement are reliable.
4. A durable order ledger exists with access control, backup, and audit history. The current browser-local ledger is an operator worksheet only and is not durable or synced.
5. Payment reconciliation independently checks chain ID, successful receipt, token contract, recipient, exact amount, block, confirmations, and duplicate transaction use.
6. Refund process defines eligibility, approval, amount, recipient, fees, transaction recording, and customer notification.
7. Negative, duplicate, underpaid, overpaid, wrong-chain, wrong-token, wrong-recipient, expired, and refund-failure tests pass.
8. Public payment instructions are reviewed and deliberately enabled only after all gates pass.

No transfer, test payment, wallet approval, token allowance, or transaction signature is part of this readiness work.

## 3. Order lifecycle

Use these states in sequence; do not skip states:

- **Inquiry only** — customer has asked about the service; no payment instructions.
- **Quote prepared** — scope, amount, currency, delivery terms, and expiry have been written for internal review. Still no payment request while launch is paused.
- **Awaiting payment** — only permitted after a future explicit launch approval and issuance of a unique written order instruction.
- **TxID reported** — customer submitted a transaction hash; this is a claim, not proof.
- **Under review** — operator independently checks the transaction and order match.
- **Paid — manually verified** — only after all reconciliation criteria below are met.
- **In progress / Delivered** — service work begins only after verified settlement and complete materials.
- **Rejected / Expired** — payment claim cannot be matched or order expires; communicate next steps.
- **Refund pending** — refund approved and queued, not yet settled.
- **Refunded** — refund transaction independently verified and customer notified.

## 4. Manual payment reconciliation checklist

For a future order, open BaseScan independently; do not use only a customer-provided screenshot or copied explorer link.

Verify and record:

- Network is Base Mainnet (chain ID `8453`).
- Transaction status is successful.
- Token transfer is from the exact native USDC contract above, not a bridged or look-alike token.
- Recipient exactly matches the owner-verified receiver for the order.
- Received amount exactly equals the order's written USDC amount, using token units and decimals correctly.
- Transaction is not already assigned to another order.
- Block number and confirmation count meet the launch policy.
- Gross received amount, any network fee (where relevant), and net settled amount are recorded.
- Operator, timestamp, evidence URL, and reconciliation note are recorded.

A transaction hash, form submission, screenshot, wallet balance, or local ledger entry alone is never proof of payment.

## 5. Refund procedure

Before any future payment launch, publish a written refund policy covering eligibility and timing. For each approved refund:

1. Link the refund to the original order and original verified transaction.
2. Independently confirm the refund destination from the original customer/order record; do not accept a changed address through an unverified message.
3. Record approved refund amount, asset, network, reason, approver, and timestamp.
4. Have the authorized operator review the exact transaction details in the wallet before signing or sending. This runbook does not authorize any transfer.
5. After the transfer, independently verify successful Base Mainnet settlement, native USDC contract, exact recipient, exact amount, and confirmations.
6. Record refund TxID and evidence; notify the customer only after independent confirmation.
7. If a refund fails or is underpaid, keep status Refund pending and escalate; never mark Refunded.

## 6. Durable operator order API

Production deployment verified on 2026-12-08 (Worker version 858; GitHub Actions run 48138553875). The Worker has a live D1 binding to `falcon-payment-orders` as `ORDERS_DB`. The post-deploy smoke test passed `/health/orders-db` and confirmed read access. The D1 database contains the `orders` and `order_events` tables. The existing record count is one order and one audit event; the only order remains `inquiry_only`. No paid order was found.

- `GET /v1/admin/orders` — list recent orders.
- `POST /v1/admin/orders` — create an inquiry; require an `Idempotency-Key`.
- `PATCH /v1/admin/orders/:id` — update status and reconciliation fields.
- `GET /v1/admin/orders/:id/events` — read order history.
- The `ORDERS_ADMIN_TOKEN` secret binding is present in the Worker. Its value was not read or exposed; authenticated admin operations were not re-tested in this run.
- The payment-state route is fail-closed: owner-verified network, token contract, and receiver constants are intentionally blank, so Paid status cannot be recorded. A new unit test confirms a synthetic paid-state request returns HTTP 422 and performs no D1 update.
- A refund must include a unique refund TxID, an amount no greater than the original order, and a refund recipient matching the recorded payer address; the route remains unavailable through normal state transitions until a paid order can be legitimately verified.
- Unique constraints prevent reuse of idempotency keys, payment TxIDs, and refund TxIDs.

The audit events are append-only through this API, but are not cryptographically immutable against Cloudflare account administrators. The API records operator assertions; it does not independently query BaseScan or prove settlement. The production smoke test also confirmed wallet verification remains disabled (HTTP 503) and the x402 discovery/paid routes remain paused (HTTP 503).

## 7. Current local ledger limitations

`payment-ledger.html` is a local browser worksheet:
- Data is stored in that browser profile only.
- It does not sync to a server, provide operator authentication, or create an immutable audit log.
- It does not query Base or independently verify transaction data.
- Fields and status gates reduce clerical mistakes but do not establish chain truth.
- Exported backups contain order references and transaction hashes and must be stored securely.

Do not use this local worksheet as the sole production accounting system or as evidence that a customer has paid.

## 8. Required acceptance tests

- Create inquiry reference with valid values; reject blank customer, invalid amount, and missing date.
- Reject malformed transaction hashes.
- Do not allow Paid status when TxID is missing or duplicated.
- Do not allow Paid status for wrong chain, token, recipient, or amount.
- Do not allow Paid status with missing block, fewer than policy confirmations, or missing operator note.
- Do not allow Refunded status without a valid refund TxID and independent verification evidence.
- Export and restore a v2 backup; reject malformed or unsupported backup versions.
- Verify that public payment page contains no receiver address, no payment form, and no request to transfer USDC while paused.
- Verify API payment endpoints continue to return HTTP 503 while payment pause is in force.

## 9. Current decision

**Payments remain paused / inquiry only.** The local browser ledger and Worker order-state route are fail-closed. The D1 binding and production health check are now confirmed, but destination ownership, exact token/network approval, manual reconciliation, refund handling, and authenticated admin acceptance tests remain incomplete. Wallet verification is disabled by default; no wallet signature, transfer, test payment, top-up, or payout change is authorized. Do not send payment instructions or accept funds until the launch gate in section 2 is fully satisfied.


## 10. Admin API smoke test result — 2026-11-30

The operator reported all four mobile admin-console checks as PASS:

- Authenticated inquiry creation returned HTTP 201.
- Reusing the same idempotency key returned HTTP 409.
- The new order was found through the D1 list endpoint.
- The `order_created` audit event was present.

Test order ID: `5ef59174-0a58-400b-a665-0b8d697991cc`; reported state: `inquiry_only`.

This closes the create/idempotency/list/event smoke-test items only. It does not test or authorize paid-state transitions, refunds, buyer checkout, on-chain reconciliation, or delivery. Payments remain **PAUSED / INQUIRY ONLY**. No payment was made. Evidence: [Admin order smoke test](./ADMIN_ORDER_SMOKE_TEST_2026-11-30.md).
