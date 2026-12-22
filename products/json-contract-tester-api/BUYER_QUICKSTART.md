# JSON Contract Tester API — technical reference

> **Current configured state:** the Cloudflare Worker configuration sets `PAYMENTS_ENABLED=true`. The API source advertises **$0.10 USDC per batch** on Base Mainnet (`eip155:8453`) and may return an unpaid HTTP 402 x402 challenge when receiver pinning passes. This describes technical configuration only; it is not a statement that commercial use is cleared or that any customer settlement has occurred.

The machine API is separate from Golden River's $4 manual review offer. This guide intentionally does not provide wallet-signing, checkout, or transfer instructions. Do not authorize a payment or send funds until provider/jurisdiction eligibility, exact receiver/rail verification, settlement/reconciliation, and refund controls are independently cleared.

## Read-only endpoints

- API root: https://json-contract-tester-api.falcon-project-ai.workers.dev/
- Health: https://json-contract-tester-api.falcon-project-ai.workers.dev/health
- OpenAPI: https://json-contract-tester-api.falcon-project-ai.workers.dev/openapi.json

These endpoints may be inspected for read-only diagnostics. The x402 challenge can be exposed by the current configured Worker state; an unpaid HTTP 402 challenge is not a sale, order, or revenue.

## Validation contract (reference only)

The validation route is `POST /v1/validate-batch`. The API has a documented limited JSON Schema subset and request limits. Current source price is $0.10 USDC per batch on Base Mainnet. Never infer the receiver address or commercial clearance from a challenge response.

## Safety and revenue accounting

- This guide does not request or instruct a payment.
- Price reference: $0.10 USDC per batch on Base Mainnet; no receiver address, checkout, or signing instructions are provided here.
- Never treat a transaction hash, screenshot, form, or HTTP 402 challenge as proof of settlement.
- The machine API is technically configured for x402 discovery/payment challenge; it remains outside the first-dollar manual-service funnel and is not cleared for commercial promotion or customer payment until the remaining independent gates pass.
- Golden River is the only active first-dollar offer: a human-reviewed, bounded JSON/API contract diagnostic service at a $4 USD reference price, inquiry-only, with no payment instructions.
