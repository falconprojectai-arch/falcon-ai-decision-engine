# Golden River — Independent Outgoing Refund Verification Specification

Status: DESIGN ONLY — NOT IMPLEMENTED, NOT ENABLED, NO REFUNDS MAY BE INITIATED.
Last updated: 25 December 2026.

## 1. Purpose and non-goals

Define the evidence required before an order may be marked REFUNDED. This specification is not a payment instruction, wallet configuration, signing procedure, transfer tool, or authorization to move funds. The existing `refund_pending` API state records intent only and is locked as `pending_unverified`.

## 2. Required linkage to original settlement

A refund candidate must reference exactly one order already independently reconciled as `paid_chain_verified`. The verifier must load, not accept as caller assertions, the original settlement's:
- Base chain identity (`eip155:8453`);
- pinned native USDC contract;
- verified receiving address;
- original payer address;
- gross amount received;
- original incoming transaction hash and block evidence.

No refund may be checked against an order that is not independently chain-verified. Existing legacy `refund_*` columns are not authoritative evidence and must not be trusted as inputs.

## 3. Explicit refund authorization record

Before any future refund execution outside this verifier, a separate authenticated approval record must exist with:
- order ID and original settlement transaction hash;
- exact approved refund amount in USDC base units;
- exact approved destination address;
- reason/reference and approving actor;
- approval timestamp;
- whether partial refunds are allowed.

The approved amount must be positive, no greater than the original verified received amount minus all previously verified refunds. Do not infer a full refund from the original amount. Do not silently substitute a customer-provided replacement address for the original payer.

## 4. Outgoing chain evidence

A future read-only verifier must independently fetch the candidate transaction receipt from Base and require:
- valid 32-byte transaction hash, matching the receipt's transactionHash;
- successful receipt status;
- exact pinned Base native-USDC contract address;
- exactly one matching ERC-20 Transfer event for the approved amount;
- event sender equals the independently verified approved receiving wallet;
- event recipient equals the explicitly approved destination;
- event amount equals the approved amount in integer USDC base units;
- at least 12 confirmations, with block number not ahead of the observed latest block;
- transaction hash has not been used for another refund or order;
- no ambiguous, duplicate, malformed, or conflicting matching events.

The verifier must not treat a submitted explorer URL, screenshot, email, TxID, or operator note as evidence. It must fetch and inspect chain data itself. Before production use, document RPC trust assumptions and require corroboration from a second independent read source; any disagreement fails closed.

## 5. Fees and accounting

Record token refund amount separately from network gas and any processor fees. Do not subtract gas from the USDC Transfer amount or call the refund net unless the accounting method is explicit. Maintain cumulative verified refunds per order and reject any refund that would exceed the original verified amount. Revenue reporting must subtract verified refunds and applicable verified fees only after evidence is final.

## 6. State machine

- `paid_chain_verified` → `refund_pending`: authenticated intent only; no transfer is performed and no refund evidence is accepted by the current admin endpoint.
- `refund_pending` → `refunded`: prohibited until the future independent verifier succeeds and writes its own append-only event/evidence.
- Any missing, mismatched, reused, ambiguous, or insufficient evidence: remain pending/unverified; never mark refunded.
- A refund-pending order must not be editable through the current admin route.

## 7. Required test matrix before implementation can be considered complete

Positive synthetic fixture:
- correct chain, token, sender, recipient, amount, successful receipt, 12+ confirmations, unique TxID.

Negative synthetic fixtures:
- wrong chain or token;
- wrong sender or recipient;
- wrong amount or decimals;
- failed/reverted receipt;
- fewer than 12 confirmations;
- receipt hash mismatch;
- duplicate/reused TxID;
- zero, negative, malformed, or over-cap amount;
- cumulative partial refunds exceed verified incoming amount;
- duplicate matching Transfer events;
- multiple independent RPC sources disagree;
- RPC unavailable or malformed response;
- unverified or non-chain-verified original order;
- customer replacement address without explicit approval.

All negative cases must fail closed without updating order status. Tests must use synthetic fixtures and mocked RPC only; no live transaction, signing, wallet connection, or value transfer.

## 8. Release gates

This spec does not clear payment acceptance. Before any refund or payment route can be enabled, separately review owner-controlled receiver mapping, provider/jurisdiction eligibility, incoming settlement, fee accounting, refund approval controls, read-only verification, audit integrity, and non-value end-to-end tests. Deployment health is not payment readiness.

No transfer, signature, top-up, payment request, or live financial setting change is authorized by this specification.
