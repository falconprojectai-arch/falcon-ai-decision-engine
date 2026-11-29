# Agensi Payout and Paid Listing Progress — 2026-11-30

## Completion checklist

- [x] Re-check Agensi creator payout status
- [x] Re-check all live creator listings
- [x] Review official Agensi payout documentation
- [x] Prepare paid-listing draft
- [x] Obtain creator approval and submit paid listing
- [ ] Agensi security review and publication (submitted; pending)
- [ ] Independently verify Zoneless identity/KYC status
- [ ] Independently verify saved Solana payout address
- [ ] Confirm first sale and settlement

## Account status (live connector response before submission)

- creator_mode: true
- can_publish_paid: true
- payouts_connected: true
- payout_method: zoneless
- live listings before this submission: 9
- all 9 existing listings were Free
- JSON Contract Tester: live, security approved, Free, 0 uses

The connector does not expose the saved wallet address or Zoneless identity/KYC completion state. The connected flag confirms the payout method is registered, not that all identity checks are complete or that a particular wallet address is correct.

## Official payout terms

Agensi documentation says Zoneless pays creators in USDC on Solana. Each sale becomes payable 14 days after the sale; once payable balance reaches $3.50 it is released to Zoneless and then to the payout wallet saved in Zoneless. Zoneless verifies the creator on its own page. The wallet can be changed in Creator Studio → Payouts → Update wallet or details → Zoneless dashboard → Settings → Edit next to Payout wallet.

Creator share is 70% of net sale price (excluding VAT); Agensi share is 30%. USDC transfers are irreversible and the creator is responsible for supplying a wallet that can receive USDC on Solana.

Sources:
- https://www.agensi.io/docs/earnings-and-payouts
- https://www.agensi.io/terms

## Browser verification attempt

A read-only inspection of Creator Studio → Payouts was attempted, but the Browser Use service refused to start because its project has insufficient credits. No browser session was started and no account setting was changed.

## Paid product listing — submitted, pending review

Creator approval was received in chat to publish the reviewed draft at its proposed $4.00 one-time price. The existing draft was submitted without re-sending its files.

- Name: API Contract Diagnostic Pro
- Draft ID: 4b1fa755-df32-49bb-b235-0e87d9ad5705
- Agensi skill ID: 823731b8-02ee-4608-8b16-d31797a9accb
- Proposed one-time price: $4.00
- Submission status: submitted; pending Agensi review
- Listing URL: https://agensi.io/skills/api-contract-diagnostic-pro
- Creator dashboard: https://agensi.io/dashboard#my-skills
- Agensi response: security scan and review typically take 24–48 hours; creator will be notified when the listing goes live.
- Warnings returned by submission: none

Scope: one documented JSON contract and up to 10 redacted JSON samples; path-specific structural diagnostics, unsupported-keyword disclosure, cross-sample drift observations, and actionable fixes.

Explicit exclusions: hosted API, CI integration, full JSON Schema certification, live endpoint testing, implementation, and security audit.

This is a separate paid skill listing, not a price change to the existing free JSON Contract Tester listing. Submission is not publication: it must pass Agensi review and reach live status before it can be treated as available for purchase.

## Revenue

No purchase or payout was observed in this check. Confirmed revenue remains $0. Submission does not constitute a sale.

## Remaining manual verification

Open Creator Studio → Payouts → Zoneless and verify:
1. Identity verification/onboarding shows complete or enabled.
2. The payout wallet shown is the intended Solana address.
3. The displayed address is compared locally with the wallet address the creator controls.

Do not share seed phrases, private keys, passwords, or recovery codes in chat. Only the public wallet address may be shared if an additional comparison is needed.
