/**
 * Domain-level maker-checker guard for future internal refund approval routes.
 * Only identities returned by the cryptographic Access JWT verifier are valid.
 * This module performs no persistence and is intentionally not route-wired.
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
