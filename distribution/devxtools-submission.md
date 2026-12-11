# DevXTools submission draft — JSON Contract Tester

Checked: 2026-12-11  
Submission state: **Submitted for editorial review on 2026-12-11; awaiting response**  
Cost: **$0 listing fee**  
Official submission page: https://devxtools.dev/submit/

## Eligibility evidence

DevXTools lists developer tools in API development, testing, mocking/test data, and observability. Its official submission page says listings are free, open-source and commercial tools are welcome, and accepted tools must be publicly available (not a waitlist), have public documentation, and show signs of active maintenance. Submission is reviewed and does not guarantee inclusion.

The JSON Contract Tester fits the API-testing / contract-testing scope:
- Public product page: https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester/
- Public API endpoint: https://json-contract-tester-api.falcon-project-ai.workers.dev/v1/validate-batch
- OpenAPI: https://json-contract-tester-api.falcon-project-ai.workers.dev/openapi.json
- Source and tests: https://github.com/falconprojectai-arch/falcon-ai-decision-engine/tree/main/products/json-contract-tester-api
- Buyer checkout: https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester-api/buyer-test.html

## Proposed listing copy

**Name:** JSON Contract Tester

**Website:** https://falconprojectai-arch.github.io/falcon-ai-decision-engine/products/json-contract-tester/

**Category:** Testing / API development

**Short description:** Validate JSON outputs from APIs, webhooks and AI agents against a documented JSON Schema subset, with per-sample PASS/FAIL and precise JSON Pointer diagnostics.

**Detailed description:** JSON Contract Tester helps developers check API responses, webhook payloads and AI-agent structured outputs before they reach downstream systems. The free browser tool validates multiple JSON samples locally against a documented subset of JSON Schema, reports PASS/FAIL per sample, identifies failing instance and schema paths, and exports JSON or JUnit XML. The separate hosted API accepts batches of 1–10 outputs and returns a structured validation report directly to the caller. Hosted API usage is priced at 0.10 USDC per batch through x402 on Base Mainnet. Unsupported schema keywords are rejected explicitly; this is not a full JSON Schema implementation. The browser utility requires no account and does not upload its inputs. The hosted API receives the JSON payload submitted for validation; users should remove secrets and personal data before submitting.

**Public documentation:** OpenAPI and buyer integration guide are linked from the product page.

**Maintenance evidence:** Public GitHub repository with automated API, validator, settlement-ledger, and browser tests; recent successful API and Pages deployment workflows.

## Submission record

- [x] Opened the official DevXTools submission form.
- [x] Confirmed the listing is free, no account is required, and no paid tier or reciprocal badge is requested.
- [x] Submitted once using the project contact email `falcon.project.ai@gmail.com` and the authorized-representative confirmation.
- [x] Received the on-page confirmation: **“Thank you for your submission! We will review it and get back to you via email.”**
- [ ] Await editorial review and email response.
- [ ] Verify the public listing after publication; submission is not the same as acceptance or a live listing.

## Guardrails

- Do not claim full JSON Schema compliance.
- Do not claim customer adoption, reviews, transaction volume, or revenue.
- Do not describe a 402 challenge or directory listing as a paid sale.
- Do not purchase sponsorship or priority placement.
- Submission was sent on 2026-12-11 and is awaiting editorial review. It is not yet a published listing, lead, sale, payment, or revenue.
