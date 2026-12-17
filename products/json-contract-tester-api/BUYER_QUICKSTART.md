# JSON Contract Tester API — maintenance reference

> **Maintenance-only. Do not use this document to initiate or authorize payment.** The machine API is not part of Golden River, is not being promoted, and is not cleared for paid use. Do not connect a wallet, sign an authorization, transfer funds, top up an account, or rely on historical payment instructions.

This page is retained as a minimal technical reference only.

## Read-only endpoints

- API root: https://json-contract-tester-api.falcon-project-ai.workers.dev/
- Health: https://json-contract-tester-api.falcon-project-ai.workers.dev/health
- OpenAPI: https://json-contract-tester-api.falcon-project-ai.workers.dev/openapi.json

These endpoints may be inspected for maintenance diagnostics only. An unpaid HTTP 402 challenge is not a sale, order, or revenue.

## Validation contract (reference only)

The historical validation route is `POST /v1/validate-batch`. The API has a documented limited JSON Schema subset and request limits. Its implementation and deployed configuration may differ; inspect the current OpenAPI document and source before any future maintenance work. Do not infer current commercial availability, price, receiving destination, token, or network from this file or from a challenge response.

## Safety and revenue accounting

- No payment is requested or accepted through this guide.
- No wallet address, token contract, network, price, checkout, or signing instructions are provided here.
- Never treat a transaction hash, screenshot, form, or HTTP 402 challenge as proof of settlement.
- The machine API remains outside the first-dollar strategy until separately reviewed and explicitly re-authorized.
- Golden River is the only active first-dollar offer: a human-reviewed, bounded JSON/API contract diagnostic service at a $4 USD reference price, inquiry-only, with no payment instructions.
