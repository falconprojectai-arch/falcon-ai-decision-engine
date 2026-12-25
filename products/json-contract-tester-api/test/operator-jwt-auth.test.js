import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign as signBytes } from 'node:crypto';
import { webcrypto } from 'node:crypto';
import { verifyAccessOperatorToken } from '../src/operator-jwt-auth.js';
import { authenticateOperatorRequest, authorizeMakerCheckerApprovalRequest } from '../src/operator-maker-checker.js';
import { authorizeInternalOperatorRoute } from '../src/internal-route-guard.js';

const ISSUER = 'https://falcon-team.cloudflareaccess.com';
const AUDIENCE = 'refund-admin-app-audience';
const NOW = 1_798_219_200;
const env = {
  ACCESS_JWT_ISSUER: ISSUER,
  ACCESS_JWT_AUDIENCE: AUDIENCE,
  ACCESS_OPERATOR_SUBJECTS: 'operator-maker,operator-checker'
};
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key-1', use: 'sig', alg: 'RS256', key_ops: ['verify'] };

function b64url(value) {
  return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
}
function makeToken(overrides = {}, key = privateKey, headerOverrides = {}) {
  const header = { alg: 'RS256', typ: 'JWT', kid: 'test-key-1', ...headerOverrides };
  const claims = {
    iss: ISSUER, aud: AUDIENCE, sub: 'operator-maker',
    iat: NOW - 30, auth_time: NOW - 30, exp: NOW + 300,
    nbf: NOW - 30, amr: ['pwd', 'otp'], email: 'operator@example.test',
    ...overrides
  };
  const input = b64url(header) + '.' + b64url(claims);
  const signature = signBytes('RSA-SHA256', Buffer.from(input), key).toString('base64url');
  return input + '.' + signature;
}
function fetchJwks(keys = [jwk], status = 200) {
  return async url => {
    assert.equal(url, ISSUER + '/cdn-cgi/access/certs');
    return { ok: status === 200, json: async () => ({ keys }) };
  };
}
async function verify(token = makeToken(), options = {}) {
  return verifyAccessOperatorToken({
    authorization: 'Bearer ' + token, env, nowSeconds: NOW,
    fetchImpl: fetchJwks(), cryptoImpl: webcrypto, ...options
  });
}

test('accepts a signed, allowlisted, recent MFA operator JWT and returns trusted identity claims', async () => {
  const result = await verify();
  assert.equal(result.authenticated, true);
  assert.deepEqual(result.identity, {
    verified: true, subject: 'operator-maker', issuer: ISSUER,
    authLevel: 'mfa', authTime: new Date((NOW - 30) * 1000).toISOString(),
    email: 'operator@example.test'
  });
});

test('rejects invalid signatures, unknown and ambiguous key IDs', async () => {
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  assert.equal((await verify(makeToken({}, other.privateKey))).reason, 'jwt_signature_invalid');
  assert.equal((await verify(makeToken({}, privateKey, { kid: 'unknown' }))).reason, 'signing_key_not_found_or_ambiguous');
  assert.equal((await verify(makeToken(), { fetchImpl: fetchJwks([jwk, jwk]) })).reason, 'signing_key_not_found_or_ambiguous');
});

test('rejects wrong issuer, audience, expiry and not-before claims', async () => {
  assert.equal((await verify(makeToken({ iss: 'https://attacker.example' }))).reason, 'jwt_issuer_invalid');
  assert.equal((await verify(makeToken({ aud: 'other-app' }))).reason, 'jwt_audience_invalid');
  assert.equal((await verify(makeToken({ exp: NOW - 61 }))).reason, 'jwt_expired_or_missing_exp');
  assert.equal((await verify(makeToken({ exp: null }))).reason, 'jwt_expired_or_missing_exp');
  assert.equal((await verify(makeToken({ nbf: NOW + 120 }))).reason, 'jwt_not_yet_valid');
});

test('rejects stale, future and missing MFA authentication evidence', async () => {
  assert.equal((await verify(makeToken({ auth_time: NOW - 601 }))).reason, 'recent_mfa_authentication_required');
  assert.equal((await verify(makeToken({ auth_time: NOW + 120 }))).reason, 'recent_mfa_authentication_required');
  assert.equal((await verify(makeToken({ auth_time: undefined }))).reason, 'recent_mfa_authentication_required');
  assert.equal((await verify(makeToken({ amr: ['pwd'] }))).reason, 'mfa_claim_required');
  assert.equal((await verify(makeToken({ amr: 'otp' }))).reason, 'mfa_claim_required');
  assert.equal((await verify(makeToken({ amr: ['pwd', 'sms'] }))).reason, 'mfa_claim_required');
});

test('rejects subjects outside the two-person allowlist and invalid bearer input', async () => {
  assert.equal((await verify(makeToken({ sub: 'unlisted' }))).reason, 'operator_subject_not_allowlisted');
  assert.equal((await verifyAccessOperatorToken({ authorization: 'Basic abc', env, fetchImpl: fetchJwks() })).reason, 'bearer_token_missing_or_invalid');
  assert.equal((await verifyAccessOperatorToken({ authorization: 'Bearer a.b.c', env, fetchImpl: fetchJwks() })).reason, 'jwt_malformed');
});

test('fails closed for missing or unsafe deployment configuration and unavailable JWKS', async () => {
  assert.equal((await verifyAccessOperatorToken({ authorization: 'Bearer a.b.c', env: { ...env, ACCESS_OPERATOR_SUBJECTS: 'one' } })).reason, 'operator_auth_not_configured');
  assert.equal((await verifyAccessOperatorToken({ authorization: 'Bearer a.b.c', env: { ...env, ACCESS_JWT_ISSUER: 'http://insecure.example' } })).reason, 'operator_auth_not_configured');
  assert.equal((await verify(makeToken(), { fetchImpl: fetchJwks([jwk], 503) })).reason, 'jwks_unavailable');
  assert.equal((await verify(makeToken(), { fetchImpl: async () => { throw new Error('offline'); } })).reason, 'jwks_unavailable');
});

test('rejects non-RSA signing keys and unsupported JWT algorithms', async () => {
  const ecKey = { ...jwk, kty: 'EC' };
  const weakRsa = generateKeyPairSync('rsa', { modulusLength: 1024 });
  const weakJwk = { ...weakRsa.publicKey.export({ format: 'jwk' }), kid: 'test-key-1', use: 'sig', alg: 'RS256', key_ops: ['verify'] };
  assert.equal((await verify(makeToken(), { fetchImpl: fetchJwks([ecKey]) })).reason, 'signing_key_rejected');
  assert.equal((await verify(makeToken(), { fetchImpl: fetchJwks([weakJwk]) })).reason, 'signing_key_rejected');
  assert.equal((await verify(makeToken(), { fetchImpl: fetchJwks([{ ...jwk, n: '***' }]) })).reason, 'signing_key_rejected');
  assert.equal((await verify(makeToken({}, privateKey, { crit: ['b64'] }))).reason, 'jwt_header_rejected');
  assert.equal((await verify(makeToken({}, privateKey, { alg: 'HS256' }))).reason, 'jwt_header_rejected');
  assert.equal((await verify(makeToken({}, privateKey, { alg: 'none' }))).reason, 'jwt_header_rejected');
});

test('accepts Cloudflare custom OIDC auth_time and AMR claims nested in oidc_fields', async () => {
  const result = await verify(makeToken({
    auth_time: undefined,
    amr: undefined,
    oidc_fields: { auth_time: NOW - 20, amr: ['pwd', 'hwk'] }
  }));
  assert.equal(result.authenticated, true);
  assert.equal(result.identity.authTime, new Date((NOW - 20) * 1000).toISOString());
});

test('rejects custom OIDC MFA claims that are stale or use unsupported methods', async () => {
  assert.equal((await verify(makeToken({
    auth_time: undefined, amr: undefined,
    oidc_fields: { auth_time: NOW - 601, amr: ['pwd', 'otp'] }
  }))).reason, 'recent_mfa_authentication_required');
  assert.equal((await verify(makeToken({
    auth_time: undefined, amr: undefined,
    oidc_fields: { auth_time: NOW - 10, amr: ['pwd', 'sms'] }
  }))).reason, 'mfa_claim_required');
});

test('accepts Cloudflare Cf-Access-Jwt-Assertion header without Bearer prefix', async () => {
  const token = makeToken();
  const headers = new Headers({ 'Cf-Access-Jwt-Assertion': token });
  const result = await verifyAccessOperatorToken({ headers, env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto });
  assert.equal(result.authenticated, true);
  assert.equal(result.identity.subject, 'operator-maker');
});

test('rejects missing, malformed, oversized, comma-joined and conflicting Access assertion headers', async () => {
  const missing = await verifyAccessOperatorToken({ headers: new Headers(), env, nowSeconds: NOW });
  assert.equal(missing.reason, 'cloudflare_access_header_missing_or_invalid');
  for (const value of ['', 'not-a-jwt', 'a'.repeat(16385), makeToken() + ',' + makeToken()]) {
    const result = await verifyAccessOperatorToken({ headers: new Headers({ 'Cf-Access-Jwt-Assertion': value }), env, nowSeconds: NOW });
    assert.equal(result.authenticated, false);
  }
  const conflict = await verifyAccessOperatorToken({
    headers: new Headers({ 'Cf-Access-Jwt-Assertion': makeToken() }),
    authorization: 'Bearer ' + makeToken({ sub: 'operator-checker' }),
    env, nowSeconds: NOW
  });
  assert.equal(conflict.reason, 'conflicting_operator_credentials');
});

test('Maker-Checker uses separate authenticated requests and records distinct stable subjects', async () => {
  const requestResult = await authenticateOperatorRequest({
    headers: new Headers({ 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-maker' }) }),
    env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(requestResult.authenticated, true);
  const persistedRequesterSubject = requestResult.identity.subject;

  const approval = await authorizeMakerCheckerApprovalRequest({
    requesterSubject: persistedRequesterSubject,
    headers: new Headers({ 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-checker' }) }),
    env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.deepEqual(approval, {
    allowed: true,
    requestingActor: 'operator-maker',
    approvingActor: 'operator-checker'
  });
});

test('Maker-Checker rejects same actor, missing assertion, invalid checker and forged body-only identity', async () => {
  const same = await authorizeMakerCheckerApprovalRequest({
    requesterSubject: 'operator-maker',
    headers: new Headers({ 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-maker' }) }),
    env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(same.allowed, false);
  assert.equal(same.reason, 'maker_checker_separation_required');

  const missing = await authorizeMakerCheckerApprovalRequest({
    requesterSubject: 'operator-maker',
    headers: new Headers(),
    env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(missing.allowed, false);
  assert.equal(missing.reason, 'operator_authentication_failed');

  const invalid = await authorizeMakerCheckerApprovalRequest({
    requesterSubject: 'operator-maker',
    headers: new Headers({ 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'unknown-operator' }) }),
    env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(invalid.allowed, false);
  assert.equal(invalid.authReason, 'operator_subject_not_allowlisted');

  // Extra Authorization/body identity inputs are not accepted by this boundary API.
  const forged = await authorizeMakerCheckerApprovalRequest({
    requesterSubject: 'operator-maker',
    headers: new Headers(),
    authorization: 'Bearer ' + makeToken({ sub: 'operator-checker' }),
    approverIdentity: { verified: true, subject: 'operator-checker', issuer: ISSUER, authLevel: 'mfa', authTime: new Date(NOW * 1000).toISOString() },
    env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(forged.allowed, false);
});


test('concurrent approval requests remain isolated and cannot bypass maker-checker separation', async () => {
  const headersFor = sub => new Headers({ 'Cf-Access-Jwt-Assertion': makeToken({ sub }) });
  const results = await Promise.all([
    authorizeMakerCheckerApprovalRequest({
      requesterSubject: 'operator-maker', headers: headersFor('operator-checker'),
      env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
    }),
    authorizeMakerCheckerApprovalRequest({
      requesterSubject: 'operator-maker', headers: headersFor('operator-maker'),
      env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
    }),
    authorizeMakerCheckerApprovalRequest({
      requesterSubject: 'operator-checker', headers: headersFor('operator-maker'),
      env, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
    })
  ]);
  assert.deepEqual(results.map(x => x.allowed), [true, false, true]);
  assert.equal(results[1].reason, 'maker_checker_separation_required');
});


test('internal route guard requires the exact HTTPS hostname and a verified Access operator', async () => {
  const internalEnv = { ...env, INTERNAL_OPERATOR_HOSTNAME: 'ops.example.test' };
  const allowed = await authorizeInternalOperatorRoute({
    request: new Request('https://ops.example.test/internal/refunds', {
      headers: { 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-checker' }) }
    }),
    env: internalEnv, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.identity.subject, 'operator-checker');

  const directWorker = await authorizeInternalOperatorRoute({
    request: new Request('https://json-contract-tester-api.falcon-project-ai.workers.dev/internal/refunds', {
      headers: { 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-checker' }) }
    }),
    env: internalEnv, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.deepEqual(directWorker, {
    allowed: false, status: 404, reason: 'internal_route_unavailable'
  });

  const wrongHost = await authorizeInternalOperatorRoute({
    request: new Request('https://attacker.example/internal/refunds', {
      headers: { 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-checker' }) }
    }),
    env: internalEnv, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(wrongHost.status, 404);

  const http = await authorizeInternalOperatorRoute({
    request: new Request('http://ops.example.test/internal/refunds', {
      headers: { 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-checker' }) }
    }),
    env: internalEnv, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.equal(http.status, 404);

  const noAssertion = await authorizeInternalOperatorRoute({
    request: new Request('https://ops.example.test/internal/refunds'),
    env: internalEnv, nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
  });
  assert.deepEqual(noAssertion, {
    allowed: false, status: 401, reason: 'operator_authentication_failed'
  });
});

test('internal route guard fails closed for missing, unsafe and workers.dev host configuration', async () => {
  const request = new Request('https://ops.example.test/internal/refunds', {
    headers: { 'Cf-Access-Jwt-Assertion': makeToken({ sub: 'operator-checker' }) }
  });
  for (const hostname of [undefined, '', 'ops.example.test/path', 'ops.example.test:443',
    'api.workers.dev', 'localhost', 'not a hostname']) {
    const result = await authorizeInternalOperatorRoute({
      request,
      env: { ...env, INTERNAL_OPERATOR_HOSTNAME: hostname },
      nowSeconds: NOW, fetchImpl: fetchJwks(), cryptoImpl: webcrypto
    });
    assert.equal(result.allowed, false);
    assert.equal(result.status, 404);
    assert.equal(result.reason, 'internal_route_unavailable');
  }
});
