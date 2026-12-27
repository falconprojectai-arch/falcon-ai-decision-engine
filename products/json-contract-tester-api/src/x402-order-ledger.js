import { getPaymentPayer } from './payment-guard.js';

const HASH_RE = /^0x[a-fA-F0-9]{64}$/;
const TOKEN = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const NETWORK = 'eip155:8453';

function decodePaymentResponse(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 20000) return null;
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  try {
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(padded), char => char.charCodeAt(0))));
  } catch {
    try { return JSON.parse(value); } catch { return null; }
  }
}

function findTransactionHash(value, depth = 0) {
  if (depth > 8 || value == null) return null;
  if (typeof value === 'string') return HASH_RE.test(value) ? value : null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findTransactionHash(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === 'object') {
    for (const item of Object.values(value)) {
      const found = findTransactionHash(item, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Record a facilitator settlement response for later independent chain review.
 * This deliberately creates an under_review order, never a paid/revenue record.
 */
export async function recordX402Settlement({
  db,
  paymentResponseHeader,
  paymentSignatureHeader,
  payTo,
  amountUsdc = '0.10'
}) {
  if (!db || typeof db.prepare !== 'function') {
    return { recorded: false, reason: 'orders_db_unavailable' };
  }
  const decoded = decodePaymentResponse(paymentResponseHeader);
  if (!decoded) return { recorded: false, reason: 'payment_response_unreadable' };

  const txHash = findTransactionHash(decoded);
  if (!txHash) return { recorded: false, reason: 'transaction_hash_missing' };
  if (typeof payTo !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(payTo)) {
    return { recorded: false, reason: 'receiver_invalid' };
  }

  const payer = getPaymentPayer(paymentSignatureHeader);
  const now = new Date().toISOString();
  const orderId = crypto.randomUUID();
  const idempotencyKey = 'x402:' + txHash.toLowerCase();
  const customerRef = payer || idempotencyKey;
  const receiver = payTo.toLowerCase();
  const note = 'x402 facilitator PAYMENT-RESPONSE recorded. Independent Base receipt, exact USDC Transfer event, and confirmations are pending; do not count as paid revenue yet.';

  try {
    await db.batch([
      db.prepare(
        'INSERT INTO orders (id,idempotency_key,customer_ref,amount_usdc,currency,network,status,tx_hash,token_contract,recipient,payer_address,operator_note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
      ).bind(
        orderId, idempotencyKey, customerRef, amountUsdc, 'USDC', NETWORK,
        'under_review', txHash, TOKEN.toLowerCase(), receiver, payer, note, now, now
      ),
      db.prepare(
        'INSERT INTO order_events (event_id,order_id,event_type,previous_status,new_status,actor,details_json,created_at) VALUES (?,?,?,?,?,?,?,?)'
      ).bind(
        crypto.randomUUID(), orderId, 'x402_settlement_reported', null, 'under_review',
        'x402_middleware',
        JSON.stringify({
          tx_hash: txHash,
          network: NETWORK,
          token_contract: TOKEN.toLowerCase(),
          recipient: receiver,
          payer_address: payer,
          amount_usdc: amountUsdc,
          chain_verification: 'pending'
        }),
        now
      )
    ]);

    return { recorded: true, orderId, txHash, payer };
  } catch (error) {
    if (String(error).includes('UNIQUE')) {
      return { recorded: false, duplicate: true, txHash };
    }
    throw error;
  }
}
