# Payment Operations Runbook — JSON Contract Tester

Status: **Automated API checkout LIVE; human-reviewed diagnostic service INQUIRY ONLY**  
Last reviewed: 2026-12-11

## 1. Verified production configuration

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

## 3. Automated API order lifecycle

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

- Revenue Machine test workflow passed on commit `7506049412f96a5987b8c817c2b8d65f8c4066e2`.
- GitHub Pages deployment and Chromium smoke tests passed on the same commit, including dashboard, toolbox, payment page, mobile admin console, browser validator, product tools, catalogue, screenshots, and affiliate infrastructure guides.
- The Activepieces Free Preflight Lead Intake flow is enabled and published. Its parser and routing were tested with synthetic sample data: external customer requests with a valid address enter the acknowledgement-draft branch; messages sent by the project inbox are ignored to prevent a self-reply loop. The acknowledgement remains an unsent Gmail draft.
- The JSON Contract Tester Email Triage flow is enabled; it creates an unsent acknowledgement draft only.
- The API's x402 order ledger and settlement reconciler have unit tests for successful and invalid payment states, wrong amount/recipient/payer, reverted receipts, duplicate hashes, and confirmation thresholds.

## 8. Outstanding launch work

- Obtain the first genuine external paid API request and verify its Base settlement independently. Do not use a self-payment or fabricate a sale.
- Verify a real external Preflight inquiry arrives and produces a correctly addressed draft. Synthetic Activepieces tests are not proof of a customer submission.
- Review and approve a separate manual-service payment, refund, and fulfilment policy before accepting manual diagnostic orders.
- Monitor the daily demand scout and marketplace listings; directory visibility is not evidence of customers or revenue.
