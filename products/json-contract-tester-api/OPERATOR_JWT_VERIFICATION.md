# Operator JWT verification adapter

Status: implemented as a standalone, fail-closed module with synthetic tests. It is
not imported by the Worker entry point and is not connected to any HTTP route.
No Access application, identity provider, operator accounts, secrets, hostname,
allowlist, D1 migration, or refund action has been configured.

## Contract

`src/operator-jwt-auth.js` verifies a Bearer JWT using the issuer's live JWKS.
It accepts RS256 only, requires exactly one matching `kid`, imports the RSA key
through WebCrypto, and verifies the signature before trusting any claim.

Required deployment configuration (not yet set):
- `ACCESS_JWT_ISSUER`: exact HTTPS issuer origin, such as the Cloudflare Access team issuer.
- `ACCESS_JWT_AUDIENCE`: exact audience for the dedicated internal application.
- `ACCESS_OPERATOR_SUBJECTS`: exactly two comma-separated, individually reviewed stable `sub` values.

Required signed claims:
- exact `iss`; `aud` contains the configured audience;
- numeric `exp`, optional numeric `nbf`, bounded 60-second clock skew;
- `sub` matches one of the two configured operators;
- numeric `auth_time` no more than 10 minutes old;
- `amr` array contains literal `mfa`.

The module does not treat `iat`, email-domain membership, a shared admin token,
request JSON, or mere JWT presence as MFA or identity proof. It returns the trusted
identity shape consumed by the existing dual-control policy only after verification.

## Important provider-claim gate

Cloudflare Access JWTs do not universally guarantee `auth_time` and an `amr`
claim with the literal `mfa` value. Before using this adapter, inspect a real,
redacted token from the selected IdP/Access configuration and prove that the
issuer signs these claims with the intended semantics. If not, do not synthesize
them from `iat` or policy assumptions; select a provider/claim-mapping design
that can attest recent MFA, then revise and independently review this contract.

## Security and test scope

Synthetic tests generate an RSA key pair locally and cover valid identity,
bad signatures, unknown/duplicate key IDs, issuer/audience mismatch, expiry,
not-before, stale/future/missing auth_time, missing MFA, unallowlisted subject,
malformed bearer/JWT, unsafe configuration, JWKS outage, and unsupported keys
or algorithms. No real operator token, secret, RPC, payment, wallet, or D1 is used.

This is not production identity assurance. No endpoint invokes this module.
A separate security review and real provider claim validation are mandatory
before any future internal route. Public x402 and order routes remain unchanged.
