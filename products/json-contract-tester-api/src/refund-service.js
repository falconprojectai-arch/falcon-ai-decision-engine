import { verifyOutgoingRefund } from './refund-reconciler.js';

const TOKEN = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const NETWORK = 'eip155:8453';
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const HASH_RE = /^0x[a-fA-F0-9]{64}$/;

/** Convert a decimal USDC amount to exact six-decimal base units without floats. */
export function usdcToBaseUnits(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,6})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  try {
    const units = BigInt(whole) * 1000000n + BigInt((fraction + '000000').slice(0, 6));
    return units > 0n && units.toString().length <= 18 ? units.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Reconcile a refund using only stored order/approval records and two injected
 * RPC sources. The only write path is D1 batch: append evidence + audit event,
 * then conditionally move refund_pending -> refunded. No signing or transfer.
 *
 * RPC sources must be configured by the deployment owner from independently
 * operated providers. Source IDs alone do not prove provider independence.
 */
export async function reconcileAndRecordRefund({
  db,
  orderId,
  approvalId,
  txHash,
  sourceA,
  sourceB,
  now = () => new Date().toISOString()
}) {
  const fail = reason => ({ recorded: false, reason });
  if (!db || typeof db.prepare !== 'function' || typeof db.batch !== 'function') {
    return fail('refund_database_unavailable');
  }
  if (typeof orderId !== 'string' || !orderId || typeof approvalId !== 'string' || !approvalId ||
      typeof txHash !== 'string' || !HASH_RE.test(txHash)) {
    return fail('refund_request_invalid');
  }

  const order = await db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
  if (!order) return fail('order_not_found');
  if (order.status !== 'refund_pending') return fail('order_not_refund_pending');
  if (order.network !== NETWORK || String(order.token_contract || '').toLowerCase() !== TOKEN) {
    return fail('original_settlement_configuration_invalid');
  }
  if (!HASH_RE.test(String(order.tx_hash || '')) ||
      !ADDRESS_RE.test(String(order.recipient || '')) ||
      !ADDRESS_RE.test(String(order.payer_address || ''))) {
    return fail('original_settlement_evidence_invalid');
  }
  const originalUnits = usdcToBaseUnits(String(order.received_amount_usdc || ''));
  if (!originalUnits || String(order.original_settlement_amount_base_units || '') !== originalUnits) {
    return fail('original_settlement_amount_invalid');
  }

  const approvalRow = await db.prepare(
    'SELECT * FROM refund_approvals WHERE approval_id = ? AND order_id = ?'
  ).bind(approvalId, orderId).first();
  if (!approvalRow) return fail('refund_approval_not_found');

  const priorResult = await db.prepare(
    'SELECT tx_hash, amount_base_units FROM verified_refunds WHERE order_id = ? ORDER BY verified_at ASC'
  ).bind(orderId).all();
  const usedResult = await db.prepare(
    'SELECT tx_hash FROM verified_refunds'
  ).all();

  const priorRefunds = (priorResult?.results || []).map(row => ({
    txHash: row.tx_hash,
    amountBaseUnits: row.amount_base_units
  }));
  let priorUnits = 0n;
  try {
    for (const item of priorRefunds) {
      if (typeof item.amountBaseUnits !== 'string' || !/^[1-9]\d{0,17}$/.test(item.amountBaseUnits)) {
        return fail('refund_history_invalid');
      }
      priorUnits += BigInt(item.amountBaseUnits);
    }
    if (typeof approvalRow.amount_base_units !== 'string' || !/^[1-9]\d{0,17}$/.test(approvalRow.amount_base_units)) {
      return fail('refund_approval_amount_invalid');
    }
    const approvedUnits = BigInt(approvalRow.amount_base_units);
    const remainingUnits = BigInt(originalUnits) - priorUnits;
    if (approvedUnits <= 0n || remainingUnits <= 0n || approvedUnits > remainingUnits) {
      return fail('refund_approval_amount_exceeds_remaining_settlement');
    }
    if (Number(approvalRow.partial_refunds_allowed || 0) !== 1 && approvedUnits !== remainingUnits) {
      return fail('partial_refund_not_explicitly_allowed');
    }
  } catch {
    return fail('refund_approval_amount_invalid');
  }

  const approval = {
    status: 'approved',
    approvalId: approvalRow.approval_id,
    orderId: approvalRow.order_id,
    originalSettlementTxHash: approvalRow.original_settlement_tx_hash,
    amountBaseUnits: approvalRow.amount_base_units,
    destination: approvalRow.destination,
    approvingActor: approvalRow.approving_actor,
    approvedAt: approvalRow.approved_at
  };
  const originalSettlement = {
    status: 'paid_chain_verified',
    orderId: order.id,
    network: order.network,
    tokenContract: order.token_contract,
    txHash: order.tx_hash,
    receiver: order.recipient,
    payer: order.payer_address,
    amountBaseUnits: originalUnits
  };

  const checked = await verifyOutgoingRefund({
    txHash,
    sourceA,
    sourceB,
    originalSettlement,
    approval,
    priorVerifiedRefunds: priorRefunds,
    usedTxHashes: (usedResult?.results || []).map(row => row.tx_hash)
  });
  if (!checked.verified) return fail(checked.reason);

  const evidence = checked.evidence;
  const finalStatus = BigInt(priorUnits) + BigInt(evidence.amountBaseUnits) === BigInt(originalUnits)
    ? 'refunded'
    : 'partial_refunded';
  const timestamp = now();
  const refundId = crypto.randomUUID();
  const eventId = crypto.randomUUID();
  const details = {
    refund_id: refundId,
    approval_id: evidence.approvalId,
    tx_hash: evidence.txHash,
    amount_base_units: evidence.amountBaseUnits,
    destination: evidence.recipient,
    confirmations: evidence.confirmations,
    source_ids: evidence.sourceIds,
    verified_at: timestamp
  };

  const results = await db.batch([
    // Claim the order inside the same atomic batch. Only one concurrent
    // reconciler can move refund_pending -> refund_recording.
    db.prepare(
      "UPDATE orders SET status = 'refund_recording', updated_at = ? WHERE id = ? AND status = 'refund_pending'"
    ).bind(timestamp, orderId),
    db.prepare(
      'INSERT INTO verified_refunds (refund_id,approval_id,order_id,network,token_contract,tx_hash,sender,recipient,amount_base_units,block_number,confirmations,source_ids_json,evidence_json,verified_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = \'refund_recording\')'
    ).bind(
      refundId, approvalId, orderId, NETWORK, TOKEN, evidence.txHash,
      evidence.sender, evidence.recipient, evidence.amountBaseUnits,
      evidence.blockNumber, evidence.confirmations,
      JSON.stringify(evidence.sourceIds), JSON.stringify(evidence), timestamp, orderId
    ),
    db.prepare(
      "INSERT INTO order_events (event_id,order_id,event_type,previous_status,new_status,actor,details_json,created_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM verified_refunds WHERE refund_id = ? AND order_id = ?)"
    ).bind(
      eventId, orderId, 'refund_chain_verified', 'refund_recording', finalStatus,
      'refund_reconciler', JSON.stringify(details), timestamp, refundId, orderId
    ),
    db.prepare(
      "UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status = 'refund_recording' AND EXISTS (SELECT 1 FROM verified_refunds WHERE refund_id = ? AND order_id = ?) AND EXISTS (SELECT 1 FROM order_events WHERE event_id = ? AND order_id = ?)"
    ).bind(finalStatus, timestamp, orderId, refundId, orderId, eventId, orderId)
  ]);

  const changes = Array.isArray(results)
    ? results.map(result => Number(result?.meta?.changes ?? result?.changes ?? 0))
    : [];
  if (!Array.isArray(results) || results.length !== 4 ||
      results.some(result => result?.success === false)) {
    throw new Error('refund_recording_transaction_failed');
  }
  if (changes.every(value => value === 0)) {
    return fail('refund_order_already_claimed_or_finalized');
  }
  if (changes.some(value => value !== 1)) {
    // The SQL finalization trigger rejects partial evidence/audit writes.
    throw new Error('refund_recording_transaction_incomplete');
  }
  return { recorded: true, status: finalStatus, refundId, evidence };
}
