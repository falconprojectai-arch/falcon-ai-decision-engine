# Reown AppKit wallet verification and x402 buyer checkout

This Vite multi-page browser app publishes two separate flows:
- Wallet ownership proof: `/products/json-contract-tester-api/wallet-ownership.html`
- Buyer payment test: `/products/json-contract-tester-api/buyer-test.html`

## Stack
- Reown AppKit 2.0.0
- AppKit Wagmi adapter 2.0.0
- Wagmi 3
- Base mainnet (chain ID 8453)
- Existing Cloudflare Worker SIWE-style challenge/verify endpoints
- x402 v2 browser client (`@x402/fetch`, `@x402/core`, `@x402/evm`)
- WalletConnect EIP-712 signing through the Wagmi adapter

The Reown Project ID is a public client identifier, not a private key. The production metadata origin is `https://falconprojectai-arch.github.io`.

## Security behavior
- The page only requests a wallet connection and a personal message signature.
- It never requests a transaction, token approval, seed phrase, or private key.
- The message challenge expires after five minutes and is single-use.
- The ownership page verifies the signature and requires the connected address to equal the independently pinned receiving address.
- The buyer page checks exact payment terms before signing: Base chain 8453, native USDC contract, 100000 base units, and the pinned recipient.
- The buyer page checks the settlement response and on-chain USDC Transfer event; it does not request a transaction or token approval from the payer.
- A payer using the receiver address is making a self-transfer test, not generating customer revenue.

## Reown Dashboard action
Ensure `falconprojectai-arch.github.io` is included in the project's allowed origins/domains for the supplied Reown Project ID.

## Build
`npm install && npm run build`

The Vite build emits both `index.html` (ownership proof) and `buyer-test.html` (paid API test).
