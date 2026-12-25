import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { reconcileAndRecordRefund } from '../src/refund-service.js';

const root = new URL('../', import.meta.url);
const migration = name => readFileSync(fileURLToPath(new URL(`migrations/${name}`, root)), 'utf8');
const TOKEN = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const RECEIVER = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const PAYER = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const DESTINATION = PAYER;
const ORIGINAL_HASH = '0x' + 'd'.repeat(64);
const REFUND_HASH = '0x' + 'c'.repeat(64);
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const topicAddress = value => '0x' + value.slice(2).padStart(64, '0');

function setup() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration('0001_orders.sql'));
  sqlite.exec(migration('0002_refund_evidence.sql'));
  sqlite.exec(migration('0004_partial_refund_state.sql'));
  const db = {
    prepare(sql) {
      return {
        sql,
        values: [],
        bind(...args) { this.values = args; return this; },
        async first() { return sqlite.prepare(sql).get(...this.values) ?? null; },
        async all() { return { results: sqlite.prepare(sql).all(...this.values) }; },
        async run() {
          const result = sqlite.prepare(sql).run(...this.values);
          return { success: true, meta: { changes: Number(result.changes) } };
        }
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(statement => {
          const result = sqlite.prepare(statement.sql).run(...statement.values);
          return { success: true, meta: { changes: Number(result.changes) } };
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return { sqlite, db };
}

function insertOrder(sqlite, status = 'paid_chain_verified') {
  sqlite.prepare(`INSERT INTO orders
    (id,idempotency_key,customer_ref,amount_usdc,currency,network,status,tx_hash,
     token_contract,recipient,payer_address,receipt_status,received_amount_usdc,
     block_number,confirmations,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      'order-1', 'idem-1', 'synthetic-customer', '0.10', 'USDC', 'eip155:8453',
      status, ORIGINAL_HASH, TOKEN, RECEIVER, PAYER, 'success', '0.10',
      '500', 12, '2026-12-25T10:00:00.000Z', '2026-12-25T10:00:00.000Z'
    );
}

function insertApproval(sqlite, {
  approvalId = 'approval_123456',
  amount = '50000',
  destination = DESTINATION,
  requestingActor = 'operator-maker',
  approvingActor = 'operator-checker',
  partial = 1
} = {}) {
  sqlite.prepare(`INSERT INTO refund_approvals
    (approval_id,order_id,original_settlement_tx_hash,amount_base_units,destination,
     reason,requesting_actor,approving_actor,approved_at,partial_refunds_allowed,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
      approvalId, 'order-1', ORIGINAL_HASH, amount, destination,
      'Synthetic integration-test approval', requestingActor, approvingActor,
      '2026-12-25T11:00:00.000Z', partial, '2026-12-25T11:00:00.000Z'
    );
}

function markRefundPending(sqlite) {
  sqlite.prepare(`UPDATE orders SET status='refund_pending',
    updated_at='2026-12-25T11:30:00.000Z' WHERE id='order-1'`).run();
}

function rpcProvider(sourceId, txHash = REFUND_HASH, amount = 50000) {
  const receipt = {
    transactionHash: txHash,
    status: '0x1',
    blockNumber: '0x1f5',
    logs: [{
      address: TOKEN,
      topics: [TRANSFER_TOPIC, topicAddress(RECEIVER), topicAddress(DESTINATION)],
      data: '0x' + BigInt(amount).toString(16).padStart(64, '0')
    }]
  };
  return {
    sourceId,
    getChainId: async () => 8453,
    getBlockNumber: async () => 0x200n,
    getTransactionReceipt: async () => receipt
  };
}

function reconcile(db, overrides = {}) {
  return reconcileAndRecordRefund({
    db, orderId: 'order-1', approvalId: 'approval_123456', txHash: REFUND_HASH,
    sourceA: rpcProvider('provider-a', overrides.txHash || REFUND_HASH, overrides.amount || 50000), sourceB: rpcProvider('provider-b', overrides.txHash || REFUND_HASH, overrides.amount || 50000),
    now: () => '2026-12-25T12:00:00.000Z',
    ...overrides
  });
}

test('migration-backed D1-compatible integration: verified refund commits evidence, audit and status atomically', async () => {
  const { sqlite, db } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite);
    markRefundPending(sqlite);

    const result = await reconcile(db);
    assert.equal(result.recorded, true);
    assert.equal(sqlite.prepare("SELECT status FROM orders WHERE id='order-1'").get().status, 'partial_refunded');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM verified_refunds').get().n, 1);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM order_events WHERE event_type='refund_chain_verified'").get().n, 1);
  } finally { sqlite.close(); }
});


test('sequential partial refunds remain partial until cumulative verified amount reaches original settlement', async () => {
  const { sqlite, db } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite, { amount: '40000' });
    markRefundPending(sqlite);

    const first = await reconcile(db, { amount: 40000 });
    assert.equal(first.recorded, true);
    assert.equal(first.status, 'partial_refunded');
    assert.equal(sqlite.prepare("SELECT status FROM orders WHERE id='order-1'").get().status, 'partial_refunded');

    insertApproval(sqlite, { approvalId: 'approval_223456', amount: '60000' });
    sqlite.prepare("UPDATE orders SET status='refund_pending' WHERE id='order-1'").run();
    const secondHash = '0x' + 'b'.repeat(64);
    const second = await reconcile(db, {
      approvalId: 'approval_223456',
      txHash: secondHash,
      amount: 60000,
      sourceA: rpcProvider('provider-c', secondHash, 60000),
      sourceB: rpcProvider('provider-d', secondHash, 60000)
    });
    assert.equal(second.recorded, true);
    assert.equal(second.status, 'refunded');
    assert.equal(sqlite.prepare("SELECT status FROM orders WHERE id='order-1'").get().status, 'refunded');
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM verified_refunds').get().n, 2);
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM order_events WHERE event_type='refund_chain_verified'").get().n, 2);
  } finally { sqlite.close(); }
});

test('database rejects cumulative refund tranches that exceed the remaining verified settlement', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite, { approvalId: 'approval_223456', amount: '60000' });
    insertApproval(sqlite, { approvalId: 'approval_323456', amount: '50000' });
    markRefundPending(sqlite);
    sqlite.prepare("UPDATE orders SET status='refund_recording' WHERE id='order-1'").run();
    const insertEvidence = (approvalId, txHash, amount) => sqlite.prepare(`INSERT INTO verified_refunds
      (refund_id,approval_id,order_id,network,token_contract,tx_hash,sender,recipient,
       amount_base_units,block_number,confirmations,source_ids_json,evidence_json,verified_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        'refund-' + approvalId, approvalId, 'order-1', 'eip155:8453', TOKEN,
        txHash, RECEIVER, DESTINATION, amount, '501', 12, '["a","b"]', '{}',
        '2026-12-25T12:00:00.000Z'
      );
    insertEvidence('approval_223456', REFUND_HASH, '60000');
    assert.throws(
      () => insertEvidence('approval_323456', '0x' + 'b'.repeat(64), '50000'),
      /verified refund must match pending order/
    );
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM verified_refunds').get().n, 1);
  } finally { sqlite.close(); }
});

test('database requires cumulative exact amount and the latest tranche audit before full refund finalization', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite);
    markRefundPending(sqlite);
    sqlite.prepare("UPDATE orders SET status='refund_recording' WHERE id='order-1'").run();
    sqlite.prepare(`INSERT INTO verified_refunds
      (refund_id,approval_id,order_id,network,token_contract,tx_hash,sender,recipient,
       amount_base_units,block_number,confirmations,source_ids_json,evidence_json,verified_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        'refund-1', 'approval_123456', 'order-1', 'eip155:8453', TOKEN,
        REFUND_HASH, RECEIVER, DESTINATION, '50000', '501', 12,
        '["a","b"]', '{}', '2026-12-25T12:00:00.000Z'
      );
    const details = JSON.stringify({
      refund_id: 'refund-1', approval_id: 'approval_123456',
      tx_hash: REFUND_HASH, amount_base_units: '50000', destination: DESTINATION
    });
    sqlite.prepare(`INSERT INTO order_events
      (event_id,order_id,event_type,previous_status,new_status,actor,details_json,created_at)
      VALUES (?,?,?,?,?,?,?,?)`).run(
        'event-1', 'order-1', 'refund_chain_verified', 'refund_recording',
        'partial_refunded', 'refund_reconciler', details, '2026-12-25T12:00:00.000Z'
      );
    assert.throws(
      () => sqlite.prepare("UPDATE orders SET status='refunded' WHERE id='order-1'").run(),
      /refund finalization requires verified evidence and audit event/
    );
    sqlite.prepare("UPDATE orders SET status='partial_refunded' WHERE id='order-1'").run();
    assert.equal(sqlite.prepare("SELECT status FROM orders WHERE id='order-1'").get().status, 'partial_refunded');
  } finally { sqlite.close(); }
});

test('approval trigger rejects non-verified orders and settlement-hash mismatches', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite, 'inquiry_only');
    assert.throws(() => insertApproval(sqlite), /refund approval must match/);
  } finally { sqlite.close(); }

  const second = setup();
  try {
    insertOrder(second.sqlite);
    assert.throws(() => second.sqlite.prepare(`INSERT INTO refund_approvals
      (approval_id,order_id,original_settlement_tx_hash,amount_base_units,destination,
       reason,requesting_actor,approving_actor,approved_at,partial_refunds_allowed,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
        'approval_123456', 'order-1', '0x' + 'e'.repeat(64), '50000', DESTINATION,
        'Synthetic mismatch test', 'maker', 'checker', '2026-12-25T11:00:00.000Z', 1,
        '2026-12-25T11:00:00.000Z'
      ), /refund approval must match/);
  } finally { second.sqlite.close(); }
});

test('database requires explicit partial-refund permission for an approval below the remaining balance', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite);
    assert.throws(
      () => insertApproval(sqlite, { amount: '50000', partial: 0 }),
      /refund approval must match/
    );
    assert.doesNotThrow(
      () => insertApproval(sqlite, { amount: '100000', partial: 0 })
    );
  } finally { sqlite.close(); }
});

test('database rejects same-person dual control, duplicate approval IDs and malformed base-unit values', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite);
    assert.throws(() => insertApproval(sqlite, { requestingActor: 'same', approvingActor: 'same' }), /CHECK constraint failed|refund approval must match/);
    insertApproval(sqlite);
    assert.throws(() => insertApproval(sqlite), /UNIQUE constraint failed/);
    assert.throws(() => sqlite.prepare(`INSERT INTO refund_approvals
      (approval_id,order_id,original_settlement_tx_hash,amount_base_units,destination,
       reason,requesting_actor,approving_actor,approved_at,partial_refunds_allowed,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
        'approval_bad_123', 'order-1', ORIGINAL_HASH, '1.2', DESTINATION,
        'Bad integer units', 'maker-2', 'checker-2', '2026-12-25T11:00:00.000Z', 1,
        '2026-12-25T11:00:00.000Z'
      ), /CHECK constraint failed|refund approval must match/);
  } finally { sqlite.close(); }
});

test('verified-refund trigger requires pending order and exact approved sender, destination and amount', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite);
    const insert = (status, sender, recipient, amount) => {
      sqlite.prepare("UPDATE orders SET status=? WHERE id='order-1'").run(status);
      return () => sqlite.prepare(`INSERT INTO verified_refunds
        (refund_id,approval_id,order_id,network,token_contract,tx_hash,sender,recipient,
         amount_base_units,block_number,confirmations,source_ids_json,evidence_json,verified_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
          'refund-1', 'approval_123456', 'order-1', 'eip155:8453', TOKEN,
          REFUND_HASH, sender, recipient, amount, '501', 12, '["a","b"]', '{}',
          '2026-12-25T12:00:00.000Z'
        );
    };
    assert.throws(insert('refund_recording', RECEIVER, DESTINATION, '49999'), /must match pending order/);
    assert.throws(insert('paid_chain_verified', RECEIVER, DESTINATION, '50000'), /must match pending order/);
    assert.throws(insert('refund_recording', PAYER, DESTINATION, '50000'), /must match pending order/);
    assert.throws(insert('refund_recording', RECEIVER, '0x' + 'e'.repeat(40), '50000'), /must match pending order/);
    assert.doesNotThrow(insert('refund_recording', RECEIVER, DESTINATION, '50000'));
    assert.throws(insert('refund_recording', RECEIVER, DESTINATION, '50000'), /UNIQUE constraint failed/);
  } finally { sqlite.close(); }
});

test('approval and verified-refund evidence are immutable at the database layer', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite);
    assert.throws(
      () => sqlite.prepare("UPDATE orders SET received_amount_usdc='0.11' WHERE id='order-1'").run(),
      /verified settlement amount is immutable/
    );
    assert.throws(
      () => sqlite.prepare("UPDATE orders SET original_settlement_amount_base_units='1' WHERE id='order-1'").run(),
      /original settlement refund amount is immutable/
    );
    sqlite.prepare("UPDATE orders SET status='refund_recording' WHERE id='order-1'").run();
    sqlite.prepare(`INSERT INTO verified_refunds
      (refund_id,approval_id,order_id,network,token_contract,tx_hash,sender,recipient,
       amount_base_units,block_number,confirmations,source_ids_json,evidence_json,verified_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        'refund-1', 'approval_123456', 'order-1', 'eip155:8453', TOKEN,
        REFUND_HASH, RECEIVER, DESTINATION, '50000', '501', 12,
        '["a","b"]', '{}', '2026-12-25T12:00:00.000Z'
      );
    assert.throws(() => sqlite.prepare("UPDATE refund_approvals SET reason='changed'").run(), /refund approvals are immutable/);
    assert.throws(() => sqlite.prepare("DELETE FROM refund_approvals").run(), /refund approvals are immutable/);
    assert.throws(() => sqlite.prepare("UPDATE verified_refunds SET amount_base_units='1'").run(), /verified refund evidence is immutable/);
    assert.throws(() => sqlite.prepare("DELETE FROM verified_refunds").run(), /verified refund evidence is immutable/);
  } finally { sqlite.close(); }
});

test('database refuses refund finalization without the matching immutable evidence and audit event', () => {
  const { sqlite } = setup();
  try {
    insertOrder(sqlite);
    sqlite.prepare("UPDATE orders SET status='refund_recording' WHERE id='order-1'").run();
    assert.throws(
      () => sqlite.prepare("UPDATE orders SET status='refunded' WHERE id='order-1'").run(),
      /refund finalization requires verified evidence and audit event/
    );
  } finally { sqlite.close(); }
});

test('D1 batch rollback leaves no partial evidence or status transition when audit insert fails', async () => {
  const { sqlite, db } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite);
    markRefundPending(sqlite);
    sqlite.exec(`CREATE TRIGGER force_refund_audit_failure
      BEFORE INSERT ON order_events WHEN NEW.event_type='refund_chain_verified'
      BEGIN SELECT RAISE(ABORT, 'synthetic audit write failure'); END;`);
    await assert.rejects(reconcile(db), /synthetic audit write failure/);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM verified_refunds').get().n, 0);
    assert.equal(sqlite.prepare("SELECT status FROM orders WHERE id='order-1'").get().status, 'refund_pending');
  } finally { sqlite.close(); }
});

test('concurrent distinct refund approvals cannot both claim one order', async () => {
  const { sqlite, db } = setup();
  try {
    insertOrder(sqlite);
    insertApproval(sqlite);
    insertApproval(sqlite, { approvalId: 'approval_223456', amount: '50000' });
    markRefundPending(sqlite);
    const secondHash = '0x' + 'b'.repeat(64);
    const results = await Promise.allSettled([
      reconcile(db),
      reconcile(db, {
        approvalId: 'approval_223456',
        txHash: secondHash,
        sourceA: rpcProvider('provider-c', secondHash, 50000),
        sourceB: rpcProvider('provider-d', secondHash, 50000)
      })
    ]);
    const successes = results.filter(x => x.status === 'fulfilled' && x.value.recorded);
    assert.equal(successes.length, 1);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM verified_refunds').get().n, 1);
    assert.equal(sqlite.prepare("SELECT status FROM orders WHERE id='order-1'").get().status, 'partial_refunded');
    assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM order_events WHERE event_type='refund_chain_verified'").get().n, 1);
  } finally { sqlite.close(); }
});
