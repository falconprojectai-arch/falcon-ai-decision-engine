# Browser wallet-ownership proof and inquiry-only API status page

This Vite multi-page browser app publishes two separate pages:

- Wallet ownership proof: `/products/json-contract-tester-api/wallet-ownership.html`. This is an operator verification utility; it requests a one-time personal message signature only and never requests a payment or transaction.
- API payment status: `/products/json-contract-tester-api/buyer-test.html`. This is a static status page. Automated checkout is paused; it does not connect a wallet, request a signature, display a receiving address, or initiate a payment.

## Current product boundary

The machine x402 API is technically configured but is not cleared for commercial promotion or customer payment. Provider/jurisdiction eligibility, exact production rail/receiver verification, and settlement/refund controls remain separate gates. The public buyer page must remain a no-payment status page until those gates are independently cleared and the owner explicitly approves a change.

Golden River is the active first-dollar offer: a human-reviewed review of one JSON Schema or documented contract against up to 10 redacted examples, returning a PASS/FAIL table, exact mismatch paths, and practical fixes. Its $4 USD price is a reference only; the service is inquiry-only.

## Stack

- Reown AppKit 2.0.0
- AppKit Wagmi adapter 2.0.0
- Wagmi 3
- Base mainnet (chain ID 8453), used only by the separate ownership-proof page
- Existing Cloudflare Worker ownership challenge/verify endpoints

The Reown Project ID is a public client identifier, not a private key. The production metadata origin is `https://falconprojectai-arch.github.io`.

## Build

`npm install && npm run build`

The Vite build emits `index.html` (ownership proof) and `buyer-test.html` (static, inquiry-only API status). The buyer status page must not import buyer-payment JavaScript or emit a buyer checkout bundle.
