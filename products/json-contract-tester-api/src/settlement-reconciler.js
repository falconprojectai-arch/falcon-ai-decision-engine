const NETWORK = 'eip155:8453';
const TOKEN = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'.toLowerCase();
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const HASH_RE = /^0x[a-fA-F0-9]{64}$/;
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const RPC_URL = 'https://mainnet.base.org';

function parseUsdcUnits(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,6})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 1000000n + BigInt((fraction + '000000').slice(0, 6));
}

function topicAddress(value) {
  if (typeof value !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(value)) return null;
  return ('0x' + value.slice(-40)).toLowerCase();
}

async function rpc(fetchImpl, method, params) {
  const response = await fetchImpl(RPC_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  if (!response.ok) throw new Error('Base RPC HTTP ' + response.status);
  const body = await response.json();
  if (body?.error || !Object.prototype.hasOwnProperty.call(body || {}, 'result')) {
    throw new Error('Base RPC returned an invalid ' + method + ' response');
  }
  return body.result;
}

function findExactTransfer(receipt, order, receiver, expectedUnits) {
  const logs = Array.isArray(receipt?.logs) ? receipt.logs : [];
  const matches = logs.filter(log => {
    if (typeof log?.address !== 'string' || log.address.toLowerCase() !== TOKEN) return false;
    if (!Array.isArray(log.topics) || log.topics.length < 3 || log.topics[0]?.toLowerCase() !== TRANSFER_TOPIC) return false;
    const from = topicAddress(log.topics[1]);
    const to = topicAddress(log.topics[2]);
    if (!from || to !== receiver) return false;
    if (order.payer_address && from !== String(order.payer_address).toLowerCase()) return false;
    if (typeof log.data !== 'string' || !/^0x[0-9a-fA-F]+$/.test(log.data)) return false;
    try { return BigInt(log.data) === expectedUnits; } catch { return false; }
  });
  return matches.length === 1 ? topicAddress(matches[0].topics[1]) : null;
}

/**
 * Reconcile pending x402 orders against Base RPC. A facilitator response is
 * only a candidate: this job marks it chain-verified after a successful receipt,
 * the exact native-USDC Transfer event, and at least 12 confirmations.
 */
export async function reconcilePendingX402Orders({
  db,
  payTo,
  fetchImpl = fetch,
  limit = 25
}) {
  if (!db || typeof db.prepare !== 'function') return { scanned: 0, verified: 0, skipped: 0, errors: 0, reason: 'orders_db_unavailable' };
  if (typeof payTo !== 'string' || !ADDRESS_RE.test(payTo)) return { scanned: 0, verified: 0, skipped: 0, errors: 0, reason: 'receiver_invalid' };
  const receiver = payTo.toLowerCase();
  const boundedLimit = Math.min(100, Math.max(1, Number.isInteger(limit) ? limit : 25));
  const pending = await db.prepare(
    "SELECT * FROM orders WHERE status = 'under_review' AND tx_hash IS NOT NULL AND network = ? ORDER BY created_at ASC LIMIT ?"
  ).bind(NETWORK, boundedLimit).all();
  const orders = pending?.results || [];
  if (!orders.length) return { scanned: 0, verified: 0, skipped: 0, errors: 0 };

  const blockHex = await rpc(fetchImpl, 'eth_blockNumber', []);
  if (typeof blockHex !== 'string' || !/^0x[0-9a-fA-F]+$/.test(blockHex)) {
    throw new Error('Base RPC returned an invalid latest block number');
  }
  const currentBlock = BigInt(blockHex);
  const summary = { scanned: orders.length, verified: 0, skipped: 0, errors: 0 };

  for (const order of orders) {
    try {
      const txHash = String(order.tx_hash || '');
      if (!HASH_RE.test(txHash) ||
          String(order.network) !== NETWORK ||
          String(order.token_contract || '').toLowerCase() !== TOKEN ||
          String(order.recipient || '').toLowerCase() !== receiver) {
        summary.skipped++;
        continue;
      }
      const expectedUnits = parseUsdcUnits(String(order.amount_usdc || ''));
      if (expectedUnits === null || expectedUnits <= 0n) {
        summary.skipped++;
        continue;
      }

      const receipt = await rpc(fetchImpl, 'eth_getTransactionReceipt', [txHash]);
      if (!receipt || receipt.status?.toLowerCase() !== '0x1' ||
          String(receipt.transactionHash || '').toLowerCase() !== txHash.toLowerCase() ||
          typeof receipt.blockNumber !== 'string' || !/^0x[0-9a-fA-F]+$/.test(receipt.blockNumber)) {
        summary.skipped++;
        continue;
      }

      const receiptBlock = BigInt(receipt.blockNumber);
      if (receiptBlock > currentBlock) {
        summary.skipped++;
        continue;
      }
      const confirmationsBig = currentBlock - receiptBlock + 1n;
      if (confirmationsBig < 12n) {
        summary.skipped++;
        continue;
      }
      const payer = findExactTransfer(receipt, order, receiver, expectedUnits);
      if (!payer) {
        summary.skipped++;
        continue;
      }

      const confirmations = Number(confirmationsBig);
      const blockNumber = receiptBlock.toString();
      const now = new Date().toISOString();
      const note = 'Automatically verified on Base: successful transaction receipt, exact native USDC Transfer event, matching payer/receiver/amount, and at least 12 confirmations. Gross settlement verified; fees are not netted in this record.';
      const results = await db.batch([
        db.prepare(
          "UPDATE orders SET status = ?, payer_address = ?, receipt_status = ?, received_amount_usdc = ?, block_number = ?, confirmations = ?, evidence_url = ?, operator_note = ?, updated_at = ? WHERE id = ? AND status = 'under_review' AND tx_hash = ?"
        ).bind(
          'paid_chain_verified', payer, 'success', String(order.amount_usdc), blockNumber,
          confirmations, 'https://basescan.org/tx/' + txHash, note, now, order.id, txHash
        ),
        db.prepare(
          "INSERT INTO order_events (event_id,order_id,event_type,previous_status,new_status,actor,details_json,created_at) SELECT ?,?,?,?,?,?,?,? WHERE changes() = 1"
        ).bind(
          crypto.randomUUID(), order.id, 'x402_chain_verified', 'under_review', 'paid_chain_verified',
          'base_rpc_verifier',
          JSON.stringify({
            tx_hash: txHash,
            network: NETWORK,
            token_contract: TOKEN,
            payer_address: payer,
            recipient: receiver,
            amount_usdc: String(order.amount_usdc),
            block_number: blockNumber,
            confirmations
          }),
          now
        )
      ]);

      const changed = Number(results?.[0]?.meta?.changes);
      if (changed === 0) {
        summary.skipped++;
        continue;
      }
      if (changed !== 1 || Number(results?.[1]?.meta?.changes) !== 1) {
        throw new Error('settlement_order_audit_batch_incomplete');
      }
      summary.verified++;
    } catch (error) {
      summary.errors++;
      console.error('Base settlement reconciliation failed for one order', {
        orderId: order?.id || null,
        name: error instanceof Error ? error.name : 'UnknownError'
      });
    }
  }
  return summary;
}
