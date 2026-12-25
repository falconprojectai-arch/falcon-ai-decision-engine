# Operator JWT verification adapter

Status: implemented as standalone, fail-closed modules with synthetic tests. The
modules are not imported by the Worker entry point and are not connected to any
HTTP route. Cloudflare Access is currently not enabled for the account; read-only
GET requests to the Access applications and identity-provider APIs return HTTP
403 with `access.api.error.not_enabled`. No Access app, IdP, operator account,
secret, hostname, allowlist, D1 migration, or refund action has been configured.

## JWT contract

`src/operator-jwt-auth.js` accepts Cloudflare's injected
`Cf-Access-Jwt-Assertion` header without a `Bearer ` prefix, adapts it
internally, and verifies the JWT using the issuer's live JWKS. It rejects
missing, malformed, oversized, comma-joined, or conflicting credential
inputs. The legacy Bearer form remains only for isolated verifier compatibility;
future HTTP routes must pass the request Headers object and must not accept
client JSON identity claims.

The verifier accepts RS256 only, requires exactly one matching `kid`, imports
the RSA key through WebCrypto, and verifies the signature before trusting claims.

Required deployment configuration (not yet set):
- `ACCESS_JWT_ISSUER`: exact HTTPS issuer origin.
- `ACCESS_JWT_AUDIENCE`: exact audience for a dedicated internal application.
- `ACCESS_OPERATOR_SUBJECTS`: exactly two comma-separated, individually
  reviewed stable `sub` values.

Required signed claims:
- exact `iss`; `aud` contains the configured application audience;
- numeric `exp`, optional numeric `nbf`, bounded 60-second clock skew;
- `sub` matches one of the two configured operators;
- numeric `auth_time` no more than 10 minutes old;
- `amr` includes a supported MFA authenticator method: `hwk`, `swk`,
  `otp`, `face`, `fpt`, `iris`, `retina`, or `vbm`.

Custom OIDC claims can appear under `oidc_fields`; the verifier checks both
root-level claims and that nested object. It deliberately does not expect a
literal `mfa` AMR value. The IdP must issue a signed, semantically trustworthy
`auth_time`; do not substitute `iat`.

Official references:
- https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/
- https://developers.cloudflare.com/cloudflare-one/access-controls/independent-mfa/
- https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/generic-oidc/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/

## Maker-Checker design (implemented, not route-wired)

`src/operator-maker-checker.js` exposes two boundary operations:
- `authenticateOperatorRequest` verifies the current HTTP request using only
  the Cloudflare assertion header.
- `authorizeMakerCheckerApprovalRequest` loads no data itself; its caller must
  supply the requester subject read from the immutable server-side approval
  record. It independently verifies the checker from the *separate approval
  HTTP request* and rejects a matching subject.

The requester identity must be persisted when the approval request is created.
The later approval route must load that immutable subject from D1, call
`authorizeMakerCheckerApprovalRequest` with the current request headers, and
persist the returned actor IDs. Neither actor may come from request JSON. The
database CHECK constraint rejecting equal requester/approver IDs remains a
second enforcement layer. Never treat a client-created object with
`verified: true` as authentication evidence.

No approval route exists and the Worker does not invoke these helpers. This is
a tested policy and boundary component, not an active Production control.
Do not wire or expose routes until Access is enabled, actual claims from both
operators have been independently validated, and a separately approved
internal hostname is protected against direct-origin bypass. The shared
`ORDERS_ADMIN_TOKEN` is not a substitute for individual operator identity.

## Real-provider validation procedure (no token disclosure)

1. The account owner enables Cloudflare Access and approves a dedicated
   non-production internal hostname and app. Do not reuse the public Worker
   hostname as an unprotected admin origin.
2. Configure an exact two-identity allowlist using stable subject IDs and
   require Access MFA.
3. If the IdP's signed ID token exposes `auth_time`, map that custom OIDC claim
   into Access JWT claims. Confirm it appears in the expected claim location.
4. Each operator signs in separately and performs fresh MFA. Inspect only a
   local redacted diagnostic: claim presence/type, AMR method names, age bucket,
   issuer, audience match, and stable subject match. Never disclose raw JWTs,
   signatures, email addresses, or raw claims.
5. Verify stale authentication, password-only, unlisted subject, wrong
   audience, invalid signature, JWKS rotation, and direct-origin bypass fail.
6. Only after independent review may a dedicated internal approval route be
   proposed. Keep refund routes disabled until separately authorized.

## Security and test scope

Synthetic tests generate an RSA key pair locally and cover valid identity,
Cloudflare assertion extraction, malformed/missing/conflicting headers, bad
signatures, unknown/duplicate key IDs, issuer/audience mismatch, expiry,
not-before, stale/future/missing `auth_time`, unsupported/missing MFA method,
root and nested custom claims, unallowlisted subjects, unsafe configuration,
JWKS outage, unsupported keys/algorithms, Maker-Checker distinct subjects,
same-subject rejection, and concurrent policy evaluation.

No real operator token, secret, RPC, payment, wallet, or D1 is used. This is not
production identity assurance. A separate security review and real provider
claim validation are mandatory before any future internal route. Public x402
and order routes remain unchanged.


## Internal route host gate (implemented, not route-wired)

`src/internal-route-guard.js` adds a fail-closed gate for future internal-only
Worker handlers. It requires:
- an explicitly configured `INTERNAL_OPERATOR_HOSTNAME` containing one exact
  DNS hostname (no scheme, path, port, userinfo, localhost, or workers.dev);
- the incoming request URL to use HTTPS and that exact hostname; and
- a separately verified Cloudflare Access assertion for an allowlisted operator.

Requests through the public `workers.dev` hostname, any other hostname, HTTP,
missing configuration, or missing/invalid Access assertion are denied. Unknown
internal routes should return 404; failed operator authentication returns 401.
The guard does not trust `Host` supplied in JSON, caller identity fields, or
shared admin tokens.

This host gate is only one layer. Before route wiring, the account owner must
disable the public `workers.dev` route (or otherwise prove it cannot expose
internal handlers), configure the dedicated custom hostname behind a Cloudflare
Access application, and verify that the Worker cannot be reached through an
unprotected alternate hostname. The code-level hostname check is not a
substitute for edge Access policy or origin configuration. The hostname is
currently unset and Cloudflare Access remains disabled, so no route is wired.

New synthetic tests cover exact-host success with a signed operator assertion,
workers.dev bypass rejection even when an assertion is present, wrong-host and
HTTP rejection, missing assertion, and invalid/missing/unsafe hostname config.
