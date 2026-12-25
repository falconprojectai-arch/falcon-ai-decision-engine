const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const HASH_RE = /^0x[a-fA-F0-9]{64}$/;
const UINT_RE = /^(?:0|[1-9][0-9]*)$/;
const MAX_AUTH_AGE_MS = 10 * 60 * 1000;

function fail(reason) { return { approved: false, reason }; }
function usdcToBaseUnits(value) {
  if (typeof value !== 'string' || !/^\\d+(?:\\.\\d{1,6})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  try {
    const units = BigInt(whole) * 1000000n + BigInt((fraction + '000000').slice(0, 6));
    return units > 0n ? units : null;
  } catch { return null; }
}
function validIdentity(identity, nowMs) {
  if (!identity || identity.verified !== true ||
      typeof identity.subject !== 'string' || !identity.subject.trim() ||
      typeof identity.issuer !== 'string' || !identity.issuer.trim() ||
      identity.authLevel !== 'mfa' ||
      typeof identity.authTime !== 'string' ||
      !Number.isFinite(Date.parse(identity.authTime))) return false;
  const age = nowMs - Date.parse(identity.authTime);
  return age >= 0 && age <= MAX_AUTH_AGE_MS;
}

/**
 * Build an immutable refund-approval record.
 *
 * requestedBy and approvedBy MUST be claims produced by a future, independently
 * reviewed authentication adapter after signature/issuer/audience/expiry checks.
 * This module is not an authentication mechanism and is not exposed by a route.
 */
export function buildRefundApproval({
  order,
  approvalId,
  amountBaseUnits,
  destination,
  reason,
  partialRefundsAllowed = false,
  requestedBy,
  approvedBy,
  now = () => new Date().toISOString()
}) {
  const timestamp = now();
  const nowMs = Date.parse(timestamp);
  if (!Number.isFinite(nowMs)) return fail('server_time_invalid');
  if (!order || order.status !== 'paid_chain_verified' ||
      order.network !== 'eip155:8453' ||
      String(order.token_contract || '').toLowerCase() !== '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913' ||
      !HASH_RE.test(String(order.tx_hash || '')) ||
      !ADDRESS_RE.test(String(order.recipient || '')) ||
      !/^(?:0|[1-9][0-9]*)$/.test(String(order.received_amount_base_units || ''))) {
    return fail('original_settlement_not_eligible');
  }
  if (typeof approvalId !== 'string' || !/^[a-zA-Z0-9_-]{12,100}$/.test(approvalId)) {
    return fail('approval_id_invalid');
  }
  if (typeof amountBaseUnits !== 'string' || !UINT_RE.test(amountBaseUnits) || BigInt(amountBaseUnits) <= 0n) {
    return fail('refund_amount_invalid');
  }
  if (typeof destination !== 'string' || !ADDRESS_RE.test(destination) ||
      /^0x0{40}$/i.test(destination) || destination.toLowerCase() === order.recipient.toLowerCase()) {
    return fail('refund_destination_invalid');
  }
  if (typeof reason !== 'string' || reason.trim().length < 8 || reason.trim().length > 500) {
    return fail('refund_reason_invalid');
  }
  if (typeof partialRefundsAllowed !== 'boolean') return fail('partial_refund_flag_invalid');
  if (!validIdentity(requestedBy, nowMs) || !validIdentity(approvedBy, nowMs)) {
    return fail('recent_mfa_identity_required');
  }
  if (requestedBy.issuer !== approvedBy.issuer) return fail('operator_issuer_mismatch');
  if (requestedBy.subject === approvedBy.subject) return fail('dual_control_requires_two_operators');

  const original = usdcToBaseUnits(String(order.received_amount_usdc));
  const amount = BigInt(amountBaseUnits);
  if (amount > original) return fail('refund_amount_exceeds_original_settlement');
  if (!partialRefundsAllowed && amount !== original) return fail('partial_refund_not_explicitly_allowed');

  return {
    approved: true,
    record: {
      approval_id: approvalId,
      order_id: order.id,
      original_settlement_tx_hash: order.tx_hash.toLowerCase(),
      amount_base_units: amount.toString(),
      destination: destination.toLowerCase(),
      reason: reason.trim(),
      requested_by: requestedBy.subject,
      approving_actor: approvedBy.subject,
      approved_at: timestamp,
      partial_refunds_allowed: partialRefundsAllowed ? 1 : 0,
      created_at: timestamp
    }
  };
}
