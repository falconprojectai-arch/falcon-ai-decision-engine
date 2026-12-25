import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyOutgoingRefund } from '../src/refund-reconciler.js';

const receiver = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const payer = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const destination = payer;
const token = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const txHash = '0x' + 'c'.repeat(64);
const originalHash = '0x' + 'd'.repeat(64);
const topic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const topicAddress = value => '0x' + value.slice(2).padStart(64, '0');

const settlement = {
  orderId: 'order-1', status: 'paid_chain_verified', network: 'eip155:8453',
  tokenContract: token, txHash: originalHash, receiver, payer, amountBaseUnits: '100000'
};
const approval = {
  approvalId: 'approval-1', orderId: 'order-1', status: 'approved',
  originalSettlementTxHash: originalHash, amountBaseUnits: '50000',
  destination, approvingActor: 'operator-1', approvedAt: '2026-12-25T10:00:00.000Z'
};

function receipt(overrides = {}) {
  const event = {
    address: token,
    topics: [topic, topicAddress(receiver), topicAddress(destination)],
    data: '0x' + BigInt(50000).toString(16).padStart(64, '0')
  };
  return {
    transactionHash: txHash, status: '0x1', blockNumber: '0x1f5',
    logs: [event], ...overrides
  };
}

function provider(sourceId, { chainId = 8453, latest = 0x200n, txReceipt = receipt(), fail = false } = {}) {
  return {
    sourceId,
    getChainId: async () => { if (fail) throw new Error('offline'); return chainId; },
    getBlockNumber: async () => latest,
    getTransactionReceipt: async () => txReceipt
  };
}

async function verify(overrides = {}) {
  return verifyOutgoingRefund({
    txHash, sourceA: provider('rpc-primary'), sourceB: provider('rpc-independent'),
    originalSettlement: settlement, approval, ...overrides
  });
}

test('verifies a synthetic exact refund after 12 confirmations from two sources', async () => {
  const result = await verify();
  assert.equal(result.verified, true);
  assert.equal(result.evidence.amountBaseUnits, '50000');
  assert.equal(result.evidence.confirmations, 12);
  assert.deepEqual(result.evidence.sourceIds, ['rpc-primary', 'rpc-independent']);
});

test('rejects fewer than 12 confirmations', async () => {
  const result = await verify({ sourceA: provider('rpc-primary', { latest: 0x1ffn }), sourceB: provider('rpc-independent', { latest: 0x1ffn }) });
  assert.equal(result.reason, 'insufficient_confirmations');
});

test('rejects a reverted receipt', async () => {
  const bad = receipt({ status: '0x0' });
  const result = await verify({ sourceA: provider('rpc-primary', { txReceipt: bad }), sourceB: provider('rpc-independent', { txReceipt: bad }) });
  assert.equal(result.reason, 'refund_transaction_reverted');
});

test('rejects a wrong token contract', async () => {
  const bad = receipt({ logs: [{ ...receipt().logs[0], address: payer }] });
  const result = await verify({ sourceA: provider('rpc-primary', { txReceipt: bad }), sourceB: provider('rpc-independent', { txReceipt: bad }) });
  assert.equal(result.reason, 'approved_transfer_event_not_found');
});

test('rejects a wrong sender', async () => {
  const event = { ...receipt().logs[0], topics: [topic, topicAddress(payer), topicAddress(destination)] };
  const bad = receipt({ logs: [event] });
  const result = await verify({ sourceA: provider('rpc-primary', { txReceipt: bad }), sourceB: provider('rpc-independent', { txReceipt: bad }) });
  assert.equal(result.reason, 'approved_transfer_event_not_found');
});

test('rejects a wrong destination', async () => {
  const event = { ...receipt().logs[0], topics: [topic, topicAddress(receiver), topicAddress(receiver)] };
  const bad = receipt({ logs: [event] });
  const result = await verify({ sourceA: provider('rpc-primary', { txReceipt: bad }), sourceB: provider('rpc-independent', { txReceipt: bad }) });
  assert.equal(result.reason, 'approved_transfer_event_not_found');
});

test('rejects a wrong amount', async () => {
  const event = { ...receipt().logs[0], data: '0x' + '0'.repeat(63) + '1' };
  const bad = receipt({ logs: [event] });
  const result = await verify({ sourceA: provider('rpc-primary', { txReceipt: bad }), sourceB: provider('rpc-independent', { txReceipt: bad }) });
  assert.equal(result.reason, 'refund_amount_mismatch');
});

test('rejects duplicate matching transfer events', async () => {
  const event = receipt().logs[0];
  const bad = receipt({ logs: [event, event] });
  const result = await verify({ sourceA: provider('rpc-primary', { txReceipt: bad }), sourceB: provider('rpc-independent', { txReceipt: bad }) });
  assert.equal(result.reason, 'ambiguous_duplicate_transfer_events');
});

test('rejects disagreement between independent sources', async () => {
  const result = await verify({
    sourceA: provider('rpc-primary'),
    sourceB: provider('rpc-independent', { latest: 0x201n })
  });
  assert.equal(result.reason, 'independent_sources_disagree');
});

test('rejects a reused refund transaction hash', async () => {
  const result = await verify({ usedTxHashes: [txHash] });
  assert.equal(result.reason, 'refund_tx_hash_reused');
});

test('rejects cumulative partial refunds above the original settlement', async () => {
  const result = await verify({ priorVerifiedRefunds: [{ txHash: '0x' + 'e'.repeat(64), amountBaseUnits: '60000' }] });
  assert.equal(result.reason, 'cumulative_refund_exceeds_settlement');
});

test('rejects an unverified original settlement', async () => {
  const result = await verify({ originalSettlement: { ...settlement, status: 'under_review' } });
  assert.equal(result.reason, 'original_settlement_not_verified');
});

test('rejects a refund approval for a different order', async () => {
  const result = await verify({ approval: { ...approval, orderId: 'another-order' } });
  assert.equal(result.reason, 'refund_approval_invalid');
});

test('rejects one or duplicate provider identities', async () => {
  const result = await verify({ sourceB: provider('rpc-primary') });
  assert.equal(result.reason, 'two_distinct_sources_required');
});

test('fails closed when a provider is unavailable', async () => {
  const result = await verify({ sourceB: provider('rpc-independent', { fail: true }) });
  assert.equal(result.reason, 'independent_rpc_unavailable_or_invalid');
});

test('rejects a receipt hash mismatch', async () => {
  const bad = receipt({ transactionHash: originalHash });
  const result = await verify({ sourceA: provider('rpc-primary', { txReceipt: bad }), sourceB: provider('rpc-independent', { txReceipt: bad }) });
  assert.equal(result.reason, 'receipt_hash_mismatch');
});
