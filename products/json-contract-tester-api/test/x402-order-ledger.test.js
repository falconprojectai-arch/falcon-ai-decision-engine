import test from 'node:test';
import assert from 'node:assert/strict';
import { recordX402Settlement } from '../src/x402-order-ledger.js';

const payer = '0x1111111111111111111111111111111111111111';
const receiver = '0x6acbaf0e41534b84c60b5b6a1b4de6ad27bf90ab';
const txHash = '0x' + 'a'.repeat(64);
const signature = btoa(JSON.stringify({ payload: { authorization: { from: payer } } }));
const responseHeader = btoa(JSON.stringify({ success: true, transaction: txHash, network: 'eip155:8453' }));

function makeDb(run = async () => ({ success: true })) {
  const statements = [];
  return {
    statements,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            run: async () => {
              statements.push({ sql, values });
              return run(sql, values);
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
}

test('records a successful x402 facilitator response as under_review, not paid', async () => {
  const db = makeDb();
  const result = await recordX402Settlement({
    db,
    paymentResponseHeader: responseHeader,
    paymentSignatureHeader: signature,
    payTo: receiver
  });

  assert.equal(result.recorded, true);
  assert.equal(result.txHash, txHash);
  assert.equal(result.payer, payer);
  assert.equal(db.statements.length, 2);
  assert.match(db.statements[0].sql, /INSERT INTO orders/);
  assert.equal(db.statements[0].values[3], '0.10');
  assert.equal(db.statements[0].values[4], 'USDC');
  assert.equal(db.statements[0].values[5], 'eip155:8453');
  assert.equal(db.statements[0].values[6], 'under_review');
  assert.equal(db.statements[0].values[7], txHash);
  assert.equal(db.statements[0].values[10], payer);
  assert.match(db.statements[0].values[11], /Independent Base receipt/);
  assert.match(db.statements[1].values[2], /x402_settlement_reported/);
});

test('does not create an order without a readable PAYMENT-RESPONSE', async () => {
  const db = makeDb();
  const result = await recordX402Settlement({
    db, paymentResponseHeader: 'not-base64-json', paymentSignatureHeader: signature, payTo: receiver
  });
  assert.deepEqual(result, { recorded: false, reason: 'payment_response_unreadable' });
  assert.equal(db.statements.length, 0);
});

test('does not create an order when no transaction hash is present', async () => {
  const db = makeDb();
  const result = await recordX402Settlement({
    db,
    paymentResponseHeader: btoa(JSON.stringify({ success: true, network: 'eip155:8453' })),
    paymentSignatureHeader: signature,
    payTo: receiver
  });
  assert.deepEqual(result, { recorded: false, reason: 'transaction_hash_missing' });
  assert.equal(db.statements.length, 0);
});

test('does not create an order for an invalid receiver', async () => {
  const db = makeDb();
  const result = await recordX402Settlement({
    db, paymentResponseHeader: responseHeader, paymentSignatureHeader: signature, payTo: '0x1234'
  });
  assert.deepEqual(result, { recorded: false, reason: 'receiver_invalid' });
  assert.equal(db.statements.length, 0);
});

test('treats a duplicate transaction hash as idempotent', async () => {
  const db = makeDb(async () => { throw new Error('UNIQUE constraint failed: orders.tx_hash'); });
  const result = await recordX402Settlement({
    db, paymentResponseHeader: responseHeader, paymentSignatureHeader: signature, payTo: receiver
  });
  assert.equal(result.recorded, false);
  assert.equal(result.duplicate, true);
  assert.equal(db.statements.length, 1);
});
