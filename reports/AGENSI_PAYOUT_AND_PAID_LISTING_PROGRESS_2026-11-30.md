# Agensi Payout and Paid Listing Progress — 2026-11-30

## Completion checklist

- [x] Re-check Agensi creator payout status
- [x] Re-check all live creator listings
- [x] Review official Agensi payout documentation
- [x] Prepare a paid-listing draft
- [ ] Independently verify Zoneless identity/KYC status
- [ ] Independently verify saved Solana payout address
- [ ] Creator approval of paid-listing draft
- [ ] Publish and pass Agensi review
- [ ] Confirm first sale and settlement

## Account status (live connector response)

- creator_mode: true
- can_publish_paid: true
- payouts_connected: true
- payout_method: zoneless
- live listings: 9
- all 9 existing listings currently Free
- JSON Contract Tester: live, security approved, Free, 0 uses

The connector does not expose the saved wallet address or Zoneless identity/KYC completion state. The connected flag therefore confirms the payout method is registered, not that all identity checks are complete or that a particular wallet address is correct.

## Official payout terms

Agensi documentation says Zoneless pays creators in USDC on Solana. Each sale becomes payable 14 days after the sale; once payable balance reaches $3.50 it is released to Zoneless and then to the payout wallet saved in Zoneless. Zoneless verifies the creator on its own page. The wallet can be changed in Creator Studio → Payouts → Update wallet or details → Zoneless dashboard → Settings → Edit next to Payout wallet.

Creator share is 70% of net sale price (excluding VAT); Agensi share is 30%. USDC transfers are irreversible and the creator is responsible for supplying a wallet that can receive USDC on Solana.

Sources:
- https://www.agensi.io/docs/earnings-and-payouts
- https://www.agensi.io/terms

## Browser verification attempt

A read-only inspection of Creator Studio → Payouts was attempted, but the Browser Use service refused to start because its project has insufficient credits. No browser session was started and no account setting was changed.

## Paid product draft

Prepared a new listing draft:

- Name: API Contract Diagnostic Pro
- Draft ID: 4b1fa755-df32-49bb-b235-0e87d9ad5705
- Proposed one-time price: $4.00
- Scope: one documented JSON contract and up to 10 redacted JSON samples; path-specific structural diagnostics, unsupported-keyword disclosure, cross-sample drift observations, and actionable fixes.
- Explicit exclusions: hosted API, CI integration, full JSON Schema certification, live endpoint testing, implementation, and security audit.
- Status: DRAFT PREVIEW ONLY. Not published; awaiting creator review/approval. Agensi review would take 24–48 hours after submission.

This is a separate paid skill listing, not a price change to the existing free JSON Contract Tester listing. The existing free listing remains live.

## Revenue

No purchase or payout was observed in this check. Confirmed revenue remains $0.

## Next required user action

Open Creator Studio → Payouts → Zoneless and verify:
1. Identity verification/onboarding shows complete or enabled.
2. The payout wallet shown is the intended Solana address.
3. The displayed address is copied from the Zoneless dashboard and compared locally with the wallet address the creator controls.

Do not paste seed phrases, private keys, passwords, or recovery codes into chat. Only the public wallet address may be shared if an additional comparison is needed.
