# Wallet ownership verification (Reown AppKit)

This is a Vite-built browser app embedded at the existing public URL:
`/products/json-contract-tester-api/wallet-ownership.html`.

## Stack
- Reown AppKit 2.0.0
- AppKit Wagmi adapter 2.0.0
- Wagmi 3
- Base mainnet (chain ID 8453)
- Existing Cloudflare Worker SIWE-style challenge/verify endpoints

The Reown Project ID is a public client identifier, not a private key. The production metadata origin is `https://falconprojectai-arch.github.io`.

## Security behavior
- The page only requests a wallet connection and a personal message signature.
- It never requests a transaction, token approval, seed phrase, or private key.
- The message challenge expires after five minutes and is single-use.
- The API verifies the signature and requires the connected address to equal the independently pinned receiving address.
- Verification does not create a session or enable payments.

## Reown Dashboard action
Ensure `falconprojectai-arch.github.io` is included in the project's allowed origins/domains for the supplied Reown Project ID.

## Build
`npm install && npm run build`
