# Golden River — Inquiry, Order, Delivery and Reconciliation SOP

Internal operating procedure. Status: **inquiry-only; manual-service payments disabled**. Last reviewed: 25 December 2026.

## 1. Product boundary

Golden River is a bounded, human-reviewed JSON/API contract diagnostic:
- One JSON Schema or documented JSON contract.
- Up to 10 synthetic or properly redacted JSON payloads.
- Concise PASS/FAIL results, exact mismatch paths, and practical fixes.
- Reference price: **$4 USD, one time**.

It is not a full JSON Schema certification, security audit, factual-truth guarantee, production-correctness guarantee, or automated SaaS. Do not promise semantic correctness or unlimited free consulting.

## 2. Intake path

1. Prospect uses the free preflight form on the public product page.
2. Form opens an email draft to the service inbox; the prospect must review and send it.
3. Activepieces flow **Falcon Project AI — Free Preflight Lead Intake** (flow ID `JgUnLhVljtsan4Rpnyz2P`) watches the exact service inbox recipient. Its automated path accepts only the explicit `Free JSON contract preflight request` subject (or the documented `JSON Contract Tester - ...` variant) plus both `Contact email` and `Problem summary` fields. All other inbox messages are ignored by automation. The operator must still monitor/search the primary Gmail inbox manually as a fallback for direct human inquiries.
4. The flow excludes known internal/test mailboxes, extracts the contact address and short issue summary, and only continues for a valid external contact address.
5. The flow inserts a row into the internal Activepieces table **Golden River Inquiry and Order Register**, then creates an acknowledgement draft. It does not send an email automatically.
6. Operator reviews the original message and register. A preflight request is an inquiry, not an accepted order.

Do not ask for or accept credentials, secrets, private keys, personal data, customer data, or unredacted production payloads. Request only synthetic or properly redacted examples when the scope review justifies it.

## 3. Inquiry handling

For every genuine external inquiry:
- Check the original email and confirm the sender's requested outcome.
- Mark Inquiry Status as NEW, ACKNOWLEDGED, SCOPE_REVIEW, QUALIFIED, or DECLINED.
- Record the source, short problem summary, and next action in Operator Notes.
- Clarify that the free preflight is only a scope check and not the full paid review.
- Do not provide a payment address, payment link, token/network instructions, or ask for a transfer while the payment gate is closed.

Known internal/test mailboxes, including the project inboxes and the owner's explicitly designated test mailbox, are not buyer demand. Synthetic tests must never count as qualified conversations, orders, or revenue. The designated test sender is excluded by the intake code.

## 4. Manual order acceptance — currently unavailable

A paid order may only be accepted after all of the following are true:
1. A human confirms the requested work fits the exact one-contract / up-to-10-redacted-payload scope.
2. Customer receives written scope, exclusions, reference/final price, delivery target, and refund terms.
3. Customer explicitly accepts that written scope.
4. **Owner-control proof for the configured Base receiving address was completed on 2026-12-10** through the official project page using a personal-sign message only. No USDC transfer, token approval, or payment transaction was made. This proves control of that address only; it is not payment authorization or settlement proof.
5. Independently confirm the exact chain ID, token contract, recipient mapping, and that the approved destination remains current in the restricted owner-controlled record.
6. The manual reconciliation, delivery acknowledgement, and refund process has passed a documented test.

Until all five gates are satisfied, keep the offer inquiry-only. Do not accept an order or start paid work. A customer must never be asked to pay while any gate remains open.

## 5. Payment reconciliation — manual and independent

A TxID, form submission, email, screenshot, or explorer link supplied by a customer is only an unverified claim. It is not proof of settlement.

Before marking Payment Status as VERIFIED_SETTLED, independently verify and record:
- Chain/network identity and chain ID.
- Exact token contract address on that chain (not a token ticker alone).
- Transaction success and required confirmations/finality.
- Exact recipient address matches the restricted approved destination; owner-control proof for the configured Base address is recorded as completed on 2026-12-10.
- Exact amount received in the expected token.
- Network/gas fees and any processor fees.
- Net settled amount after fees.
- No prior use of the same transaction for another order.
- Independent explorer evidence, block number, observed confirmation count, verifier, and UTC verification time.

Use the settlement fields in the private register. Store only a shortened recipient fingerprint, not a full wallet address, in the operational register. Do not put private keys, seed phrases, recovery codes, wallet connection QR codes, or signed secrets in email, Activepieces, GitHub, or this register.

If any field is missing, mismatched, ambiguous, or cannot be independently checked, leave the status UNVERIFIED_CLAIM or NOT_REQUESTED and do not begin paid delivery. Never transfer, sign, top up, or request a test payment as part of verification. Never accept a screenshot as owner-control proof.

The service operator must not change wallet, payout, network, token, or processor settings as a shortcut. The completed owner-control proof must not be repeated or treated as a substitute for checking the approved chain/token/recipient mapping and the remaining order, settlement, and refund controls.

## 6. Delivery

Only after a future order is explicitly accepted and payment is independently verified:
1. Confirm the customer has supplied one contract and no more than 10 redacted samples.
2. Confirm unsupported schema features before testing; unsupported constraints must be reported as NOT EVALUATED, never silently passed.
3. Run the supported structural checks and manually review mismatch paths and recommendations.
4. Complete `REVIEW_REPORT_TEMPLATE.md`, including sample count, PASS/FAIL/NOT EVALUATED, exact JSON Pointers, assumptions, and limitations.
5. Deliver through the agreed private channel.
6. Record delivery date and report reference; ask for acknowledgement.
7. Delete temporary payload copies when no longer needed and subject to any applicable retention obligation. Never commit customer payloads or reports to the public repository.

## 7. Refund handling

Refunds are not automated. If a future verified order requires a refund:
1. Set Order Status to REFUND_PENDING and Refund Status to PENDING.
2. Confirm the original settlement and exact amount received independently.
3. Confirm the refund destination and chain against the original settlement context; do not rely solely on a customer-provided replacement address.
4. Calculate and disclose any unavoidable network fee before execution.
5. Refund only the independently verified refundable amount using the approved, verified process.
6. Independently verify the outgoing transaction and recipient; record refund TxID, amount, fee, evidence, and UTC verification time in the private register.
7. Set Refund Status to COMPLETED and Order Status to REFUNDED only after verification.

No refund can be promised or initiated until the underlying payment route and refund procedure are live and tested.

## 8. Register meanings

- Record Type: INTERNAL_TEST, EXTERNAL_INQUIRY, PAID_ORDER.
- Inquiry Status: NEW, ACKNOWLEDGED, SCOPE_REVIEW, QUALIFIED, DECLINED, CONVERTED_TO_ORDER.
- Order Status: NOT_AN_ORDER, AWAITING_SCOPE, AWAITING_VERIFIED_PAYMENT, PAID_VERIFIED, IN_REVIEW, DELIVERED, REFUND_PENDING, REFUNDED, CLOSED.
- Payment Status: DISABLED, NOT_REQUESTED, UNVERIFIED_CLAIM, VERIFIED_SETTLED, REFUNDED.
- Recipient Verified refers to payment-recipient owner-control verification, not email verification.
- Delivery Status tracks the report, not payment.
- Reference Price USD is a quote reference only. It is not evidence of payment.
- New audit fields capture chain ID, explorer URL, block number, confirmation count, finality result, duplicate-TxID check, recipient fingerprint, owner-control evidence, verifier, verification time, reconciliation evidence, and refund TxID/time.

Only an independently verified settlement may contribute to revenue. Net revenue = verified amount received minus independently verified network/processor fees and refunds. Report revenue only after settlement finality.

## 9. Current verified state (13 December 2026)

- Activepieces project folder: Golden River Operations.
- Register table: Golden River Inquiry and Order Register.
- Intake flow is published and enabled; the exact service inbox is filtered, but no subject restriction is applied.
- Intake code excludes the project mailboxes and the explicitly designated owner test mailbox.
- Controlled production trigger test succeeded; it created a record and acknowledgement draft. The sender was the owner's test mailbox, not a customer.
- That test record has been corrected to Record Type INTERNAL_TEST, Inquiry Status DECLINED, Order Status NOT_AN_ORDER, and Payment Status NOT_REQUESTED.
- Acknowledgement remains a Gmail draft; no automatic outbound email is sent.
- Settlement audit fields have been added to the private register.
- Public deployment of the latest GitHub page edits has not been independently confirmed.
- Owner-control proof for the configured Base receiving address was completed on 2026-12-10 through the official project page using a personal-sign message only; no transfer, token approval, or payment occurred. Manual $4 service-page payments remain disabled and inquiry-only. A separate deployed x402 API Worker has `PAYMENTS_ENABLED=true` and configured `PAY_TO` / `PAY_TO_EXPECTED` secret bindings; do not expose secret values. Recheck the live receiver mapping and remaining payment controls before any promotion or reliance.
- The deployed API source advertises **$0.10 USDC per batch** on Base Mainnet; older $0.005 strategy references are stale and superseded. The Worker setting `PAYMENTS_ENABLED=true` is configured, so the route may expose an unpaid x402 challenge when receiver pinning passes. This technical state does not clear provider/jurisdiction eligibility, customer payment, or commercial promotion.
- The x402 path records facilitator receipts as `under_review` and has a Base RPC reconciler requiring an exact USDC Transfer event and at least 12 confirmations. The manual admin path only records operator assertions and explicitly does not independently prove settlement; do not use it to mark paid.
- Synthetic tests are not customers and do not count as revenue.

## 10. Stop conditions

Stop and leave the item in inquiry-only / unverified state if:
- Contact identity or scope is unclear.
- Sensitive or unredacted data is received.
- Scope exceeds one contract or 10 payloads.
- Unsupported schema features are required.
- The recorded owner-control proof is complete. Stop if the approved chain, token contract, recipient mapping, amount, finality, or fees cannot be independently verified.
- A refund path has not been tested.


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


## Refund API guard and outstanding verifier — 25 December 2026

- CI #1513 passed on commit `74f2ea1b58ae392345fe300ee133f557df778fed`: https://github.com/falconprojectai-arch/falcon-ai-decision-engine/actions/runs/51708767293.
- The API's `refund_pending` transition is only a request/intent marker from `paid_chain_verified`. It returns `pending_unverified`; caller-supplied refund TxID, amount, and recipient are ignored. The order is locked after this transition and cannot be marked `refunded` through the admin API.
- The SOP's operational refund steps are prospective only; the production API does not yet execute, verify, or complete refunds. Do not promise or initiate refunds until a separate outgoing-transfer verifier and a non-value end-to-end test exist.
- Required verifier design: bind to the original chain-verified incoming settlement; require an explicitly approved refund destination and amount; enforce cumulative refundable balance for partial refunds; verify the exact Base native-USDC outgoing Transfer event from the approved receiver, successful receipt, confirmation threshold, and unused TxID; record fees and UTC evidence separately. Never infer a full refund or trust an operator/customer-supplied TxID as proof.
