import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign as signBytes } from 'node:crypto';
import { webcrypto } from 'node:crypto';
import { verifyAccessOperatorToken } from '../src/operator-jwt-auth.js';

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
