import { verifyAccessOperatorToken } from './operator-jwt-auth.js';

/**
 * Authenticate the current HTTP request only from Cloudflare's injected
 * assertion. No Authorization fallback, shared admin token, or body identity.
 */
export async function authenticateOperatorRequest({
  headers, env, nowSeconds, fetchImpl, cryptoImpl
} = {}) {
  if (!headers) return { authenticated: false, reason: 'cloudflare_access_header_missing' };
  return verifyAccessOperatorToken({ headers, env, nowSeconds, fetchImpl, cryptoImpl });
}

function comparePersistedMakerWithVerifiedChecker(requesterSubject, approverIdentity) {
  if (typeof requesterSubject !== 'string' || !requesterSubject.trim() ||
      !approverIdentity || approverIdentity.verified !== true ||
      approverIdentity.authLevel !== 'mfa' ||
      typeof approverIdentity.subject !== 'string' || !approverIdentity.subject.trim() ||
      typeof approverIdentity.issuer !== 'string' ||
      typeof approverIdentity.authTime !== 'string' ||
      !Number.isFinite(Date.parse(approverIdentity.authTime))) {
    return { allowed: false, reason: 'verified_mfa_approver_and_persisted_requester_required' };
  }
  if (requesterSubject === approverIdentity.subject) {
    return { allowed: false, reason: 'maker_checker_separation_required' };
  }
  return {
    allowed: true,
    requestingActor: requesterSubject,
    approvingActor: approverIdentity.subject
  };
}

/**
 * Approval-boundary API: requesterSubject must be read from the immutable
 * server-side approval row; approver identity is always cryptographically
 * verified from this separate approval HTTP request.
 */
export async function authorizeMakerCheckerApprovalRequest({
  requesterSubject, headers, env, nowSeconds, fetchImpl, cryptoImpl
} = {}) {
  const result = await authenticateOperatorRequest({ headers, env, nowSeconds, fetchImpl, cryptoImpl });
  if (!result.authenticated) {
    return { allowed: false, reason: 'operator_authentication_failed', authReason: result.reason };
  }
  return comparePersistedMakerWithVerifiedChecker(requesterSubject, result.identity);
}
