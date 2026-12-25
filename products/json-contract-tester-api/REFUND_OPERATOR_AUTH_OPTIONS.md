# Refund operator authentication options

Status: architecture review only. No identity provider, Access application, operator allowlist, credential, route, or Cloudflare setting has been created or changed.

## Recommended direction

Use **Cloudflare Access in front of a dedicated internal/admin hostname**, federated to an existing OIDC identity provider that supports individual operator accounts and reports verifiable MFA evidence. This fits the existing Cloudflare Workers deployment and avoids building password storage, MFA enrollment, recovery, and account lifecycle into this API.

Configure Access to:
- Allow only two individually named operator identities (or a tightly scoped operator group). Do not allow a whole email domain.
- Require MFA for every allowed identity. Prefer a FIDO2/WebAuthn security key; keep a TOTP authenticator as a controlled backup. Do not rely on SMS as the primary second factor.
- Use a short application/session and MFA authentication duration appropriate to the approval action; target no more than 10 minutes for the high-risk approval step.
- Deny by default and remove access promptly when an operator leaves.
- Keep the public x402 validation routes separate from the internal/admin hostname.

Cloudflare documents both IdP-based MFA and independent MFA. Independent MFA can prompt for TOTP, security keys, or device biometrics without depending on the IdP's MFA policy. IdP-based MFA can require the mfa authentication method when the IdP reports it.

## Identity-provider choices

| Option | Fit | Trade-off |
|---|---|---|
| Existing managed OIDC IdP (for example Microsoft Entra ID or another provider already used by the operators) | Best first choice if it provides distinct accounts, MFA enforcement, stable sub, and auth_time/amr evidence | Depends on the claims actually emitted and the existing account/security plan |
| Cloudflare Access + Generic OIDC | Strong fit with the current Worker hosting; Access can enforce an allowlist and MFA at the edge | Must verify real token claims and ensure the internal hostname cannot bypass Access |
| Auth0 or ZITADEL Cloud via Generic OIDC | Reasonable if no managed IdP is already available; supports an external identity layer without self-hosting | Adds another service, account lifecycle, configuration, and possibly plan limits to evaluate |
| Self-hosted Keycloak | Flexible and standards-based | Not recommended for this small workflow unless an operator already maintains it; patching, backups, uptime, recovery, and exposure become our responsibility |

Do not choose or activate a provider based only on a product feature page. Before selection, confirm the actual plan, MFA methods, account recovery controls, audit logs, OIDC claim mapping, and operator availability. No new paid subscription is authorized by this review.

## Required token validation

A future Worker adapter must accept only a token issued for the dedicated internal Access application and verify:
- Signature against the live Cloudflare Access JWKS endpoint, honoring kid rotation.
- Exact expected issuer and exact application aud value.
- exp, nbf, and a bounded clock-skew policy.
- Stable operator subject (sub) against an explicit two-person allowlist. Email is a secondary display/audit attribute, not the primary identity key.
- MFA evidence from a documented, tested claim mapping. Where the IdP provides them, require recent auth_time and an amr value that represents an approved factor.
- Requester and approver must have different stable sub values.

Cloudflare's Access documentation recommends validating the Cf-Access-Jwt-Assertion header using the account/team JWKS endpoint and checking issuer, audience, expiry, and not-before. It also documents ctx.access for Workers behind Access. The future implementation must choose one supported verification path and test that direct requests to the Worker cannot bypass the Access application.

**Important claim-mapping caveat:** the existing policy module expects trusted internal claims named verified, authLevel, and authTime. Those are not automatically guaranteed by every OIDC provider or by a Cloudflare Access session. Never copy them from request JSON, infer MFA from the existence of a JWT, or treat JWT iat as proof of recent MFA. An authentication adapter may construct these internal fields only after cryptographically verifying the Access JWT and verifying the configured MFA claim/policy. If the chosen provider does not expose suitable recent-MFA evidence, revise the policy contract rather than manufacturing it.

## Deployment shape and bypass controls

- Keep public API routes and the public x402 challenge unchanged.
- Prefer a separate internal hostname/Worker route protected by a Cloudflare Access self-hosted application. Confirm the hostname is actually supported by Access before configuring it.
- Do not expose a refund-approval endpoint on the public workers.dev host unless the Worker itself independently rejects requests that did not pass the intended Access authentication path.
- Never treat ORDERS_ADMIN_TOKEN as a person identity. It is shared bearer access and cannot establish dual control. Do not reuse it for refund approval.
- Do not place IdP secrets, Access tokens, JWTs, or operator credentials in source, browser code, logs, or customer-facing evidence.
- Require CSRF protection for browser mutations, strict origin checks, rate limits, security event logging without bearer tokens, and a documented revocation/offboarding procedure.

## Official references

- Cloudflare MFA enforcement: https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/
- Cloudflare independent MFA: https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/independent-mfa/
- Cloudflare Access JWT validation: https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- Cloudflare Generic OIDC claims: https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/generic-oidc/

## Decision

Recommended architecture: Cloudflare Access + an already available managed OIDC IdP with MFA and verifiable recent-authentication claims. Do not configure anything until the operator accounts, IdP, Access team domain, internal hostname, and claim mapping are confirmed. No payment, refund, wallet, or D1 production setting is changed by this design.
