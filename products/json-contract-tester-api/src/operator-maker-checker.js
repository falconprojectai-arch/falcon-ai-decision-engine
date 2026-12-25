import { verifyAccessOperatorToken } from './operator-jwt-auth.js';

/**
 * Verify the current HTTP request using only Cloudflare's injected assertion.
 * Never accept actor IDs or a legacy shared admin token from request data.
 */
export async function authenticateOperatorRequest({
  headers, env, nowSeconds, fetchImpl, cryptoImpl
} = {}) {
  if (!headers) return { authenticated: false, reason: 'cloudflare_access_header_missing' };
  return verifyAccessOperatorToken({ headers, env, nowSeconds, fetchImpl, cryptoImpl });
}

/**
 * Compare the immutable requester subject stored with the pending approval
 * against the independently authenticated subject on the later approval request.
 * requesterSubject must come from the server-side approval row, never request JSON.
 */
export function authorizeMakerCheckerApproval({ requesterSubject, approverIdentity } = {}) {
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
