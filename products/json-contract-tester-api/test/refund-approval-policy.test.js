import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRefundApproval } from '../src/refund-approval-policy.js';

const now = '2026-12-25T12:00:00.000Z';
const order = {
  id: 'order-1', status: 'paid_chain_verified', network: 'eip155:8453',
  token_contract: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  tx_hash: '0x' + 'a'.repeat(64),
  recipient: '0x' + 'b'.repeat(40),
  received_amount_base_units: '100000'
};
const identity = subject => ({
  verified: true, subject, issuer: 'https://identity.example',
  authLevel: 'mfa', authTime: '2026-12-25T11:59:00.000Z'
});
const base = {
  order, approvalId: 'approval_123456',
  amountBaseUnits: '100000',
  destination: '0x' + 'c'.repeat(40),
  reason: 'Customer requested cancellation',
  requestedBy: identity('operator-maker'),
  approvedBy: identity('operator-checker'),
  now: () => now
};

test('builds a dual-controlled immutable approval record with server timestamp', () => {
  const result = buildRefundApproval(base);
  assert.equal(result.approved, true);
  assert.equal(result.record.requested_by, 'operator-maker');
  assert.equal(result.record.approving_actor, 'operator-checker');
  assert.equal(result.record.approved_at, now);
  assert.equal(result.record.amount_base_units, '100000');
  assert.equal(result.record.partial_refunds_allowed, 0);
});

test('rejects the same operator acting as requester and approver', () => {
  const result = buildRefundApproval({ ...base, approvedBy: identity('operator-maker') });
  assert.deepEqual(result, { approved: false, reason: 'dual_control_requires_two_operators' });
});

test('requires fresh MFA-backed identities from the same issuer', () => {
  assert.equal(buildRefundApproval({
    ...base, approvedBy: { ...identity('operator-checker'), authLevel: 'password' }
  }).reason, 'recent_mfa_identity_required');
  assert.equal(buildRefundApproval({
    ...base, approvedBy: { ...identity('operator-checker'), issuer: 'https://other.example' }
  }).reason, 'operator_issuer_mismatch');
  assert.equal(buildRefundApproval({
    ...base, requestedBy: { ...identity('operator-maker'), authTime: '2026-12-25T11:40:00.000Z' }
  }).reason, 'recent_mfa_identity_required');
});

test('rejects unverified orders, wrong rails, malformed destinations and excessive amounts', () => {
  assert.equal(buildRefundApproval({ ...base, order: { ...order, status: 'refund_pending' } }).reason, 'original_settlement_not_eligible');
  assert.equal(buildRefundApproval({ ...base, order: { ...order, network: 'eip155:1' } }).reason, 'original_settlement_not_eligible');
  assert.equal(buildRefundApproval({ ...base, destination: order.recipient }).reason, 'refund_destination_invalid');
  assert.equal(buildRefundApproval({ ...base, destination: '0x' + '0'.repeat(40) }).reason, 'refund_destination_invalid');
  assert.equal(buildRefundApproval({ ...base, amountBaseUnits: '100001' }).reason, 'refund_amount_exceeds_original_settlement');
});

test('partial refund requires an explicit approval flag', () => {
  assert.equal(buildRefundApproval({ ...base, amountBaseUnits: '50000' }).reason, 'partial_refund_not_explicitly_allowed');
  const result = buildRefundApproval({ ...base, amountBaseUnits: '50000', partialRefundsAllowed: true });
  assert.equal(result.approved, true);
  assert.equal(result.record.partial_refunds_allowed, 1);
});

test('rejects malformed reason, approval ID and unverified identity claims', () => {
  assert.equal(buildRefundApproval({ ...base, reason: 'refund' }).reason, 'refund_reason_invalid');
  assert.equal(buildRefundApproval({ ...base, approvalId: 'short' }).reason, 'approval_id_invalid');
  assert.equal(buildRefundApproval({ ...base, requestedBy: { ...identity('operator-maker'), verified: false } }).reason, 'recent_mfa_identity_required');
});
