# Golden River payment operations — fail-closed runbook

Status: **PAYMENTS PAUSED / INQUIRY ONLY**
Last reviewed: 2026-12-02

This document is an operator procedure, not authorization to accept funds. The $4 USD amount is a reference price only. No payment address, token/network instructions, checkout, or transfer request may be shown while any gate below is open.

## 1. Hard stop conditions

Keep payment paused if any of the following is true:

- The owner-controlled receiving destination has not been independently verified.
- The exact chain/network and token contract have not been independently verified.
- The public payment page, order intake, reconciliation record, and refund procedure have not been tested end to end.
- The operator cannot independently inspect the chain data from a trusted explorer or node.
- The operator cannot safely return funds to the original payer if a refund is required.

Never reuse a historical address, infer ownership from a prior message, infer USDC/USDT equivalence, or treat a transaction hash, screenshot, form, or wallet balance as proof by itself. Never transfer tokens, approve spending, top up, or request a customer transfer as a test. A separately approved one-time message signature may be used only for the receiving-wallet control check described below; it is not a payment test.

## 2. Receiving-destination verification

Required evidence must establish all three values together:

1. The exact receiving address.
2. The exact chain ID/network.
3. The exact token contract address (not a ticker or token name).

Acceptable evidence must come from an independently authenticated, owner-controlled source that can attest to the address and its control without moving funds. Record the evidence source, verification date, verifier, and exact values in a restricted operator record; never publish secrets or private account material.

**Important limitation:** a screenshot of a self-custody wallet's address page, a copied address, or a public explorer page does not prove private-key control. A one-time EIP-191 personal-message signature can prove control of the private key for the stated address at signing time, but it does not prove legal/beneficial ownership, authorize payment, or permit token transfers. The project owner has explicitly authorized this message-only proof for the submitted receiving address. Never request a seed phrase, private key, transaction signature, token approval, or transfer.

### 2.1 Non-signing wallet connection — evaluated, not accepted as ownership proof

A dapp can request account exposure through EIP-1193 `eth_requestAccounts` (MetaMask documents this as an opt-in permission request), or establish a WalletConnect session whose approved namespace exposes the selected account. These flows can be designed to request only account access and chain identification; they do not inherently require a transaction or message-signing request.

However, this is **wallet-authorized address disclosure, not cryptographic proof of private-key possession or legal/beneficial ownership**. The address is returned by the wallet/provider interface, and EIP-1193 explicitly treats the provider as a communication interface rather than the private-key manager. WalletConnect session approval similarly exposes accounts and approved RPC methods; it is not itself a signature over a Golden River challenge.

If a future connection flow is implemented, it must:
- Start only after a deliberate user click; never auto-connect on page load.
- Request only account exposure and read-only chain information. Do not request `personal_sign`, `eth_sign`, `eth_signTypedData`, `eth_sendTransaction`, `eth_signTransaction`, token approvals, or any write method.
- Request no spending permissions, token allowance, or transaction capability.
- Display the returned address and chain to the user for comparison; require explicit confirmation that this is the intended receiving account.
- Record provider type, connection/session status, returned address, chain ID, timestamp, and the fact that the assurance level is **wallet connection / address disclosure only**.
- Treat provider data as untrusted input; validate address format and chain ID independently.
- Disconnect/revoke the session when no longer needed and provide a clear disconnect control.
- Never label this result “ownership verified” or use it alone to close the payment gate.

**Decision for the current project:** a no-sign connection is only an address/chain consistency check and does **not** satisfy the control gate. The owner-approved message-only flow may be used as a separate proof: first obtain a fresh challenge from the official project origin; verify the returned address exactly matches the submitted receiver, chain ID is 8453, purpose is `wallet_ownership_proof_only`, and `paymentAuthorized` is `false`; then show the exact message to the owner for review in their wallet. Verify the resulting signature server-side against that exact message and address, consume the nonce once, and record the evidence privately. If any field differs, the challenge is unavailable, or the owner declines, stop without signing. This proof still does not close the payment gate by itself: exact token/network, order ledger, reconciliation, delivery, and refund controls must also pass. No signature has been requested or received in this change.

After owner control is independently established, verify the token contract and chain separately from the token issuer's authoritative documentation and a trusted chain explorer. Do not assume a token ticker identifies a contract. A reviewer must compare the values character-for-character.

## 3. Manual order acceptance

For every inquiry:

1. Assign a unique internal order reference. Do not request payment.
2. Confirm in writing: one contract, up to 10 redacted payloads, expected schema/dialect, output format, delivery timing, $4 USD reference price, and limitations.
3. Reject or request sanitized replacements for secrets, credentials, personal data, payment data, or confidential production payloads.
4. Send a written scope and quote only after the review materials are complete.
5. Accept the order only after the payment gate is closed (all verification and operational tests approved) and the customer has explicitly accepted the scope and payment instructions.
6. Store the order record in an owner-controlled, backed-up system. Browser localStorage is a convenience copy only, not an authoritative shared ledger.

## 4. Independent payment reconciliation

Do not mark an order paid from a customer-provided TxID or screenshot alone. Independently retrieve the transaction and verify:

- Correct chain/network and successful execution status.
- Exact token contract address.
- Exact recipient equals the approved owner-controlled destination.
- Exact amount equals the written quote; account for token decimals.
- Transaction is not already assigned to another order.
- Block number and confirmation depth meet the operator's documented threshold.
- Network/platform fees and any deductions are recorded.
- Net settled amount is calculated and recorded.
- Evidence URL/source, check timestamp, and reviewer are recorded.

Only then may the order move to **Paid — manually verified**. Record the raw transaction hash and independent evidence reference, but do not treat the hash itself as evidence.

## 5. Delivery and close-out

1. Start the delivery clock only after payment is independently verified and complete redacted materials are received.
2. Perform the bounded structural review; disclose unsupported schema features as NOT EVALUATED.
3. Deliver the findings to the agreed customer contact.
4. Record delivery timestamp, report reference, and customer acknowledgement.
5. Delete temporary payload copies when no longer needed and consistent with applicable retention obligations.
6. Record gross amount, fees, net amount, and any refund/dispute status separately.

## 6. Refund procedure

Before accepting payment, the operator must be able to:

1. Identify the original payer and original asset/network from independently verified transaction data.
2. Confirm the refund amount and destination with the customer through the established order channel.
3. Check the destination/network/token carefully; do not infer a refund address from a TxID.
4. Obtain any required owner approval and ensure sufficient available funds without asking the customer to send more.
5. Execute the refund only after the payment route is authorized and the refund is explicitly approved.
6. Independently verify the refund transaction, recipient, asset, amount, chain, confirmations, and fees.
7. Mark **Refunded** only after independent verification; otherwise keep **Refund pending**.
8. Preserve the audit record and notify the customer.

If the operator cannot safely refund the original payment rail, do not accept the order.

## 7. Safe pre-activation test plan

Use synthetic records only; no live transfer, signature, top-up, or real customer funds.

- Create a dummy inquiry and unique order reference.
- Confirm the order remains inquiry-only and no payment instructions appear.
- Test duplicate transaction-hash rejection.
- Test wrong-chain, wrong-token, wrong-recipient, wrong-amount, insufficient-confirmation, and missing-evidence cases; each must fail closed.
- Test that a synthetic fully populated record can traverse the internal reconciliation state machine without being represented as real revenue.
- Test refund-pending and refund-complete states with synthetic data.
- Verify backup/export and restore, access control, and audit history.
- Confirm that a browser-local ledger is not mistaken for a shared system.

A successful synthetic test validates software behavior only. It does not verify wallet ownership, a live payment rail, or real settlement.

## 8. Current gate result

- Owner-controlled receiver: **NOT VERIFIED**
- Exact chain/token rail for customer settlement: **NOT VERIFIED**
- Shared authoritative order ledger: **NOT LIVE**
- End-to-end order/reconciliation/refund workflow: **NOT TESTED**
- Payment authorization: **NO**
- Public state: **INQUIRY ONLY**

Do not change payment settings or enable checkout until every gate is independently evidenced and explicitly approved by the owner.
