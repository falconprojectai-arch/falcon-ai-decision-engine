# Revenue Machine

[![Agent Skills](https://skills.sh/b/falconprojectai-arch/falcon-ai-decision-engine)](https://skills.sh/falconprojectai-arch/falcon-ai-decision-engine) · [Public Agent Skills catalogue](skills/README.md) · [Marketplace distribution hub](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/marketplace-hub.html)

A small, testable foundation for low-cost automation with a strict revenue gate.

**Primary KPI:** independently verified revenue per day. Claims, clicks, leads, and unverified payment messages do not count as revenue.

## Product hub

- [Public Agent Skills and install instructions](skills/README.md)
- [9 approved Agensi Agent Skills](https://github.com/falconprojectai-arch/falcon-ai-decision-engine/blob/main/skills/README.md)
- [10 free TechTools Launchpad listings](https://techtools.cz/tools/launchpad/)
- [CHAAAM submissions — six items in editorial review](https://chaaam.com/directory)
- [Product catalog and marketplace listing statuses](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/marketplace-hub.html)

## Paid API/Agent Contract Review — $4 manual service

A bounded manual service covers one JSON Schema or documented contract and up to 10 redacted sample payloads, with a PASS/FAIL summary, exact mismatch paths, and practical recommendations. Reference price: **$4 USD one-time**.

**This manual service is inquiry-only at present.** It does not share the machine API's x402 checkout. Do not send funds for this service until a separate payment method and instructions are explicitly published.

- Scope and no-obligation inquiry: https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/dev-agent-toolbox/contract-review-checklist.html
- Internal delivery template: [JSON/API Contract Review Report](products/dev-agent-toolbox/REVIEW_REPORT_TEMPLATE.md)
- Free JSON contract tester: https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester/
- Free API/AI-agent contract checklist and limited preflight request: https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/dev-agent-toolbox/contract-review-checklist.html
- Card checkout is not enabled for the manual service.
- Never submit production secrets or personal/confidential payloads. Use synthetic or redacted samples.
- A transfer is not counted as revenue until it is independently verified and recorded.

## Paid machine API — x402 checkout is live

The JSON Contract Tester API is deployed for machine-to-machine use by AI agents and automation clients. The paid route returns an unpaid HTTP 402 challenge until a buyer explicitly authorizes a request from a wallet.

- API root: https://json-contract-tester-api.falcon-project-ai.workers.dev/
- Paid route: `POST /v1/validate-batch`
- Price: **0.10 USDC per batch**
- Network: Base Mainnet (`eip155:8453`)
- Asset: native Circle USDC on Base
- Receiving address: `0x6acbaf0e41534b84c60b5b6a1b4de6ad27bf90ab`
- [Browser checkout](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester-api/buyer-test.html)
- [No-payment preflight diagnostics](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester-api/payment-preflight.html)
- [Buyer quickstart](products/json-contract-tester-api/BUYER_QUICKSTART.md)
- [Health](https://json-contract-tester-api.falcon-project-ai.workers.dev/health) · [OpenAPI](https://json-contract-tester-api.falcon-project-ai.workers.dev/openapi.json) · [x402 manifest](https://json-contract-tester-api.falcon-project-ai.workers.dev/.well-known/x402)

A proof-only wallet ownership check was completed for the configured receiving address on 10 December 2026. The deployment workflow also verifies that the receiver matches the independently pinned address and that unrelated wallet addresses are rejected. The proof was a message signature only; it did not transfer funds.

**First end-to-end paid settlement is still unverified.** Count a sale only after a successful 2xx response includes `PAYMENT-RESPONSE` and its transaction hash is independently confirmed by an on-chain receipt and the expected USDC transfer. An unpaid 402 challenge, wallet-ownership proof, directory listing, or test run is not revenue. For a genuine customer payment, the payer must be a different wallet from the receiving address.

The API uses x402 exact EIP-3009 authorization on Base. The buyer's wallet signs the one-time typed authorization; the facilitator submits the transfer and pays gas. The checkout page checks the live network, token, amount, and receiver before requesting a signature. It never asks for a private key, recovery phrase, or token approval. Never place private keys or recovery phrases in this repository, a browser page, or a chat.

## Automated production monitoring

The [JSON Contract Tester monitor](.github/workflows/monitor-json-contract-tester.yml) runs every six hours and on demand. It checks live health, OpenAPI, both x402 discovery manifests, the unpaid HTTP 402 challenge, and the public checkout/preflight pages. On failure it opens or updates a GitHub issue; a later passing run closes the incident. It never signs or submits a payment.

The deployment pipeline separately runs API tests, deploys the Worker, verifies the receiver pin, checks the production x402 challenge, and runs public smoke tests.

## Additional verified distribution

- [FindAIapp public Agent Skill catalogue](https://www.ouraiw.com/en/p/6af59e5b7ead224390a7afdd/lead-follow-up-strategist): nine distinct skill pages were published and checked on 12 November 2026. This confirms public pages only; no buyer use, customer or revenue is claimed.
- [YourAITools submission record](https://api.youraitools.co/listing/v1/submit/sub_zreyutibyh): JSON Contract Tester API remains pending manual review as of the latest recorded check on 12 November 2026. This is a historical status and must be refreshed before relying on it.
- [Skillstore public author profile](https://skillstore.io/pt/authors/falconprojectai-arch): lists nine published skills in the last recorded check. Public publication is not evidence of customer use or revenue.

## Current V1 core

- **Scanner input layer:** validates a supplied JSON feed and can fetch bounded public HTTPS RSS/Atom feeds in dry-run mode.
- **RSS/Atom safety:** enforces HTTPS, rejects local/private-address destinations, limits downloads to 1 MB and 8 seconds, caps results at 50 items, and marks discoveries as medium-risk plus capital/manual-work-required until reviewed.
- **Opportunity qualification:** blocks candidates without an HTTPS evidence URL, review timestamp, confirmed terms/eligibility, confirmed monetization path, and finite non-negative estimates and a success-probability estimate from 0 to 1, where probability-weighted expected revenue exceeds estimated cost. Candidates requiring capital or recurring manual work, or not explicitly classified as low-risk, are blocked.
- **Evidence limitation:** these qualification fields are review metadata, not proof that a source was independently queried. A live source adapter must fetch and validate provider records before setting them. Estimated revenue is not counted as actual revenue.
- **Dry-run worker:** produces an auditable plan without external side effects.
- **Revenue gate:** requires a positive matching payment plus provider name, provider payment ID, verification timestamp, and verification-source metadata. A self-reported `verified=True` flag alone does not count. These metadata fields are not proof of a live check; a tested provider adapter must populate them only after independently querying provider records.
- **Automated tests:** validates the policy and payment rules on every push and pull request.
- **Dashboard:** static Persian RTL project status page, published through GitHub Pages.

## Developer infrastructure notes

- [Blockchain infrastructure checklist for AI agents](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/dev-agent-toolbox/blockchain-infrastructure.html) — a practical RPC and domain evaluation guide. It includes clearly disclosed affiliate links to SwiftNodes and StableDomains; neither provider is presented as independently benchmarked.
- [AI agent integration patterns](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/dev-agent-toolbox/agent-integration-patterns.html) — example REST/MCP workflows for domain orders and blockchain RPC, with user-approval and credential-safety notes.
- [AI-agent marketplace comparison](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/dev-agent-toolbox/agent-marketplaces.html) — creator fees, stablecoin payout networks, onboarding requirements and demand caveats.
- [Lead Follow-up Strategist package](https://github.com/falconprojectai-arch/falcon-ai-decision-engine/tree/main/marketplace/lead-followup-strategist) — a privacy-safe, consent-aware skill with structured input and acceptance tests, prepared for marketplace distribution.

## Live experiment

- [JSON Contract Tester (browser-only MVP)](https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester/)
- [Product hypothesis and validation gates](OPPORTUNITY_JSON_CONTRACT_TESTER.md)
- [Demand validation sprint plan](VALIDATION_JSON_CONTRACT_TESTER.md)

The deployed product passes a Chromium smoke test in GitHub Actions. This is a focused desktop smoke test, not exhaustive browser/device coverage. Demand is not yet validated; see the validation sprint plan.

## Run locally

Requires Python 3.12+.

```bash
python -m pip install pytest
python -m pytest -q
python -m revenue_machine examples/opportunities.json
python -m revenue_machine --rss https://example.org/feed.xml
python -m revenue_machine examples/opportunities.json --report-out reports/latest_opportunities.json --ledger-out reports/run_history.jsonl
```

Use `--report-out PATH` to save the exact JSON report from a run, including an ISO-8601 timestamp and input source. Use `--ledger-out PATH` to append every run as a JSON Lines record without overwriting earlier runs. The append-only ledger validates required metrics and rejects non-finite values; it is a local audit trail, not a live dashboard feed or payment-provider verification. The dashboard can display the latest report only after that report file is committed to the public repository; saving locally does not publish it automatically. Reports contain dry-run metrics only.

The sample JSON feed is intentionally synthetic. The RSS option contacts the specified public HTTPS feed, but only parses candidate titles and prints a dry-run report; it does not execute work or claim revenue. Feed items remain blocked until reviewed and deliberately reclassified with evidence unit-economics metadata, and a success-probability estimate. The probability is an estimate for ranking/qualification only, never actual revenue.

## Important limits

This is not yet a fully autonomous income system. Live opportunity discovery, live source/provider verification, provider-side payment reconciliation for the manual service, refunds, and live dashboard revenue telemetry are not implemented. The machine API has production health and unpaid-challenge monitoring, but the first real paid settlement and end-to-end customer order reconciliation still need verification.

See [Architecture](ARCHITECTURE.md) and [V1 plan](REVENUE_MACHINE_V1.md).


The machine API also records each successful x402 `PAYMENT-RESPONSE` in D1 as `under_review`. A Worker cron checks pending transactions against Base RPC every 15 minutes and marks `paid_chain_verified` only after a successful receipt, exact Base USDC transfer, matching parties and amount, and at least 12 confirmations. This is gross settlement verification; net revenue still requires fee reconciliation.
