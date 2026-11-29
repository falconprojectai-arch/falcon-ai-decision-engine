# Agensi Payout Readiness — 2026-11-30

## Result

Agensi's authenticated creator-status endpoint now reports:

- `creator_mode: true`
- `can_publish_paid: true`
- `payouts_connected: true`
- `payout_method: zoneless`
- `skills_by_status.live: 9`

This is a confirmed change from the previous blocked state. Agensi now recognizes a connected Zoneless payout method and enables paid-skill publishing.

## Payout route

Agensi's current payout documentation identifies Zoneless as its USDC-on-Solana payout route for creators outside Stripe-supported regions. The creator share is 70% of net sale price (excluding VAT/tax); Agensi retains 30%. USDC earnings become payable 14 days after each sale, and are released when the payable balance reaches at least $3.50, at the next payout run.

Sources:
- https://www.agensi.io/docs/earnings-and-payouts
- https://www.agensi.io/terms

## Current listings

The authenticated `my_skills` endpoint returned 9 live, security-approved listings. All 9 are currently Free, including JSON Contract Tester. Therefore, paid publishing is enabled at account level, but no existing listing has yet been converted to paid.

All 9 listings currently show 0 uses except Lead Follow-up Strategist (3 uses). No sales or payout were reported by this check.

## Verification limits / remaining gates

- The connector confirms `payouts_connected=true` and `payout_method=zoneless`; it does not expose the saved payout wallet address or Zoneless identity-verification state in this response.
- The Solana address discussed separately has not been independently confirmed as the wallet saved in Zoneless.
- No test payout or on-chain transfer was initiated.
- No paid listing was changed or published during this check.
- No revenue is confirmed; revenue remains $0 until a buyer purchase and subsequent settlement are independently verified.

## Next actions

1. In Creator Studio → Payouts / Zoneless, verify the saved payout wallet is the intended Solana address and that Zoneless onboarding is fully enabled.
2. Confirm the wallet supports native USDC on Solana.
3. Prepare and review a truthful paid listing, then publish only after pricing and scope are approved.
4. For any first sale, verify the Agensi earnings record and the eventual Solana transaction signature, token, amount, and destination before recording revenue.

## Status

**Payout setup: CONNECTED (Agensi-reported). Paid publishing: ENABLED. Wallet destination: NOT INDEPENDENTLY VERIFIED. Paid listing: NONE. Confirmed revenue: $0.**
