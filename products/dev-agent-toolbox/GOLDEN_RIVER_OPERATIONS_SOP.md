# Golden River — Inquiry, Order, Delivery and Reconciliation SOP

Internal operating procedure. Status: **inquiry-only; manual-service payments disabled**. Last reviewed: 13 December 2026.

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
   Until a real production trigger event is confirmed, the operator must also monitor/search the primary Gmail inbox manually; do not assume the automation has processed a new email.
3. Activepieces flow **Falcon Project AI — Free Preflight Lead Intake** (flow ID `JgUnLhVljtsan4Rpnyz2P`) watches the exact preflight subject.
4. The flow excludes messages from both internal project mailboxes, extracts the contact address and short issue summary, and only continues for a valid external contact address.
5. The flow inserts a row into the internal Activepieces table **Golden River Inquiry and Order Register**, then creates an acknowledgement draft. It does not send an email automatically.
6. Operator reviews the inbox and register. A preflight request is an inquiry, not an accepted order.

Do not ask for or accept credentials, secrets, private keys, personal data, customer data, or unredacted production payloads. Request only synthetic or properly redacted examples when the scope review justifies it.

## 3. Inquiry handling

For every genuine external inquiry:
- Check the original email and confirm the sender's requested outcome.
- Mark Inquiry Status as NEW, ACKNOWLEDGED, SCOPE_REVIEW, QUALIFIED, or DECLINED.
- Record the source, short problem summary, and next action in Operator Notes.
- Clarify that the free preflight is only a scope check and not the full paid review.
- Do not provide a payment address, payment link, token/network instructions, or ask for a transfer while the payment gate is closed.

Internal test mailboxes are not buyer demand. Synthetic tests must never count as qualified conversations, orders, or revenue.

## 4. Manual order acceptance — currently unavailable

A paid order may only be accepted after all of the following are true:
1. A human confirms the requested work fits the exact one-contract / up-to-10-redacted-payload scope.
2. Customer receives written scope, exclusions, reference/final price, delivery target, and refund terms.
3. Customer explicitly accepts that written scope.
4. Owner-control of the receiving destination and exact token contract/network are independently verified through a safe, non-transfer method. No wallet address may be inferred from old notes or prior messages.
5. The manual reconciliation, delivery acknowledgement, and refund process has passed a documented test.

Until all five gates are satisfied, keep the offer inquiry-only. Do not accept an order or start paid work.

## 5. Payment reconciliation — manual and independent

A TxID, form submission, email, screenshot, or explorer link supplied by a customer is only an unverified claim. It is not proof of settlement.

Before marking Payment Status as VERIFIED_SETTLED, independently verify and record:
- Chain/network identity.
- Exact token contract address on that chain (not a token ticker alone).
- Transaction success and required confirmations/finality.
- Exact recipient address and its independently verified owner control.
- Exact amount received in the expected token.
- Network/gas fees and any processor fees.
- Net settled amount after fees.
- No prior use of the same transaction for another order.

If any field is missing, mismatched, ambiguous, or cannot be independently checked, leave the status UNVERIFIED_CLAIM or NOT_REQUESTED and do not begin paid delivery. Never transfer, sign, top up, or request a test payment as part of verification.

The service operator must not change wallet, payout, network, token, or processor settings as a shortcut.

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
3. Confirm the refund destination and chain match the original sender/settlement context; do not rely solely on a customer-provided replacement address.
4. Calculate and disclose any unavoidable network fee before execution.
5. Refund only the independently verified refundable amount using the approved, verified process.
6. Independently verify the outgoing transaction and recipient; record TxID, amount, fee, and date in private Operator Notes.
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

Only an independently verified settlement may contribute to revenue. Net revenue = verified amount received minus independently verified network/processor fees and refunds. Report revenue only after settlement finality.

## 9. Current verified state (13 December 2026)

- Activepieces project folder: Golden River Operations.
- Register table: Golden River Inquiry and Order Register.
- Intake flow is published and enabled.
- Folder validation passed with 1 flow, all connections checked, no issues.
- Internal mailbox exclusion passed a synthetic test.
- External inquiry registration and acknowledgement-draft creation passed a synthetic test; test record and test draft were deleted.
- Duplicate source message ID replay was tested with sample data and routed to fallback without creating a second register row or acknowledgement draft; test artifacts were deleted.
- Acknowledgement remains a Gmail draft; no automatic outbound email is sent.
- Public deployment of the latest GitHub page edits has not been independently confirmed.
- Payment destination ownership and manual payment/refund workflow are not verified; payment remains disabled.
- Synthetic tests are not customers and do not count as revenue.

## 10. Stop conditions

Stop and leave the item in inquiry-only / unverified state if:
- Contact identity or scope is unclear.
- Sensitive or unredacted data is received.
- Scope exceeds one contract or 10 payloads.
- Unsupported schema features are required.
- Destination owner control, chain, token contract, recipient, amount, finality, or fees cannot be independently verified.
- A refund path has not been tested.
