-- Support multiple separately approved partial refunds without marking the
-- order fully refunded until cumulative verified refunds equal the settlement.
-- Amounts are capped at 18 decimal digits so SQLite INTEGER arithmetic remains
-- exact and below the signed 64-bit limit used by the database guard.
-- Apply only after the new code and regression tests are reviewed.

ALTER TABLE orders ADD COLUMN original_settlement_amount_base_units TEXT;

-- Backfill already chain-verified orders and keep the immutable gross receipt
-- amount pinned for new settlements as they enter paid_chain_verified.
UPDATE orders
SET original_settlement_amount_base_units = CAST(
  CAST(substr(received_amount_usdc, 1, instr(received_amount_usdc || '.', '.') - 1) AS INTEGER) * 1000000
  + CAST(substr(
      (CASE WHEN instr(received_amount_usdc, '.') > 0
        THEN substr(received_amount_usdc, instr(received_amount_usdc, '.') + 1)
        ELSE '' END) || '000000', 1, 6
    ) AS INTEGER)
  AS TEXT
)
WHERE status IN ('paid_chain_verified', 'refund_pending', 'partial_refunded')
  AND received_amount_usdc IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS orders_pin_refund_amount_after_insert
AFTER INSERT ON orders
WHEN NEW.status = 'paid_chain_verified'
  AND NEW.original_settlement_amount_base_units IS NULL
  AND NEW.received_amount_usdc IS NOT NULL
BEGIN
  UPDATE orders SET original_settlement_amount_base_units = CAST(
    CAST(substr(NEW.received_amount_usdc, 1, instr(NEW.received_amount_usdc || '.', '.') - 1) AS INTEGER) * 1000000
    + CAST(substr(
        (CASE WHEN instr(NEW.received_amount_usdc, '.') > 0
          THEN substr(NEW.received_amount_usdc, instr(NEW.received_amount_usdc, '.') + 1)
          ELSE '' END) || '000000', 1, 6
      ) AS INTEGER)
    AS TEXT
  ) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS orders_pin_refund_amount_after_update
AFTER UPDATE OF status, received_amount_usdc ON orders
WHEN NEW.status = 'paid_chain_verified'
  AND NEW.original_settlement_amount_base_units IS NULL
  AND NEW.received_amount_usdc IS NOT NULL
BEGIN
  UPDATE orders SET original_settlement_amount_base_units = CAST(
    CAST(substr(NEW.received_amount_usdc, 1, instr(NEW.received_amount_usdc || '.', '.') - 1) AS INTEGER) * 1000000
    + CAST(substr(
        (CASE WHEN instr(NEW.received_amount_usdc, '.') > 0
          THEN substr(NEW.received_amount_usdc, instr(NEW.received_amount_usdc, '.') + 1)
          ELSE '' END) || '000000', 1, 6
      ) AS INTEGER)
    AS TEXT
  ) WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS orders_refund_gross_amount_immutable
BEFORE UPDATE OF original_settlement_amount_base_units ON orders
WHEN OLD.original_settlement_amount_base_units IS NOT NULL
  AND NEW.original_settlement_amount_base_units IS NOT OLD.original_settlement_amount_base_units
BEGIN
  SELECT RAISE(ABORT, 'original settlement refund amount is immutable');
END;

CREATE TRIGGER IF NOT EXISTS orders_verified_receipt_amount_immutable
BEFORE UPDATE OF received_amount_usdc ON orders
WHEN OLD.status IN ('paid_chain_verified', 'refund_pending', 'refund_recording', 'partial_refunded', 'refunded')
  AND NEW.received_amount_usdc IS NOT OLD.received_amount_usdc
BEGIN
  SELECT RAISE(ABORT, 'verified settlement amount is immutable');
END;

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
    AND original_settlement_amount_base_units IS NOT NULL
    AND length(original_settlement_amount_base_units) BETWEEN 1 AND 18
    AND original_settlement_amount_base_units NOT GLOB '*[^0-9]*'
    AND CAST(NEW.amount_base_units AS INTEGER) <=
      CAST(original_settlement_amount_base_units AS INTEGER)
      - COALESCE((
          SELECT SUM(CAST(r.amount_base_units AS INTEGER))
          FROM verified_refunds r WHERE r.order_id = orders.id
        ), 0)
    AND (
      CAST(NEW.amount_base_units AS INTEGER) =
        CAST(original_settlement_amount_base_units AS INTEGER)
        - COALESCE((
            SELECT SUM(CAST(r.amount_base_units AS INTEGER))
            FROM verified_refunds r WHERE r.order_id = orders.id
          ), 0)
      OR NEW.partial_refunds_allowed = 1
    )
)
OR length(NEW.amount_base_units) NOT BETWEEN 1 AND 18
OR NEW.amount_base_units GLOB '*[^0-9]*'
OR CAST(NEW.amount_base_units AS INTEGER) <= 0
BEGIN
  SELECT RAISE(ABORT, 'refund approval must match an independently verified Base USDC settlement'); 
END;

DROP TRIGGER IF EXISTS verified_refund_requires_pending_order;
CREATE TRIGGER verified_refund_requires_pending_order
BEFORE INSERT ON verified_refunds
WHEN NOT EXISTS (
  SELECT 1
  FROM refund_approvals a
  JOIN orders o ON o.id = a.order_id
  WHERE a.approval_id = NEW.approval_id
    AND a.order_id = NEW.order_id
    AND o.status = 'refund_recording'
    AND lower(o.recipient) = lower(NEW.sender)
    AND lower(a.destination) = lower(NEW.recipient)
    AND a.amount_base_units = NEW.amount_base_units
    AND lower(o.tx_hash) <> lower(NEW.tx_hash)
    AND length(NEW.amount_base_units) BETWEEN 1 AND 18
    AND NEW.amount_base_units NOT GLOB '*[^0-9]*'
    AND CAST(NEW.amount_base_units AS INTEGER) > 0
    AND CAST(NEW.amount_base_units AS INTEGER) <=
      CAST(o.original_settlement_amount_base_units AS INTEGER)
      - COALESCE((
          SELECT SUM(CAST(r.amount_base_units AS INTEGER))
          FROM verified_refunds r WHERE r.order_id = o.id
        ), 0)
)
BEGIN
  SELECT RAISE(ABORT, 'verified refund must match pending order, approval, sender and destination'); 
END;

DROP TRIGGER IF EXISTS order_refund_finalization_requires_evidence;
CREATE TRIGGER order_refund_finalization_requires_evidence
BEFORE UPDATE OF status ON orders
WHEN OLD.status = 'refund_recording'
  AND NEW.status IN ('partial_refunded', 'refunded')
  AND (
    OLD.original_settlement_amount_base_units IS NULL
    OR length(OLD.original_settlement_amount_base_units) NOT BETWEEN 1 AND 18
    OR OLD.original_settlement_amount_base_units GLOB '*[^0-9]*'
    OR NOT EXISTS (
      SELECT 1 FROM verified_refunds r
      WHERE r.order_id = OLD.id
    )
    OR (
      NEW.status = 'refunded'
      AND (
        SELECT COALESCE(SUM(CAST(r.amount_base_units AS INTEGER)), 0)
        FROM verified_refunds r WHERE r.order_id = OLD.id
      ) <> CAST(OLD.original_settlement_amount_base_units AS INTEGER)
    )
    OR (
      NEW.status = 'partial_refunded'
      AND (
        SELECT COALESCE(SUM(CAST(r.amount_base_units AS INTEGER)), 0)
        FROM verified_refunds r WHERE r.order_id = OLD.id
      ) >= CAST(OLD.original_settlement_amount_base_units AS INTEGER)
    )
    OR NOT EXISTS (
      SELECT 1
      FROM order_events e
      JOIN verified_refunds r ON r.order_id = e.order_id
      WHERE e.order_id = OLD.id
        AND r.rowid = (
          SELECT MAX(latest.rowid) FROM verified_refunds latest
          WHERE latest.order_id = OLD.id
        )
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
  SELECT RAISE(ABORT, 'refund finalization requires verified evidence and audit event');
END;

-- A partial refund is a verified terminal event for that tranche, not for the
-- whole order. It may return to refund_pending only through a fresh admin intent.
