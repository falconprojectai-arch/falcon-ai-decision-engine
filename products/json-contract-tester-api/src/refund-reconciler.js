const NETWORK_CHAIN_ID = 8453n;
const TOKEN = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'.toLowerCase();
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const HASH_RE = /^0x[a-fA-F0-9]{64}$/;
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

function address(value) {
  return typeof value === 'string' && ADDRESS_RE.test(value) ? value.toLowerCase() : null;
}

function hash(value) {
  return typeof value === 'string' && HASH_RE.test(value) ? value.toLowerCase() : null;
}

function uint(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  try { return BigInt(value); } catch { return null; }
}

function topicAddress(value) {
  if (typeof value !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(value)) return null;
  return address('0x' + value.slice(-40));
}

function normalizeReceipt(receipt) {
  if (!receipt || typeof receipt !== 'object') return null;
  if (!Array.isArray(receipt.logs)) return null;
  const txHash = hash(receipt.transactionHash);
  const blockNumber = typeof receipt.blockNumber === 'string' && /^0x[0-9a-fA-F]+$/.test(receipt.blockNumber)
    ? BigInt(receipt.blockNumber) : null;
  if (!txHash || blockNumber === null || !['0x1', '0x0'].includes(String(receipt.status).toLowerCase())) return null;
  const logs = [];
  for (const log of receipt.logs) {
    if (!log || typeof log !== 'object' || !Array.isArray(log.topics) ||
        typeof log.address !== 'string' || typeof log.data !== 'string') return null;
    if (!/^0x[0-9a-fA-F]*$/.test(log.data)) return null;
    logs.push({
      address: log.address.toLowerCase(),
      topics: log.topics.map(topic => typeof topic === 'string' ? topic.toLowerCase() : ''),
      data: log.data.toLowerCase()
    });
  }
  return { transactionHash: txHash, blockNumber, status: String(receipt.status).toLowerCase(), logs };
}

function fingerprint(receipt) {
  return JSON.stringify({
    transactionHash: receipt.transactionHash,
    blockNumber: receipt.blockNumber.toString(),
    status: receipt.status,
    logs: receipt.logs
  });
}

/**
 * Read-only outgoing refund evidence check.
 * Both providers must be independently configured by the caller. This function
 * performs no database writes, signing, wallet access, or value transfer.
 *
 * Approval and originalSettlement must be loaded from trusted internal records,
 * never copied from a customer request or operator-supplied receipt claim.
 */
export async function verifyOutgoingRefund({
  txHash: candidateHash,
  sourceA,
  sourceB,
  originalSettlement,
  approval,
  priorVerifiedRefunds = [],
  usedTxHashes = []
}) {
  const fail = reason => ({ verified: false, reason });
  const normalizedHash = hash(candidateHash);
  if (!normalizedHash) return fail('candidate_tx_hash_invalid');
  if (!sourceA || !sourceB || typeof sourceA.sourceId !== 'string' ||
      typeof sourceB.sourceId !== 'string' || !sourceA.sourceId ||
      !sourceB.sourceId || sourceA.sourceId === sourceB.sourceId) {
    return fail('two_distinct_sources_required');
  }
  for (const source of [sourceA, sourceB]) {
    if (typeof source.getChainId !== 'function' ||
        typeof source.getBlockNumber !== 'function' ||
        typeof source.getTransactionReceipt !== 'function') {
      return fail('source_interface_invalid');
    }
  }

  if (originalSettlement?.status !== 'paid_chain_verified' ||
      originalSettlement?.network !== 'eip155:8453' ||
      String(originalSettlement?.tokenContract || '').toLowerCase() !== TOKEN) {
    return fail('original_settlement_not_verified');
  }
  const originalHash = hash(originalSettlement.txHash);
  const receiver = address(originalSettlement.receiver);
  const payer = address(originalSettlement.payer);
  const originalUnits = uint(originalSettlement.amountBaseUnits);
  if (!originalHash || !receiver || !payer || originalUnits === null || originalUnits <= 0n) {
    return fail('original_settlement_evidence_invalid');
  }
  if (approval?.status !== 'approved' ||
      approval?.orderId !== originalSettlement.orderId ||
      hash(approval?.originalSettlementTxHash) !== originalHash ||
      typeof approval?.approvalId !== 'string' || !approval.approvalId ||
      typeof approval?.approvingActor !== 'string' || !approval.approvingActor ||
      typeof approval?.approvedAt !== 'string' || !Number.isFinite(Date.parse(approval.approvedAt))) {
    return fail('refund_approval_invalid');
  }
  const approvedUnits = uint(approval.amountBaseUnits);
  const destination = address(approval.destination);
  if (approvedUnits === null || approvedUnits <= 0n || approvedUnits > originalUnits || !destination) {
    return fail('refund_approval_amount_or_destination_invalid');
  }
  if (!Array.isArray(priorVerifiedRefunds) || !Array.isArray(usedTxHashes)) {
    return fail('refund_history_invalid');
  }

  let alreadyRefunded = 0n;
  const priorHashes = new Set([originalHash]);
  for (const item of priorVerifiedRefunds) {
    const amount = uint(item?.amountBaseUnits);
    const priorHash = hash(item?.txHash);
    if (amount === null || amount <= 0n || !priorHash || priorHashes.has(priorHash)) {
      return fail('refund_history_invalid');
    }
    priorHashes.add(priorHash);
    alreadyRefunded += amount;
  }
  const used = new Set();
  for (const item of usedTxHashes) {
    const value = hash(item);
    if (!value) return fail('used_tx_hash_list_invalid');
    used.add(value);
  }
  if (used.has(normalizedHash) || priorHashes.has(normalizedHash)) return fail('refund_tx_hash_reused');
  if (alreadyRefunded + approvedUnits > originalUnits) return fail('cumulative_refund_exceeds_settlement');

  let observations;
  try {
    observations = await Promise.all([sourceA, sourceB].map(async source => {
      const [chainId, latestBlock, receipt] = await Promise.all([
        source.getChainId(),
        source.getBlockNumber(),
        source.getTransactionReceipt(normalizedHash)
      ]);
      if (BigInt(chainId) !== NETWORK_CHAIN_ID) throw new Error('wrong_chain');
      const latest = typeof latestBlock === 'bigint' ? latestBlock : BigInt(latestBlock);
      const normalized = normalizeReceipt(receipt);
      if (latest < 0n || !normalized) throw new Error('invalid_chain_response');
      return { sourceId: source.sourceId, latest, receipt: normalized };
    }));
  } catch {
    return fail('independent_rpc_unavailable_or_invalid');
  }

  const [a, b] = observations;
  if (a.latest !== b.latest || fingerprint(a.receipt) !== fingerprint(b.receipt)) {
    return fail('independent_sources_disagree');
  }
  const receipt = a.receipt;
  if (receipt.transactionHash !== normalizedHash) return fail('receipt_hash_mismatch');
  if (receipt.status !== '0x1') return fail('refund_transaction_reverted');
  if (receipt.blockNumber > a.latest) return fail('receipt_block_ahead_of_latest');
  if (a.latest - receipt.blockNumber + 1n < 12n) return fail('insufficient_confirmations');

  const relevant = receipt.logs.filter(log =>
    log.address === TOKEN && log.topics[0] === TRANSFER_TOPIC
  );
  const matches = relevant.filter(log =>
    log.topics.length >= 3 &&
    topicAddress(log.topics[1]) === receiver &&
    topicAddress(log.topics[2]) === destination
  );
  if (matches.length !== 1) return fail(matches.length > 1 ? 'ambiguous_duplicate_transfer_events' : 'approved_transfer_event_not_found');
  const event = matches[0];
  if (event.topics.length !== 3 || !/^0x[0-9a-fA-F]{64}$/.test(event.data)) {
    return fail('transfer_event_malformed');
  }
  if (uint(BigInt(event.data).toString()) !== approvedUnits) return fail('refund_amount_mismatch');

  return {
    verified: true,
    reason: 'independently_confirmed_refund_transfer',
    evidence: {
      network: 'eip155:8453',
      tokenContract: TOKEN,
      txHash: normalizedHash,
      blockNumber: receipt.blockNumber.toString(),
      confirmations: Number(a.latest - receipt.blockNumber + 1n),
      sender: receiver,
      recipient: destination,
      amountBaseUnits: approvedUnits.toString(),
      approvalId: approval.approvalId,
      sourceIds: [a.sourceId, b.sourceId]
    }
  };
}
