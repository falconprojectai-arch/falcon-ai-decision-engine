# Payment Operations Runbook — JSON Contract Tester

Status: **x402 technically enabled; commercial use BLOCKED pending eligibility and settlement/refund gates; human-reviewed diagnostic service INQUIRY ONLY**  
Last reviewed: 2026-12-27

## 1. Verified production configuration

**Commercial gate (read-only check, 27 Dec 2026):** Cloudflare settings confirm `PAYMENTS_ENABLED=true` and `WALLET_VERIFICATION_ENABLED=true`. Secret binding names `PAY_TO`, `PAY_TO_EXPECTED`, and `ORDERS_ADMIN_TOKEN` are present; secret values were not read, compared, or logged. The x402 route may therefore expose an unpaid challenge, but commercial use remains blocked pending provider/jurisdiction eligibility, exact production receiver/rail verification, and complete settlement/refund controls. Do not promote the API, direct customers to checkout, request/accept payment, or treat a 402 challenge as a sale. The public buyer page and public product catalog/hub are being changed to no-payment, maintenance-only status; these source changes are not live until the Pages deployment is separately verified.

- Product: JSON Contract Tester API, machine-to-machine batch validation.
- Public endpoint: `POST https://json-contract-tester-api.falcon-project-ai.workers.dev/v1/validate-batch`.
- Price: **0.10 USDC per batch** on Base Mainnet (`eip155:8453`).
- Asset: native Base USDC, contract `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`.
- Receiving address is pinned in Worker secrets `PAY_TO` and `PAY_TO_EXPECTED`; the application checks they match before exposing payment challenges. The public challenge returns the configured receiver. Do not change these secrets casually.
- Payment protocol: x402 v2 exact scheme, EIP-3009 authorization through the facilitator. A read-only GET/HEAD probe receives an unpaid HTTP 402 challenge; it does not charge the caller.
- Successful paid POST returns the structured JSON validation report directly in the HTTP response. The API supports 1–10 outputs per batch and a documented JSON Schema subset; it is not a full JSON Schema implementation.
- Production health and D1 health were checked; the Worker order database binding is `ORDERS_DB`.
- Scheduled Base settlement reconciliation runs every 15 minutes.
- No paid customer settlement has yet been independently verified. A challenge, payment signature, marketplace listing, or order in `under_review` is not recognized revenue.

## 2. Separate manual diagnostic service

The separate human-reviewed JSON/API diagnostic is listed at a **$4 USD reference price**, but remains **inquiry only**. Its payment intake is not enabled. Do not send manual-service payment instructions, accept a manual transfer, or promise a delivery time until a separate approved manual-payment and fulfilment process exists.

## 3. Automated API order lifecycle — technical reference only

The lifecycle below documents technical behavior; it is not authorization to promote the API, request payment, or accept a customer transaction. Keep the API maintenance-only until every commercial gate is independently cleared and explicitly approved.

1. **Unpaid request** — receives HTTP 402 challenge; no payment has occurred.
2. **Buyer authorization** — the buyer explicitly signs the x402 payment authorization in their own wallet.
3. **Successful paid response** — the API returns the validation report and records the facilitator transaction reference in D1 as `under_review`. A failure to write the audit ledger is logged without suppressing a successful API result.
4. **Independent reconciliation** — the scheduled job queries Base RPC and checks successful receipt, transaction hash, native USDC contract, exact receiver, exact amount, payer when available, and at least 12 confirmations.
5. **Paid chain verified** — only the reconciler sets `paid_chain_verified` and writes the corresponding audit event after all checks pass.

Do not mark an order paid based only on a screenshot, wallet signature, facilitator response, or customer-provided transaction hash.

## 4. Order database and operator API

The Cloudflare D1 database is `falcon-payment-orders`, bound as `ORDERS_DB`.

- `GET /v1/admin/orders` — list recent orders.
- `POST /v1/admin/orders` — create an inquiry/manual operator record; requires an `Idempotency-Key`.
- `PATCH /v1/admin/orders/:id` — update an allowed order state and supporting evidence.
- `GET /v1/admin/orders/:id/events` — read order audit events.
- All admin routes require `Authorization: Bearer <ORDERS_ADMIN_TOKEN>`; never expose or paste the token into chat, pages, logs, or customer messages.
- The unauthenticated admin route was checked and returned HTTP 401.
- Unique constraints protect idempotency keys, transaction hashes, and refund transaction hashes.
- Audit events are append-only through the API but are not cryptographically immutable against Cloudflare account administrators.

The legacy browser-local payment ledger is an operator worksheet only; it is not the source of truth and does not independently verify chain data.

## 5. Refund handling

The automated reconciler does not initiate refunds. Refund execution remains an operator-controlled process requiring a written policy, approval, verification of the original payer, exact refund amount, transaction review in the authorized wallet, and independent confirmation of the refund transaction. The API can record refund evidence and states; recording a refund is not the same as executing one.

## 6. Security and data handling

- Do not request or store seed phrases, private keys, passwords, or API credentials.
- Do not ask customers to send unredacted production payloads or personal/confidential data.
- Use synthetic or redacted examples for support and test data.
- The free browser tester runs locally; its inputs are not uploaded by that browser-only tool.
- The hosted paid API processes the JSON body required for validation. Customers should submit only the minimum data needed and remove secrets and personal data.
- Never send customer acknowledgements automatically without an explicit approved policy. Current Gmail flows create drafts for review only.

## 7. Current automated tests and deployment evidence

- Revenue Machine test workflow passed on main commit `760713378bddcd71f9a4c087deecb93982b43073`, run [48714906799](https://github.com/falconprojectai-arch/falcon-ai-decision-engine/actions/runs/48714906799). It covers 54 API/order-ledger tests, 47 Python tests, and 3 JUnit export tests.
- Worker deployment run [48713338988](https://github.com/falconprojectai-arch/falcon-ai-decision-engine/actions/runs/48713338988) passed after removal of the temporary TechTools proof route. The temporary claim secret is absent and the proof URL returns 404.
- The final GitHub Pages deployment and Chromium smoke test are running in [48714906831](https://github.com/falconprojectai-arch/falcon-ai-decision-engine/actions/runs/48714906831). The current page content has deployed; a previous smoke failure was caused by stale assertions, which have now been updated to check the manual-service pause separately from the live API.
- The Activepieces Free Preflight Lead Intake flow is enabled and published. Its parser was tested with both the mailto form and the exact FormSubmit Markdown-table format. A production trigger smoke test with an internal project-mailbox message created the correctly addressed unsent draft; test drafts were deleted afterward. This is not a real customer inquiry.
- The JSON Contract Tester Email Triage flow is enabled and published. A production trigger smoke test created an unsent draft for an external sender; the test draft was deleted. Both flows ignore self-generated messages to prevent loops; neither sends customer responses automatically.
- TechTools listings #7727 and #9746 are claimed and updated with the correct 0.10 USDC/batch API price, product links, and Falcon Project AI maker identity. DevXTools accepted a free listing submission and is awaiting editorial review; it is not yet published.
- The API's x402 order ledger and settlement reconciler have unit tests for successful and invalid payment states, wrong amount/recipient/payer, reverted receipts, duplicate hashes, and confirmation thresholds.

## 8. Outstanding launch work

- Do not seek or accept a paid API request while provider/jurisdiction eligibility, exact production receiver/rail, settlement/reconciliation, and refund controls remain uncleared. Continue only read-only maintenance diagnostics; do not direct buyers to x402 checkout.
- Verify a genuine external customer Preflight inquiry arrives and produces a correctly addressed draft. The current production trigger smoke test used an internal project mailbox, not a customer.
- Review and approve a separate manual-service payment, refund, and fulfilment policy before accepting manual diagnostic orders.
- Await DevXTools editorial review and monitor the daily demand scout and marketplace listings; directory visibility is not evidence of customers or revenue.
