import { verifyAccessOperatorToken } from './operator-jwt-auth.js';

/**
 * Domain-level Maker-Checker policy. Never accept caller-supplied identity
 * objects at an HTTP boundary; use verifyMakerCheckerRequests below.
 */
export function validateMakerChecker({ requester, approver } = {}) {
  const valid = identity => identity &&
    identity.verified === true &&
    identity.authLevel === 'mfa' &&
    typeof identity.subject === 'string' &&
    identity.subject.trim().length > 0 &&
    typeof identity.issuer === 'string' &&
    typeof identity.authTime === 'string' &&
    Number.isFinite(Date.parse(identity.authTime));
  if (!valid(requester) || !valid(approver)) {
    return { allowed: false, reason: 'two_verified_mfa_operators_required' };
  }
  if (requester.issuer !== approver.issuer) {
    return { allowed: false, reason: 'operator_issuer_mismatch' };
  }
  if (requester.subject === approver.subject) {
    return { allowed: false, reason: 'maker_checker_separation_required' };
  }
  return {
    allowed: true,
    requestingActor: requester.subject,
    approvingActor: approver.subject
  };
}

/**
 * Strict HTTP-boundary composition: both operator identities are derived
 * exclusively from independently verified Cloudflare Access assertion headers.
 * No Authorization fallback, request-body subject, or shared admin token.
 */
export async function verifyMakerCheckerRequests({
  requesterHeaders,
  approverHeaders,
  env,
  nowSeconds,
  fetchImpl,
  cryptoImpl
} = {}) {
  if (!requesterHeaders || !approverHeaders) {
    return { allowed: false, reason: 'two_access_assertion_headers_required' };
  }
  const options = { env, nowSeconds, fetchImpl, cryptoImpl };
  const [requesterResult, approverResult] = await Promise.all([
    verifyAccessOperatorToken({ ...options, headers: requesterHeaders }),
    verifyAccessOperatorToken({ ...options, headers: approverHeaders })
  ]);
  if (!requesterResult.authenticated || !approverResult.authenticated) {
    return {
      allowed: false,
      reason: 'operator_authentication_failed',
      requesterReason: requesterResult.authenticated ? null : requesterResult.reason,
      approverReason: approverResult.authenticated ? null : approverResult.reason
    };
  }
  return validateMakerChecker({
    requester: requesterResult.identity,
    approver: approverResult.identity
  });
}
