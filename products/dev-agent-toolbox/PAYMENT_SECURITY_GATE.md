# Golden River — Payment Security Gate

**Current state: CLOSED.** Manual-service payment acceptance is disabled. The public page is inquiry-only and must not show a wallet address, checkout, token/network instructions, QR code, or transfer request.

This document is an internal control checklist, not payment instructions for customers.

## Gate A — destination ownership and rail verification

All must pass before any payment route can be enabled:
- **PASS — owner-control proof completed on 2026-12-10** for the configured Base receiving address through the official project page. The proof used a personal-sign message only; it did not authorize a payment or transfer. See `products/json-contract-tester-api/README.md`.
- Exact chain/network and chain ID are independently confirmed.
- Exact token contract on that chain is confirmed from an authoritative source; ticker/symbol alone is insufficient.
- Receiving destination, chain, and token are documented in a restricted owner-controlled record, not public repository text or email.
- The owner confirms the destination and rail are still current immediately before activation.
- No historical address, screenshot, QR code, transaction hash, or old conversation is accepted as proof.
- The completed personal-sign proof is ownership evidence only, not payment authorization or settlement evidence. No USDC transfer, token approval, top-up, or self-payment was made.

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

**Owner-control proof is complete** for the configured Base receiving address (2026-12-10). This does not by itself clear the manual service for payment acceptance. Exact approved rail/recipient mapping, manual reconciliation, delivery acknowledgement, and refund workflow still require their separate documented checks. Therefore **keep manual-service payment disabled, do not publish or send payment instructions, and do not accept paid orders**. Continue to accept no-obligation inquiries only.


## Additional live API payment surface audit — 13 December 2026

A separate deployed Worker, `json-contract-tester-api`, is distinct from the $4 manual-service page.

Verified configuration and code facts:
- The Worker is deployed and has a public `workers.dev` endpoint.
- Worker settings show `PAYMENTS_ENABLED=true` and `WALLET_VERIFICATION_ENABLED=true`.
- Secret bindings named `PAY_TO` and `PAY_TO_EXPECTED` are configured. Their values were not read or disclosed, so their equality and actual runtime receiver were not verified.
- The deployed code uses x402 exact USDC on Base for `POST /v1/validate-batch`. Its current source advertises **$0.10 USDC per batch** on Base Mainnet. This is the authoritative current price; older $0.005 strategy references are stale and superseded.
- The Worker setting `PAYMENTS_ENABLED=true` is configured. The route returns 503 if `PAY_TO` does not match the separately pinned `PAY_TO_EXPECTED`; if both checks pass, it can issue a 402 payment challenge. Secret equality has not been independently rechecked in this audit, so classify it as **technically enabled / potentially challenge-capable**, not as a verified customer payment route.
- A facilitator payment response is first recorded as `under_review`. A scheduled Base RPC reconciler checks the successful receipt, exact USDC Transfer event, matching payer/recipient/amount, and at least 12 confirmations before setting `paid_chain_verified`. Fees are not netted automatically in that status.
- The D1 order database currently has one order, in `inquiry_only` status, with no transaction hash or recipient recorded. Its schema has unique constraints on idempotency key, transaction hash, and refund transaction hash.
- The separate manual admin route contains a hardcoded receiver constant and can record `paid_manually_verified` from operator-supplied assertions. Its own response explicitly warns that it does **not** independently query BaseScan or prove settlement. Do not use this route as settlement proof.
- The wallet-auth endpoints require an EVM message signature. Proof-only ownership verification was completed through the official project page on 2026-12-10 for the configured Base address. The signature proves control only; it does not authorize payment, transfer funds, or create a customer session.

Security decision:
- The manual $4 service page remains inquiry-only with no payment instructions.
- The x402 API is technically enabled under current Worker settings at **$0.10 USDC per batch**, but is **not cleared for commercial promotion or customer payment** until provider/jurisdiction eligibility and the configured `PAY_TO` / `PAY_TO_EXPECTED` mapping plus exact production rail are independently verified without exposing secrets, the manual assertion-only route is disabled or replaced with independent verification, and settlement/reconciliation and refunds are tested.
- No wallet, network, payout, processor, or Worker setting was changed. No transfer, signature, top-up, or payment request occurred.
- Treat the API as potentially capable of accepting payment until the remaining configuration and operational gates are verified. Owner-control proof is complete, but it does not establish a successful customer settlement. Do not send customers or agents to it.


## Fail-closed admin settlement hardening — 25 December 2026

- Disabled the assertion-only manual admin transitions `paid_manually_verified` and `refunded`. The admin order API now returns HTTP 409 for either state and excludes both from its allowed status transitions.
- Restricted `refund_pending` to orders already marked `paid_chain_verified` by the independent Base RPC reconciler. Operator-supplied evidence fields can no longer promote an order to manually paid or refunded.
- Added regression tests for these fail-closed transitions. GitHub Actions validation is pending; do not claim the changes passed CI until the new commit's run is complete.
- This is a code-side safety restriction only. It does not enable manual payments, alter the x402 Worker, change wallet/network/payout settings, or establish a payment/refund workflow. Manual Golden River remains inquiry-only; x402 remains technically enabled/potentially challenge-capable but commercially gated.
- No payment request, transfer, signature, top-up, customer contact, or settlement assertion occurred. Genuine inquiries, orders, completed reviews, and independently verified net revenue remain 0 / $0.00.


## CI follow-through — 25 December 2026

- Revenue Machine #1507: PASS on commit `6d34c98f62cdc0f43a8cdb151f29156315308a21`. The first run after settlement hardening (#1506) failed only because a legacy static test expected Base network/token constants in `orders.js`; those constants correctly live in the independent `settlement-reconciler.js`. Updated the static test to assert the reconciler's pinned network/token and the admin API's fail-closed manual paid/refund states. The corrected full suite passed.
- JSON Contract Tester API Tests #353: PASS on commit `e0c71a19cc396e1d2562da31dc3ca75a8c386616`.
- Worker Deployment #148: PASS on commit `e0c71a19cc396e1d2562da31dc3ca75a8c386616`; public smoke test passed. This confirms deployment/health only, not payment readiness or commercial authorization.
- Remaining payment gate: no live/manual payment acceptance, no public payment request, and no revenue claim until owner-controlled receiver + exact asset/network are independently verified and manual order, reconciliation, fee accounting, and non-value refund workflow are live and tested. The code-side restriction does not itself satisfy that gate. x402 remains technically configured but commercially gated; no wallet/network/payout/processor settings were changed.
- No transfer, signature, top-up, payment request, customer outreach, or paid-order assertion was performed. Inquiries, orders, completed service work, and independently verified net revenue remain 0 / $0.00.


## Refund intent API guard — 25 December 2026

- CI #1513 passed on commit `74f2ea1b58ae392345fe300ee133f557df778fed`: https://github.com/falconprojectai-arch/falcon-ai-decision-engine/actions/runs/51708767293.
- Admin API may move an independently chain-verified order into `refund_pending` only as an intent record. It returns `pending_unverified`; any caller-supplied refund transaction hash, amount, or recipient is ignored and not persisted.
- Refund-pending orders are locked against further admin edits. The API cannot mark an order `refunded`; only a future independent outgoing-transfer verifier may support that state transition.
- The outgoing verifier is not implemented. Before implementation, its specification must require exact Base native-USDC token/network, approved sender, original settlement linkage, explicitly approved recipient and amount, cumulative partial-refund cap, successful receipt, confirmation threshold, duplicate-TxID rejection, and separate fee evidence. A customer-provided replacement address or operator-entered TxID is never sufficient evidence.
- Payment and refund execution remain disabled/gated. No transfer, signature, payment request, or financial setting was changed.
