# Golden River — Payment Security Gate

**Current state: CLOSED.** Manual-service payment acceptance is disabled. The public page is inquiry-only and must not show a wallet address, checkout, token/network instructions, QR code, or transfer request.

This document is an internal control checklist, not payment instructions for customers.

## Gate A — destination ownership and rail verification

All must pass before any payment route can be enabled:
- Owner independently establishes control of the exact receiving destination using a safe, non-transfer method.
- Exact chain/network and chain ID are independently confirmed.
- Exact token contract on that chain is confirmed from an authoritative source; ticker/symbol alone is insufficient.
- Receiving destination, chain, and token are documented in a restricted owner-controlled record, not public repository text or email.
- The owner confirms the destination and rail are still current immediately before activation.
- No historical address, screenshot, QR code, transaction hash, or old conversation is accepted as proof.
- No wallet signature, transfer, top-up, or self-payment is used as a test. If non-transfer owner-control proof cannot be established, the gate stays closed.

## Gate B — order acceptance

Before a payment request can ever be issued:
- Human scope review confirms one contract and up to 10 redacted/synthetic payloads.
- Customer receives final scope, exclusions, amount, delivery target, and refund terms in writing.
- Customer explicitly accepts the written terms.
- Unique internal order ID is created and linked to the inquiry.
- Refund and reconciliation procedures are operational and have passed a documented non-value test.
- Payment is still not requested if any Gate A item is unresolved.

## Gate C — independent settlement reconciliation

Treat every customer-supplied TxID as an unverified claim. A reviewer who is not relying on the customer screenshot must independently inspect the correct chain explorer or trusted node and verify:
1. Chain ID/network.
2. Exact token contract address.
3. Successful transaction status and finality/confirmation threshold.
4. Exact recipient address matches the restricted approved destination.
5. Exact token amount and decimals match the written order.
6. Transaction has not already been allocated to another order.
7. Network and processor fees are established.
8. Net USD-equivalent settlement is calculated consistently and recorded.
9. Explorer URL, block number, observed confirmations, verifier and UTC time are stored.

Register fields added for this evidence:
- Expected Chain ID
- Explorer Transaction URL
- Block Number
- Confirmations Observed
- Finality Check
- Duplicate TxID Check
- Recipient Fingerprint (shortened only; never full address)
- Owner Control Evidence (reference to restricted evidence; no secrets)
- Verified By / Verified At UTC
- Reconciliation Evidence
- Refund TxID / Refund Verified At UTC

Only when every required item passes may a human set Recipient Verified = YES, Finality Check = PASS, Duplicate TxID Check = CLEAR, Payment Status = VERIFIED_SETTLED, and Order Status = PAID_VERIFIED. These changes must be manual; no email trigger, form submission, screenshot, or customer-provided TxID may set them automatically.

## Gate D — delivery and refunds

- Paid work begins only after the manual settlement gate is complete.
- Delivery is manually checked and acknowledged.
- Refunds remain manual; confirm the original settlement, refundable amount, destination, chain, fees and outgoing transaction independently.
- Never mark REFUNDED until the outgoing refund is independently verified.
- A failed or ambiguous check returns the case to UNVERIFIED_CLAIM / REFUND_PENDING and blocks delivery or closure.

## Current decision

The current recipient owner-control proof and exact payment rail have not been independently verified in this workflow. The refund workflow has not been exercised end-to-end. Therefore **do not enable payment, do not publish or send payment instructions, and do not accept paid orders**. Continue to accept no-obligation inquiries only.
