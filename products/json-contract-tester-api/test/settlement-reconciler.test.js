import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcilePendingX402Orders } from '../src/settlement-reconciler.js';

const receiver = '0x6acbaf0e41534b84c60b5b6a1b4de6ad27bf90ab';
const payer = '0x1111111111111111111111111111111111111111';
const token = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const txHash = '0x' + 'a'.repeat(64);
const topic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const addressTopic = address => '0x' + address.slice(2).padStart(64, '0');
const order = {
  id: 'order-1',
  status: 'under_review',
  network: 'eip155:8453',
  tx_hash: txHash,
  token_contract: token,
  recipient: receiver,
  payer_address: payer,
  amount_usdc: '0.10'
};

function makeDb(rows = [order]) {
  const statements = [];
  const db = {
    statements,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            all: async () => ({ results: rows }),
            run: async () => {
              statements.push({ sql, values });
              return { success: true, meta: { changes: 1 } };
            }
          };
        }
      };
    },
    async batch(items) {
      const results = [];
      for (const item of items) results.push(await item.run());
      return results;
    }
  };
  return db;
}

function makeFetch({ block = '0x200', receipt = null } = {}) {
  return async (_url, init) => {
    const request = JSON.parse(init.body);
    if (request.method === 'eth_blockNumber') {
      return { ok: true, json: async () => ({ result: block }) };
    }
    if (request.method === 'eth_getTransactionReceipt') {
      return { ok: true, json: async () => ({ result: receipt }) };
    }
    throw new Error('Unexpected RPC method: ' + request.method);
  };
}

function validReceipt({ blockNumber = '0x1f5', status = '0x1', amount = '0x186a0', from = payer, to = receiver } = {}) {
  return {
    transactionHash: txHash,
    status,
    blockNumber,
    logs: [{
      address: token,
      topics: [topic, addressTopic(from), addressTopic(to)],
      data: amount
    }]
  };
}

test('automatically verifies an exact Base USDC transfer after 12 confirmations', async () => {
  const db = makeDb();
  const result = await reconcilePendingX402Orders({ db, payTo: receiver, fetchImpl: makeFetch({ receipt: validReceipt() }) });
  assert.deepEqual(result, { scanned: 1, verified: 1, skipped: 0, errors: 0 });
  assert.equal(db.statements.length, 2);
  assert.match(db.statements[0].sql, /UPDATE orders SET status/);
  assert.equal(db.statements[0].values[0], 'paid_chain_verified');
  assert.equal(db.statements[0].values[1], payer);
  assert.equal(db.statements[0].values[2], 'success');
  assert.equal(db.statements[0].values[3], '0.10');
  assert.equal(db.statements[0].values[5], 12);
  assert.match(db.statements[1].sql, /INSERT INTO order_events/);
  assert.equal(db.statements[1].values[2], 'x402_chain_verified');
});

test('does not verify before 12 confirmations', async () => {
  const db = makeDb();
  const result = await reconcilePendingX402Orders({
    db, payTo: receiver, fetchImpl: makeFetch({ block: '0x1ff', receipt: validReceipt({ blockNumber: '0x1f5' }) })
  });
  assert.deepEqual(result, { scanned: 1, verified: 0, skipped: 1, errors: 0 });
  assert.equal(db.statements.length, 0);
});

test('does not verify a reverted transaction', async () => {
  const db = makeDb();
  const result = await reconcilePendingX402Orders({ db, payTo: receiver, fetchImpl: makeFetch({ receipt: validReceipt({ status: '0x0' }) }) });
  assert.equal(result.verified, 0);
  assert.equal(db.statements.length, 0);
});

test('does not verify the wrong USDC amount', async () => {
  const db = makeDb();
  const result = await reconcilePendingX402Orders({ db, payTo: receiver, fetchImpl: makeFetch({ receipt: validReceipt({ amount: '0x1' }) }) });
  assert.equal(result.verified, 0);
  assert.equal(db.statements.length, 0);
});

test('does not verify a different payer when the recorded payer is known', async () => {
  const db = makeDb();
  const other = '0x2222222222222222222222222222222222222222';
  const result = await reconcilePendingX402Orders({ db, payTo: receiver, fetchImpl: makeFetch({ receipt: validReceipt({ from: other }) }) });
  assert.equal(result.verified, 0);
  assert.equal(db.statements.length, 0);
});

test('does not verify a different recipient', async () => {
  const db = makeDb();
  const other = '0x2222222222222222222222222222222222222222';
  const result = await reconcilePendingX402Orders({ db, payTo: receiver, fetchImpl: makeFetch({ receipt: validReceipt({ to: other }) }) });
  assert.equal(result.verified, 0);
  assert.equal(db.statements.length, 0);
});

test('skips RPC calls when no orders are pending', async () => {
  const db = makeDb([]);
  let calls = 0;
  const result = await reconcilePendingX402Orders({ db, payTo: receiver, fetchImpl: async () => { calls++; throw new Error('should not call'); } });
  assert.deepEqual(result, { scanned: 0, verified: 0, skipped: 0, errors: 0 });
  assert.equal(calls, 0);
});

test('rejects invalid receiver configuration without querying RPC', async () => {
  const db = makeDb();
  let calls = 0;
  const result = await reconcilePendingX402Orders({ db, payTo: '0x1234', fetchImpl: async () => { calls++; throw new Error('should not call'); } });
  assert.equal(result.reason, 'receiver_invalid');
  assert.equal(calls, 0);
});
