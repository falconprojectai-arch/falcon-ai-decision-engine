import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileAndRecordRefund, usdcToBaseUnits } from '../src/refund-service.js';

test('converts USDC to exact six-decimal base units without floating point', () => {
  assert.equal(usdcToBaseUnits('0.10'), '100000');
  assert.equal(usdcToBaseUnits('4'), '4000000');
  assert.equal(usdcToBaseUnits('1.000001'), '1000001');
  assert.equal(usdcToBaseUnits('0.000000'), null);
  assert.equal(usdcToBaseUnits('1.0000001'), null);
  assert.equal(usdcToBaseUnits('1e-2'), null);
  assert.equal(usdcToBaseUnits('-1'), null);
  assert.equal(usdcToBaseUnits('999999999999.999999'), '999999999999999999');
  assert.equal(usdcToBaseUnits('1000000000000'), null);
});

test('refuses to reconcile an order unless it is already refund_pending', async () => {
  let queries = 0;
  const db = {
    prepare(sql) {
      return {
        bind() {
          return {
            first: async () => {
              queries++;
              return { id: 'order-1', status: 'paid_chain_verified' };
            }
          };
        }
      };
    },
    batch: async () => { throw new Error('writes must not happen'); }
  };
  const result = await reconcileAndRecordRefund({
    db, orderId: 'order-1', approvalId: 'approval-1',
    txHash: '0x' + 'a'.repeat(64)
  });
  assert.deepEqual(result, { recorded: false, reason: 'order_not_refund_pending' });
  assert.equal(queries, 1);
});

test('refuses to reconcile without a valid original Base settlement record', async () => {
  const db = {
    prepare() {
      return {
        bind() {
          return {
            first: async () => ({
              id: 'order-1', status: 'refund_pending', network: 'eip155:8453',
              token_contract: '0x0000000000000000000000000000000000000000'
            })
          };
        }
      };
    },
    batch: async () => { throw new Error('writes must not happen'); }
  };
  const result = await reconcileAndRecordRefund({
    db, orderId: 'order-1', approvalId: 'approval-1',
    txHash: '0x' + 'a'.repeat(64)
  });
  assert.deepEqual(result, { recorded: false, reason: 'original_settlement_configuration_invalid' });
});


test('records only a synthetic independently verified refund through one D1 batch', async () => {
  const receiver = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const payer = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  const originalHash = '0x' + 'd'.repeat(64);
  const refundHash = '0x' + 'c'.repeat(64);
  const token = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
  const topicAddress = value => '0x' + value.slice(2).padStart(64, '0');
  const txReceipt = {
    transactionHash: refundHash,
    status: '0x1',
    blockNumber: '0x1f5',
    logs: [{
      address: token,
      topics: [transferTopic, topicAddress(receiver), topicAddress(payer)],
      data: '0x' + BigInt(50000).toString(16).padStart(64, '0')
    }]
  };
  const order = {
    id: 'order-1', status: 'refund_pending', network: 'eip155:8453',
    token_contract: token, tx_hash: originalHash, recipient: receiver,
    payer_address: payer, received_amount_usdc: '0.10', original_settlement_amount_base_units: '100000'
  };
  const approval = {
    approval_id: 'approval-1', order_id: 'order-1',
    original_settlement_tx_hash: originalHash, amount_base_units: '50000',
    destination: payer, approving_actor: 'operator-1', partial_refunds_allowed: 1,
    approved_at: '2026-12-25T10:00:00.000Z'
  };
  const prepared = [];
  const db = {
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...values) { this.values = values; return this; },
        first: async () => sql.includes('FROM orders') ? order : approval,
        all: async () => ({ results: [] })
      };
    },
    async batch(statements) {
      prepared.push(...statements);
      return [1, 1, 1, 1].map(() => ({ success: true, meta: { changes: 1 } }));
    }
  };
  const provider = sourceId => ({
    sourceId,
    getChainId: async () => 8453,
    getBlockNumber: async () => 0x200n,
    getTransactionReceipt: async () => txReceipt
  });
  const result = await reconcileAndRecordRefund({
    db, orderId: 'order-1', approvalId: 'approval-1', txHash: refundHash,
    sourceA: provider('provider-a'), sourceB: provider('provider-b'),
    now: () => '2026-12-25T12:00:00.000Z'
  });
  assert.equal(result.recorded, true);
  assert.equal(result.status, 'partial_refunded');
  assert.equal(result.evidence.amountBaseUnits, '50000');
  assert.equal(prepared.length, 4);
  assert.match(prepared[0].sql, /UPDATE orders SET status = 'refund_recording'/);
  assert.match(prepared[1].sql, /INSERT INTO verified_refunds/);
  assert.match(prepared[2].sql, /INSERT INTO order_events/);
  assert.match(prepared[3].sql, /UPDATE orders SET status = \?/);
});


test('rejects a partial amount unless the immutable approval explicitly permits it', async () => {
  const order = {
    id: 'order-1', status: 'refund_pending', network: 'eip155:8453',
    token_contract: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    tx_hash: '0x' + 'd'.repeat(64),
    recipient: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    payer_address: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    received_amount_usdc: '0.10', original_settlement_amount_base_units: '100000'
  };
  const approval = {
    approval_id: 'approval-1', order_id: 'order-1',
    original_settlement_tx_hash: order.tx_hash,
    amount_base_units: '50000',
    destination: order.payer_address,
    approving_actor: 'operator-1',
    approved_at: '2026-12-25T10:00:00.000Z',
    partial_refunds_allowed: 0
  };
  const db = {
    prepare(sql) {
      return {
        bind() { return this; },
        first: async () => sql.includes('FROM orders') ? order : approval,
        all: async () => ({ results: [] })
      };
    },
    batch: async () => { throw new Error('writes must not happen'); }
  };
  const result = await reconcileAndRecordRefund({
    db, orderId: 'order-1', approvalId: 'approval-1',
    txHash: '0x' + 'c'.repeat(64)
  });
  assert.deepEqual(result, { recorded: false, reason: 'partial_refund_not_explicitly_allowed' });
});
