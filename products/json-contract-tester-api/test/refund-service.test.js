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
