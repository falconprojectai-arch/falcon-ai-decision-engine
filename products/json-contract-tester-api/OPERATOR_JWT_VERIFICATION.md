# Operator JWT verification adapter

Status: implemented as a standalone, fail-closed module with synthetic tests. It is
not imported by the Worker entry point and is not connected to any HTTP route.
No Access application, identity provider, operator accounts, secrets, hostname,
allowlist, D1 migration, or refund action has been configured.

## Contract

`src/operator-jwt-auth.js` accepts the Cloudflare-injected `Cf-Access-Jwt-Assertion` header (without a `Bearer ` prefix), adapts it internally, and verifies the JWT using the issuer's live JWKS. It rejects missing, malformed, oversized, comma-joined, or conflicting credential inputs. A legacy Bearer-only entry remains available for isolated unit compatibility; future HTTP routes must pass the request Headers object and must not accept client JSON identity claims.
It accepts RS256 only, requires exactly one matching `kid`, imports the RSA key
through WebCrypto, and verifies the signature before trusting any claim.

Required deployment configuration (not yet set):
- `ACCESS_JWT_ISSUER`: exact HTTPS issuer origin, such as the Cloudflare Access team issuer.
- `ACCESS_JWT_AUDIENCE`: exact audience for the dedicated internal application.
- `ACCESS_OPERATOR_SUBJECTS`: exactly two comma-separated, individually reviewed stable `sub` values.

Required signed claims:
- exact `iss`; `aud` contains the configured application audience;
- numeric `exp`, optional numeric `nbf`, bounded 60-second clock skew;
- `sub` matches one of the two configured operators;
- numeric `auth_time` no more than 10 minutes old;
- `amr` includes at least one supported MFA authenticator method: `hwk`, `swk`,
  `otp`, `face`, `fpt`, `iris`, `retina`, or `vbm`.

Cloudflare Access documentation describes these AMR authenticator values and
custom OIDC claims. Custom OIDC claims can appear under `oidc_fields`; the
verifier checks both root-level claims and that nested object. It deliberately
does not expect a literal `mfa` AMR value, which is not the documented value
set. The IdP must issue a signed, semantically trustworthy `auth_time`; if it
does not, do not substitute `iat`.

Official references:
- MFA policy and authentication-method claim behavior:
  https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/
- Supported AMR values and independent MFA:
  https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/independent-mfa/
- Custom OIDC claim mapping into Access JWT:
  https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/generic-oidc/
- Access JWT structure and validation:
  https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/

## Maker-Checker policy (implemented, not route-wired)\n\n`src/operator-maker-checker.js` accepts only identity objects returned by the verifier: `verified === true`, `authLevel === 'mfa'`, a non-empty stable `sub`, a valid authentication timestamp, and the same trusted issuer. Requester and approver must have different `sub` values. It returns the exact stable subjects to persist as `requesting_actor` and `approving_actor`; the existing `refund_approvals` table also has a database CHECK that rejects equal actor strings. This helper is pure and has no route, database, or side effect. A future route must derive both actor values from separately authenticated requests and must never accept either from request JSON.\n\nThe current refund service and Worker do not call this helper; no approval route exists. Therefore Maker-Checker is implemented as a tested policy component, not yet an active control.\n\n## Real-provider validation procedure (no token disclosure)

1. Create a dedicated, non-production Access application only after an operator
   explicitly approves the hostname and identity provider. Do not reuse the
   public Worker hostname as an unprotected admin origin.
2. Configure an exact two-identity allowlist using stable subject IDs, not an
   email-domain wildcard. Require Access MFA with the intended supported factor.
3. If the IdP's signed ID token exposes `auth_time`, map that custom OIDC claim
   through Zero Trust > Integrations > Identity providers > Edit > OIDC Claims.
   Use the provider's Test action to verify the mapped claim appears in
   `oidc_fields`. Do not add a claim merely by naming it; the upstream IdP must
   actually issue it.
4. Sign in with each operator, perform fresh MFA, and inspect only a locally
   redacted claim report. The report must show claim presence/type, AMR method
   names, age bucket, issuer, audience match, and stable subject match. Never
   paste or transmit the bearer token, signature, email, or raw claims to chat,
   logs, tickets, or public CI.
5. Verify stale authentication, password-only, unlisted subject, wrong audience,
   and direct-origin bypass all fail. Confirm JWKS rotation is handled.
6. Only after independent review may a separate internal-only approval route be
   designed. Require requester and approver to have different stable subjects.
   Do not activate any refund route as part of this verification.

## Security and test scope

Synthetic tests generate an RSA key pair locally and cover valid identity,
bad signatures, unknown/duplicate key IDs, issuer/audience mismatch, expiry,
not-before, stale/future/missing auth_time, unsupported/missing MFA method,
root and nested custom claims, unallowlisted subject, malformed bearer/JWT,
unsafe configuration, JWKS outage, and unsupported keys or algorithms.
No real operator token, secret, RPC, payment, wallet, or D1 is used.

This is not production identity assurance. No endpoint invokes this module.
A separate security review and real provider claim validation are mandatory
before any future internal route. Public x402 and order routes remain unchanged.
