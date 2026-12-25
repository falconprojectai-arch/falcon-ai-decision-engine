const MAX_TOKEN_LENGTH = 16_384;
const MAX_AUTH_AGE_SECONDS = 10 * 60;
const CLOCK_SKEW_SECONDS = 60;

function decodePart(part) {
  if (typeof part !== 'string' || !/^[A-Za-z0-9_-]+$/.test(part)) throw new Error('jwt_malformed');
  const padded = part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - part.length % 4) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function decodeBytes(part) {
  const padded = part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - part.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function parseConfig(env) {
  const issuer = env?.ACCESS_JWT_ISSUER;
  const audience = env?.ACCESS_JWT_AUDIENCE;
  const subjects = String(env?.ACCESS_OPERATOR_SUBJECTS || '').split(',').map(x => x.trim()).filter(Boolean);
  if (typeof issuer !== 'string' || typeof audience !== 'string' || !audience ||
      subjects.length !== 2 || new Set(subjects).size !== 2) return null;
  let url;
  try { url = new URL(issuer); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !['', '/'].includes(url.pathname)) return null;
  const normalizedIssuer = url.origin;
  return { issuer: normalizedIssuer, audience, subjects: new Set(subjects), jwksUrl: normalizedIssuer + '/cdn-cgi/access/certs' };
}

/**
 * Verify a signed operator JWT using the issuer's live JWKS.
 * The issuer must explicitly emit recent auth_time and an AMR authenticator
 * value recognized by Cloudflare Access MFA matching. Standard and configured
 * custom OIDC claims may be nested in oidc_fields. Do not infer MFA from iat.
 * This module is deliberately not wired to an HTTP route.
 */
export function extractAccessAssertion(headers) {
  if (!headers || typeof headers.get !== 'function') {
    return { ok: false, reason: 'cloudflare_access_header_missing' };
  }
  const assertion = headers.get('Cf-Access-Jwt-Assertion');
  if (typeof assertion !== 'string' || !assertion.trim() ||
      assertion.length > MAX_TOKEN_LENGTH || assertion !== assertion.trim() ||
      assertion.includes(',')) {
    return { ok: false, reason: 'cloudflare_access_header_missing_or_invalid' };
  }
  return { ok: true, authorization: 'Bearer ' + assertion };
}

export async function verifyAccessOperatorToken({
  headers,
  authorization,
  env,
  nowSeconds = Math.floor(Date.now() / 1000),
  fetchImpl = fetch,
  cryptoImpl = crypto
} = {}) {
  const config = parseConfig(env);
  if (!config) return { authenticated: false, reason: 'operator_auth_not_configured' };
  if (headers !== undefined) {
    const extracted = extractAccessAssertion(headers);
    if (!extracted.ok) return { authenticated: false, reason: extracted.reason };
    if (authorization !== undefined && authorization !== extracted.authorization) {
      return { authenticated: false, reason: 'conflicting_operator_credentials' };
    }
    authorization = extracted.authorization;
  }
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ') ||
      authorization.length > MAX_TOKEN_LENGTH + 7 ||
      authorization.slice(7).includes(',')) {
    return { authenticated: false, reason: 'bearer_token_missing_or_invalid' };
  }
  const token = authorization.slice(7);
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some(part => !part)) return { authenticated: false, reason: 'jwt_malformed' };

  let header, claims;
  try {
    header = decodePart(parts[0]);
    claims = decodePart(parts[1]);
  } catch {
    return { authenticated: false, reason: 'jwt_malformed' };
  }
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid ||
      (header.typ !== undefined && header.typ !== 'JWT') ||
      (header.crit !== undefined && (!Array.isArray(header.crit) || header.crit.length > 0))) {
    return { authenticated: false, reason: 'jwt_header_rejected' };
  }

  let response, jwks;
  try {
    response = await fetchImpl(config.jwksUrl, { headers: { accept: 'application/json' } });
    if (!response?.ok) return { authenticated: false, reason: 'jwks_unavailable' };
    jwks = await response.json();
  } catch {
    return { authenticated: false, reason: 'jwks_unavailable' };
  }
  if (!Array.isArray(jwks?.keys)) return { authenticated: false, reason: 'jwks_invalid' };
  const matches = jwks.keys.filter(key => key?.kid === header.kid);
  if (matches.length !== 1) return { authenticated: false, reason: 'signing_key_not_found_or_ambiguous' };
  const jwk = matches[0];
  let modulusLength = 0;
  try {
    if (typeof jwk.n !== 'string' || !/^[A-Za-z0-9_-]+$/.test(jwk.n)) throw new Error('invalid_modulus');
    modulusLength = decodeBytes(jwk.n).length;
  } catch {
    return { authenticated: false, reason: 'signing_key_rejected' };
  }
  if (jwk.kty !== 'RSA' || modulusLength < 256 ||
      (jwk.use && jwk.use !== 'sig') || (jwk.alg && jwk.alg !== 'RS256') ||
      jwk.key_ops && !jwk.key_ops.includes('verify')) {
    return { authenticated: false, reason: 'signing_key_rejected' };
  }

  let validSignature = false;
  try {
    const key = await cryptoImpl.subtle.importKey(
      'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']
    );
    validSignature = await cryptoImpl.subtle.verify(
      'RSASSA-PKCS1-v1_5', key, decodeBytes(parts[2]),
      new TextEncoder().encode(parts[0] + '.' + parts[1])
    );
  } catch {
    return { authenticated: false, reason: 'jwt_signature_invalid' };
  }
  if (!validSignature) return { authenticated: false, reason: 'jwt_signature_invalid' };

  if (!claims || claims.iss !== config.issuer) return { authenticated: false, reason: 'jwt_issuer_invalid' };
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(config.audience)) return { authenticated: false, reason: 'jwt_audience_invalid' };
  if (!Number.isInteger(claims.exp) || claims.exp <= nowSeconds - CLOCK_SKEW_SECONDS) {
    return { authenticated: false, reason: 'jwt_expired_or_missing_exp' };
  }
  if (claims.nbf !== undefined &&
      (!Number.isInteger(claims.nbf) || claims.nbf > nowSeconds + CLOCK_SKEW_SECONDS)) {
    return { authenticated: false, reason: 'jwt_not_yet_valid' };
  }
  if (typeof claims.sub !== 'string' || !config.subjects.has(claims.sub)) {
    return { authenticated: false, reason: 'operator_subject_not_allowlisted' };
  }
  const oidcFields = claims.oidc_fields && typeof claims.oidc_fields === 'object'
    ? claims.oidc_fields : {};
  const authTime = claims.auth_time ?? oidcFields.auth_time;
  const amr = claims.amr ?? oidcFields.amr;
  if (!Number.isInteger(authTime) || authTime > nowSeconds + CLOCK_SKEW_SECONDS ||
      nowSeconds - authTime > MAX_AUTH_AGE_SECONDS) {
    return { authenticated: false, reason: 'recent_mfa_authentication_required' };
  }
  // Cloudflare Access maps MFA authenticators to RFC 8176 AMR values.
  // "mfa" itself is not a documented Access AMR value.
  const acceptedMfaMethods = new Set(['hwk', 'swk', 'otp', 'face', 'fpt', 'iris', 'retina', 'vbm']);
  if (!Array.isArray(amr) || !amr.some(method => acceptedMfaMethods.has(method))) {
    return { authenticated: false, reason: 'mfa_claim_required' };
  }

  return {
    authenticated: true,
    identity: {
      verified: true,
      subject: claims.sub,
      issuer: config.issuer,
      authLevel: 'mfa',
      authTime: new Date(authTime * 1000).toISOString(),
      email: typeof claims.email === 'string' ? claims.email : null
    }
  };
}
