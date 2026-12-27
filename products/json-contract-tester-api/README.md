# JSON Contract Tester API (x402 prototype)

A deployed stateless API for AI agents to validate a batch of JSON outputs against the documented JSON Schema subset used by the browser tester. It is available at https://json-contract-tester-api.falcon-project-ai.workers.dev and does not replace the free local browser tool. The API root returns a service summary and endpoint links (HTTP 200); the live health endpoint returns HTTP 200; both x402 discovery manifests are available after receiver verification, and the paid route returns an unpaid HTTP 402 challenge before a buyer authorizes payment. Only a POST containing a valid batch performs validation; GET/HEAD are discovery probes, and an empty-body POST is not billable. The current Worker setting is `PAYMENTS_ENABLED=true`; the source and x402 manifest price the route at $0.10 USDC per batch on Base Mainnet. The route may expose an unpaid 402 challenge when receiver pinning passes. Technical enablement is not commercial clearance: provider/jurisdiction eligibility, exact receiver/rail verification, and complete settlement/refund controls remain separate gates. End-to-end paid settlement has not yet been verified.

## Route
POST /v1/validate-batch

Example request:
```json
{
  "schema": { "type": "object", "required": ["ok", "result"], "properties": { "ok": { "type": "boolean" }, "result": { "type": "string" } } },
  "outputs": [
    { "id": "sample-1", "json": { "ok": true, "result": "done" } },
    { "id": "sample-2", "json": { "ok": "yes", "result": "done" } }
  ]
}
```

A successful paid response contains valid, a batch summary, per-sample results, and structured errors with instancePath, schemaPath, keyword, expected, and actual.

## Buyer-facing status and maintenance references

- [Buyer quickstart](./BUYER_QUICKSTART.md): read-only technical reference for endpoint shape and unpaid diagnostics; it contains no wallet-signing, checkout, or transfer instructions.
- [Browser API payment status](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester-api/buyer-test.html): automated checkout is paused; the page does not connect a wallet, request a signature, display a receiving address, or initiate payment.
- [OpenAPI 3.1 specification](./openapi.yaml): machine-readable endpoint and request/response contract.
- Live discovery manifest: https://json-contract-tester-api.falcon-project-ai.workers.dev/.well-known/x402
- Bazaar-compatible x402 v2 manifest: https://json-contract-tester-api.falcon-project-ai.workers.dev/.well-known/x402.json
- Live OpenAPI JSON: https://json-contract-tester-api.falcon-project-ai.workers.dev/openapi.json

The machine API remains maintenance-only / secondary and is not cleared for commercial promotion or customer payment. Public x402 discovery or an unpaid HTTP 402 challenge is not authorization to pay and is not revenue. Do not direct customers to the API until provider/jurisdiction eligibility, exact production receiver/rail, settlement/reconciliation, and refund controls are independently cleared.

## Receiving-wallet ownership check

Receiving-wallet ownership proof was completed through the official project page on 2026-12-10 for the configured Base address. The proof was a personal-sign message only; no USDC transfer, token approval, or payment transaction was made.

## Operator-only maintenance preflight

A browser-based maintenance diagnostic page is available at https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester-api/payment-preflight.html. It checks health, CORS, malformed-input rejection, and the unpaid HTTP 402 x402 challenge without signing or spending. It is an operator maintenance tool, not a buyer checkout or invitation to pay. The machine API remains maintenance-only / secondary and is not cleared for customer payment.

## Payment

**Fail-closed gate:** both x402 discovery manifests and the paid validation route return HTTP 503 unless the Cloudflare Worker environment variable `PAYMENTS_ENABLED` is exactly `true`. The production flag is now enabled after proof-only receiver ownership verification; the code independently checks that `PAY_TO` matches the separately pinned `PAY_TO_EXPECTED` before exposing a payment challenge. `PAY_TO` alone must never activate payments. The application now also requires `PAY_TO_EXPECTED`, a separately managed Cloudflare Worker secret containing the independently verified receiver address. The route fails closed unless both addresses are valid EVM addresses and match case-insensitively. Never populate `PAY_TO_EXPECTED` by copying the current `PAY_TO` without independently verifying wallet ownership and the intended recipient. Keep the flag unset or false while any receiver identity or owner-control check is outstanding.

The route uses x402 exact USDC on Base (eip155:8453) at $0.10 USDC per batch. The live route exposes an unpaid HTTP 402 challenge. No end-to-end paid settlement has been claimed or tested by sending funds. Malformed JSON and bodies over 64 KiB are rejected before payment. JSON that parses but has an invalid schema or batch shape is validated after x402 payment verification and can return HTTP 400. The @x402/hono middleware settles only after a successful response; therefore, a 4xx response is not a settled sale. Count a payment only when a successful 2xx response carries PAYMENT-RESPONSE and an on-chain receipt. Callers should validate their request against the OpenAPI contract before authorizing payment. This ordering also lets generic x402 marketplace probes receive the actual 402 challenge when they send an empty JSON object.

The production Worker already has `PAY_TO` and `PAY_TO_EXPECTED` secrets. They are independently managed and the live proof-only challenge confirms that the configured receiving wallet matches the pinned baseline. `PAY_TO_EXPECTED` is the security baseline, not an alias or automatic mirror of `PAY_TO`. If rotating the receiver, update both secrets independently, repeat the proof-only challenge, and only then keep `PAYMENTS_ENABLED=true`.
Deploy only after a self-custody wallet has been created and its recovery material safely backed up. No private key belongs in this repository or Worker code. The facilitator is PayAI's public x402 facilitator (`https://facilitator.payai.network`), which supports Base mainnet (`eip155:8453`) and EVM USDC payments. Verify current supported networks at its `/supported` endpoint before changing production configuration.

## Durable order register (operator-only)

A Cloudflare D1-backed order register is being provisioned by the Worker deployment workflow. It is separate from the public validation API and is protected by the Worker secret `ORDERS_ADMIN_TOKEN` (Bearer authentication). Never expose this token in browser code, repository files, customer messages, or logs.

- `GET /v1/admin/orders` — list recent order records (default 50, maximum 100).
- `POST /v1/admin/orders` — create an inquiry record; requires `Idempotency-Key`, `customer_ref`, and `amount_usdc`.
- `PATCH /v1/admin/orders/:id` — update operator status and reconciliation fields.
- `GET /v1/admin/orders/:id/events` — inspect the order audit events.

The D1 migration is `migrations/0001_orders.sql`. It creates orders, unique idempotency and transaction-hash constraints, and an event-history table. Paid and refunded status updates require explicit reconciliation fields, but the API does not independently query BaseScan; the operator must verify chain evidence. The audit table is append-only through this API, not cryptographically immutable against Cloudflare account administrators.

**Runtime secret:** set a high-entropy `ORDERS_ADMIN_TOKEN` as a Cloudflare Worker secret for this Worker (for example, `npx wrangler secret put ORDERS_ADMIN_TOKEN` from this product directory, or via the Cloudflare dashboard). The deploy workflow does not read this value from GitHub Actions secrets and does not provision it. The API rejects admin requests unless the runtime secret is present and at least 32 characters long. Never put its value in the repository, browser code, customer messages, or logs. This admin API is separate from x402 checkout and records operator assertions only; it does not independently query BaseScan or prove settlement.

## Hosting and privacy

Designed for Cloudflare Workers Free, within bounded limits: 64 KiB request body, 10 samples, 32 levels of nesting, 2,000 total JSON nodes, 100 diagnostics per sample. No database, file storage, or request-body logging is implemented. However, callers transmit the schema and JSON payloads to Cloudflare and the facilitator/payment infrastructure; this is separate from the browser tool, whose inputs stay local. Do not send secrets, personal data, or confidential production payloads.

## Validation scope

This is a documented subset only: type, required, properties, additionalProperties (boolean true/false only), items (single object schema only), enum, const, numeric bounds, string length, and array length. Annotation-only keywords such as title, description, default, examples, $schema and $comment are ignored. Any other schema keyword or unsupported schema form is rejected with HTTP 400, code `unsupported_schema`, and an `unsupportedKeywords` list containing each keyword and its schemaPath. This includes pattern, format, $ref, oneOf, anyOf, allOf, patternProperties and similar features. Unsupported features are never silently treated as PASS. It is not full JSON Schema.

## Test

Run npm test. Tests cover the mixed batch (1 PASS / 3 FAIL), nested JSON Pointer diagnostics, batch limits, depth limits, node-budget limits, and pointer escaping. The production code requires PAYMENTS_ENABLED=true and matching independently pinned receiver secrets before exposing the x402 challenge. Live challenge exposure is verified; end-to-end paid settlement still requires a buyer transaction and independent on-chain receipt verification.

## Receiving-address safety note

Toobit has published support for USDC deposits on Base. However, an exchange deposit address is custodial and Toobit applies a per-asset/network minimum deposit threshold; deposits below the displayed minimum may not be credited. This API's planned launch price is $0.10 per batch, so do not configure an exchange deposit address as `PAY_TO` unless Toobit explicitly confirms that this exact address accepts Base USDC micro-deposits at or below that amount and credits each transfer. Preferred production recipient: a dedicated self-custody EVM wallet whose recovery phrase is backed up offline. Never put a private key or recovery phrase in this repository or Worker secrets.

## Browser CORS and marketplace discovery — 2026-11-03

The live Worker now applies CORS to `/health`, `/.well-known/x402`, `/openapi.json` and the API route. GET and HEAD discovery probes on `/v1/validate-batch` are protected by the same unpaid x402 challenge so read-only marketplace indexers can verify the service; the actual billable validation operation remains POST. Independent production checks confirm that the manifests and paid route now expose the verified Base USDC rail and an unpaid HTTP 402 challenge. The first buyer settlement remains unverified. The discovery manifest and OpenAPI JSON are live and have been accepted by Agent402's free directory. A generic Agent402 paywall probe initially got 400 because schema validation ran before payment; the request pipeline has since been changed so syntactically valid JSON reaches the x402 challenge before schema validation. After payment, schema-invalid requests can return a billable 400.

## Additional marketplace review — 2026-11-12

- [YourAITools x402/MCP directory](https://youraitools.co/for-agents) offers free third-party submissions with 0% cut and no account/CAPTCHA. First listings are subject to manual review and payTo screening.
- Existing submission record: [status API](https://api.youraitools.co/listing/v1/submit/sub_zreyutibyh). It was created on 2026-11-04 and remained `pending_review` on 2026-11-12. Automated health/payment checks passed and no flags were reported; manual approval is still outstanding.
- A duplicate-safe check for the same API URL returned HTTP 409 and identified this existing record. No duplicate was created, and no paid review or Featured placement was purchased.
- Do not describe this directory listing as live until the status changes to approved and the public gateway page is independently verified.

## Public discovery listings — 2026-11-05

- [x402scan](https://www.x402scan.com/server/fc25a6e2-6e6e-4cfc-b00c-bc594b2636f3) — public listing verified; four resources registered, including POST /v1/validate-batch. Current listing activity: 0 transactions, $0.00 volume, 0 buyers.
- [Agent Bazaar](https://bazaar.saylorinnovations.com/resources/75152) — public record verified; the directory record does not establish method compatibility or settlement.
- [TechTools Launchpad](https://techtools.cz/tools/launchpad/?tool=7727) — public listing verified; displayed visit count currently 0.
- [true402](https://true402.dev/api/v1/services/a5ccc7ac-2153-403a-91a8-be5be7a69073) — public service record verified; 0 transactions and no settlement proof exposed.
- [PayAPI Market submission](https://payapi.market/agent/get?id=54bd4f89-23f8-47e7-b507-039362b51198) — pending review; public lookup currently returns not_found, and no canary result or receipt has been received.

Directory registration is a discovery milestone only. No paid API call or on-chain settlement has been independently verified.

## Mobile admin smoke-test console

A no-dependency, mobile-friendly operator page is available at:
https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester-api/admin-console.html

It runs only non-payment checks: authenticated order creation (a $0.10 USDC *inquiry record*, not a transfer), duplicate idempotency rejection, order listing, and the creation audit event. The page does not store the bearer token in Local Storage, cookies, or the URL; it clears the password field before making requests and clears its in-memory references when the run ends. The token is sent only in the Authorization header to this project's Worker API. Use only the official HTTPS GitHub Pages URL; do not use the page from an untrusted fork or modified copy. A test order remains in D1 with status `inquiry_only` and should be treated as a test record. The page does not test paid/refund transitions and does not activate payments.


## Admin order API smoke test — 2026-11-30

The mobile admin console operator-reported smoke test passed all four checks: authenticated inquiry creation (HTTP 201), duplicate idempotency rejection (HTTP 409), retrieval from D1 order listing, and retrieval of the `order_created` audit event. Test order: `5ef59174-0a58-400b-a665-0b8d697991cc`, reported status `inquiry_only`. This verifies the operator API path, not payment acceptance or settlement. No payment was made. See [smoke-test evidence](../../reports/ADMIN_ORDER_SMOKE_TEST_2026-11-30.md). Use the separate browser checkout page for a buyer-authorized payment test.


## Automatic x402 order intake

After a successful paid API response contains a readable `PAYMENT-RESPONSE` transaction hash, the Worker automatically inserts an idempotent D1 order and audit event in `under_review` status. It records the payer when available, expected 0.10 USDC amount, Base network, native USDC contract, receiver, and transaction hash. Duplicate transaction hashes are not inserted twice. If the response has no readable transaction hash, the Worker emits a server-side reconciliation warning rather than inventing an order.

**`under_review` is not a verified sale and is not counted as revenue.** The order must still be checked against a successful Base receipt, exact USDC Transfer event, matching payer/receiver/amount, and at least 12 confirmations. Only the independent Base settlement reconciler may move it to `paid_chain_verified`; the admin API rejects manual paid assertions. Gross receipt verification is not net revenue verification.


## Automatic Base settlement verification

The Worker runs a scheduled reconciliation every 15 minutes. It checks D1 orders in `under_review` against Base RPC and promotes an order to `paid_chain_verified` only when all of the following match: successful transaction receipt, native Base USDC contract, pinned receiver, recorded payer (when available), exact expected USDC amount, and at least 12 block confirmations. A corresponding audit event and BaseScan evidence URL are stored. Reverted, missing, under-confirmed, mismatched, or unreadable transactions remain under review.

`paid_chain_verified` means gross on-chain receipt was independently checked by the Worker; it does not calculate net revenue after facilitator or other fees. Keep the revenue KPI at zero until actual net proceeds are known. The scheduled verifier uses the public Base RPC endpoint and retries pending orders on later runs if RPC is temporarily unavailable.


## Refund verification modules — 2026-12-25

The outgoing refund verifier is read-only and checks a candidate transaction against two
injected Base RPC adapters. It requires a successful receipt, matching transaction hash,
exact native Base USDC Transfer event, original receiver as sender, explicitly approved
destination and amount, at least 12 confirmations, provider agreement, and cumulative
refund limits. It does not sign, broadcast, or transfer funds.

The D1 migration `migrations/0002_refund_evidence.sql` adds immutable refund approval and
verified-evidence tables with database-level binding and append-only triggers.
`src/refund-service.js` loads stored order/approval/history records, applies exact
six-decimal amount accounting, invokes the verifier, and records verified evidence,
an audit event, and the final status in one D1 batch.

**These are internal implementation components, not an enabled refund endpoint.**
The migration is not automatically applied by Worker deployment. No approval-creation
route or production RPC adapters are configured. Do not mark refunds as operational or
apply the migration to production until the deployment database, operator identity and
approval policy, independently operated RPC providers, and full integration behavior
have been reviewed. See
[`REFUND_RECONCILIATION_RUNBOOK.md`](./REFUND_RECONCILIATION_RUNBOOK.md).

The admin API remains fail-closed: manual `paid_manually_verified` and `refunded`
assertions are rejected; `refund_pending` is an intent-only locked state. No wallet
access, signing, outgoing transfer, payment activation, or payout-setting change is
performed by these modules.


## Refund operator authentication and database tests

Refund approval remains unexposed. The recommended future authentication design is
Cloudflare Access + an existing managed OIDC provider, with two individually allowlisted
operators and MFA enforced at the Access layer. The Worker must validate the Access JWT,
issuer, application audience, stable subject, and tested recent-MFA claim mapping. The
shared ORDERS_ADMIN_TOKEN is not individual identity and must not authorize dual control.
See REFUND_OPERATOR_AUTH_OPTIONS.md.

The migration-backed integration suite runs locally with:
```sh
npm run test:refund-db
```
It applies both migrations to an in-memory SQLite database and tests real SQL triggers plus
the refund service using synthetic data. It does not touch production D1. The deploy
workflow still applies only 0001_orders.sql; 0002_refund_evidence.sql remains unapplied.
See REFUND_DB_INTEGRATION_TESTS.md.
