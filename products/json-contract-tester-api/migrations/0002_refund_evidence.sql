-- Immutable refund authorization and independently verified outgoing evidence.
-- This migration creates storage only. It does not expose a refund route,
-- execute transfers, or permit an order to become "refunded".

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS refund_approvals (
  approval_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  original_settlement_tx_hash TEXT NOT NULL CHECK (
    length(original_settlement_tx_hash) = 66
    AND lower(substr(original_settlement_tx_hash, 1, 2)) = '0x'
    AND lower(substr(original_settlement_tx_hash, 3)) NOT GLOB '*[^0-9a-f]*'
  ),
  amount_base_units TEXT NOT NULL CHECK (
    length(amount_base_units) BETWEEN 1 AND 78
    AND amount_base_units NOT GLOB '*[^0-9]*'
    AND amount_base_units NOT IN ('0', '')
  ),
  destination TEXT NOT NULL CHECK (
    length(destination) = 42
    AND lower(substr(destination, 1, 2)) = '0x'
    AND lower(substr(destination, 3)) NOT GLOB '*[^0-9a-f]*'
  ),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  requesting_actor TEXT NOT NULL CHECK (length(trim(requesting_actor)) > 0),
  approving_actor TEXT NOT NULL CHECK (length(trim(approving_actor)) > 0),
  approved_at TEXT NOT NULL CHECK (length(trim(approved_at)) > 0),
  partial_refunds_allowed INTEGER NOT NULL DEFAULT 0
    CHECK (partial_refunds_allowed IN (0, 1)),
  created_at TEXT NOT NULL,
  CHECK (requesting_actor <> approving_actor)
);

CREATE INDEX IF NOT EXISTS idx_refund_approvals_order
  ON refund_approvals(order_id, approved_at);

CREATE TABLE IF NOT EXISTS verified_refunds (
  refund_id TEXT PRIMARY KEY,
  approval_id TEXT NOT NULL UNIQUE REFERENCES refund_approvals(approval_id),
  order_id TEXT NOT NULL REFERENCES orders(id),
  network TEXT NOT NULL CHECK (network = 'eip155:8453'),
  token_contract TEXT NOT NULL CHECK (
    lower(token_contract) = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
  ),
  tx_hash TEXT NOT NULL UNIQUE CHECK (
    length(tx_hash) = 66
    AND lower(substr(tx_hash, 1, 2)) = '0x'
    AND lower(substr(tx_hash, 3)) NOT GLOB '*[^0-9a-f]*'
  ),
  sender TEXT NOT NULL CHECK (
    length(sender) = 42
    AND lower(substr(sender, 1, 2)) = '0x'
    AND lower(substr(sender, 3)) NOT GLOB '*[^0-9a-f]*'
  ),
  recipient TEXT NOT NULL CHECK (
    length(recipient) = 42
    AND lower(substr(recipient, 1, 2)) = '0x'
    AND lower(substr(recipient, 3)) NOT GLOB '*[^0-9a-f]*'
  ),
  amount_base_units TEXT NOT NULL CHECK (
    length(amount_base_units) BETWEEN 1 AND 78
    AND amount_base_units NOT GLOB '*[^0-9]*'
    AND amount_base_units NOT IN ('0', '')
  ),
  block_number TEXT NOT NULL,
  confirmations INTEGER NOT NULL CHECK (confirmations >= 12),
  source_ids_json TEXT NOT NULL CHECK (json_valid(source_ids_json)),
  evidence_json TEXT NOT NULL CHECK (json_valid(evidence_json)),
  verified_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_verified_refunds_order
  ON verified_refunds(order_id, verified_at);

-- Bind every approval to the already verified original order settlement.
CREATE TRIGGER IF NOT EXISTS refund_approval_requires_verified_order
BEFORE INSERT ON refund_approvals
WHEN NOT EXISTS (
  SELECT 1 FROM orders
  WHERE id = NEW.order_id
    AND status IN ('paid_chain_verified', 'refund_pending')
    AND lower(tx_hash) = lower(NEW.original_settlement_tx_hash)
    AND lower(token_contract) = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
    AND network = 'eip155:8453'
)
BEGIN
  SELECT RAISE(ABORT, 'refund approval must match an independently verified Base USDC settlement');
END;

-- A verified refund row must match its immutable approval and the order's
-- verified receiving wallet. The chain verifier remains responsible for the
-- transaction receipt, confirmation count, exact transfer event and amount cap.
CREATE TRIGGER IF NOT EXISTS verified_refund_requires_pending_order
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
)
BEGIN
  SELECT RAISE(ABORT, 'verified refund must match pending order, approval, sender and destination');
END;

-- Refund authorizations and verification evidence are append-only.
CREATE TRIGGER IF NOT EXISTS refund_approvals_no_update
BEFORE UPDATE ON refund_approvals
BEGIN
  SELECT RAISE(ABORT, 'refund approvals are immutable');
END;

CREATE TRIGGER IF NOT EXISTS refund_approvals_no_delete
BEFORE DELETE ON refund_approvals
BEGIN
  SELECT RAISE(ABORT, 'refund approvals are immutable');
END;

CREATE TRIGGER IF NOT EXISTS verified_refunds_no_update
BEFORE UPDATE ON verified_refunds
BEGIN
  SELECT RAISE(ABORT, 'verified refund evidence is immutable');
END;

CREATE TRIGGER IF NOT EXISTS verified_refunds_no_delete
BEFORE DELETE ON verified_refunds
BEGIN
  SELECT RAISE(ABORT, 'verified refund evidence is immutable');
END;

-- Finalization is impossible unless the same order has both immutable chain
-- evidence and its matching audit event. The recording state is claimed inside
-- the same D1 batch, preventing concurrent distinct refund transactions from
-- both passing a stale refund_pending read.
CREATE TRIGGER IF NOT EXISTS order_refund_finalization_requires_evidence
BEFORE UPDATE OF status ON orders
WHEN OLD.status = 'refund_recording'
  AND NEW.status = 'refunded'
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
        AND e.new_status = 'refunded'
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
