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


## Provider and jurisdiction eligibility re-check — 2026-12-23

Read-only checks performed against the current Cloudflare Worker configuration and public provider/legal documentation:

- Cloudflare confirms the Worker has secret bindings named `PAY_TO` and `PAY_TO_EXPECTED`; the API returned names only. Secret values were not requested, read, compared, logged, or exposed. This confirms presence, not equality or correctness of the receiver.
- Cloudflare confirms the deployed Worker has plain-text bindings for `PAYMENTS_ENABLED` and `WALLET_VERIFICATION_ENABLED`, plus its D1 and Durable Object bindings. The settings response was filtered to binding names and types; no secret values were accessed.
- PayAI's published Terms (last updated 4 November 2026) state that the payer and recipient addresses are screened against the OFAC SDN List and that customers remain responsible for their own sanctions and legal compliance. The terms do not provide a blanket eligibility confirmation for a merchant based in Iran. PayAI describes the facilitator as non-custodial; this does not remove the merchant's own compliance obligations.
- Circle's current USDC Terms list Iran among Restricted Territories and state that persons located, organized, or resident there are Restricted Persons for USDC Services. The user's stated Iran business context therefore prevents treating Circle USDC service eligibility as established. The applicable status of any individual, entity, ownership, location, and specific activity must be determined by qualified counsel and the relevant provider; do not infer eligibility from an IP location or attempt to route around restrictions.
- The live PayAI public page documents Base support and address screening, but technical network support is not approval of this merchant or its business.

**Decision: eligibility gate remains BLOCKED / NOT CONFIRMED.** Do not promote the x402 endpoint, solicit payment, top up facilitator credits, perform a paid test, alter the recipient, or attempt to bypass geographic/provider restrictions. Keep the public API technically configured as-is only because no production mutation was authorized; if there is a risk of unsolicited payments, obtain explicit authorization before changing the production payment flag. No production setting, secret, wallet, or funds were changed in this audit.

**Next permitted step:** obtain written confirmation from PayAI legal/support that the actual merchant entity, beneficial ownership, operating location, and intended API-payment activity are eligible, and obtain jurisdiction-specific legal advice on the USDC arrangement. Only after that should receiver equality/correctness and settlement/refund controls be considered for activation.
