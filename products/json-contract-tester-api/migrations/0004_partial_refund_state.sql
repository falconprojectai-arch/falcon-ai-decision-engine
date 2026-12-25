-- Support multiple separately approved partial refunds without marking the
-- order fully refunded until cumulative verified refunds equal the settlement.
-- Apply only after the new code and regression tests are reviewed.

DROP TRIGGER IF EXISTS refund_approval_requires_verified_order;
CREATE TRIGGER refund_approval_requires_verified_order
BEFORE INSERT ON refund_approvals
WHEN NOT EXISTS (
  SELECT 1 FROM orders
  WHERE id = NEW.order_id
    AND status IN ('paid_chain_verified', 'refund_pending', 'partial_refunded')
    AND lower(tx_hash) = lower(NEW.original_settlement_tx_hash)
    AND lower(token_contract) = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
    AND network = 'eip155:8453'
)
BEGIN
  SELECT RAISE(ABORT, 'refund approval must match an independently verified Base USDC settlement');
END;

DROP TRIGGER IF EXISTS order_refund_finalization_requires_evidence;
CREATE TRIGGER order_refund_finalization_requires_evidence
BEFORE UPDATE OF status ON orders
WHEN OLD.status = 'refund_recording'
  AND NEW.status IN ('partial_refunded', 'refunded')
  AND (
    NOT EXISTS (
      SELECT 1 FROM verified_refunds r
      WHERE r.order_id = OLD.id
    )
    OR NOT EXISTS (
      SELECT 1 FROM order_events e
      JOIN verified_refunds r ON r.order_id = e.order_id
      WHERE e.order_id = OLD.id
        AND e.event_type = 'refund_chain_verified'
        AND e.new_status = NEW.status
        AND json_extract(e.details_json, '$.refund_id') = r.refund_id
        AND json_extract(e.details_json, '$.approval_id') = r.approval_id
        AND lower(json_extract(e.details_json, '$.tx_hash')) = lower(r.tx_hash)
        AND json_extract(e.details_json, '$.amount_base_units') = r.amount_base_units
        AND lower(json_extract(e.details_json, '$.destination')) = lower(r.recipient)
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'refund finalization requires matching verified evidence and audit event');
END;

-- A partial refund is a verified terminal event for that tranche, not for the
-- whole order. It may return to refund_pending only through a fresh admin intent.
