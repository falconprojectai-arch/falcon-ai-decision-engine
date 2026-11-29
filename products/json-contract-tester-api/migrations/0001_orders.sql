-- Durable order register and append-only audit trail.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  customer_ref TEXT NOT NULL,
  amount_usdc TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USDC',
  network TEXT NOT NULL DEFAULT 'eip155:8453',
  status TEXT NOT NULL DEFAULT 'inquiry_only',
  tx_hash TEXT UNIQUE,
  token_contract TEXT,
  recipient TEXT,
  payer_address TEXT,
  receipt_status TEXT,
  received_amount_usdc TEXT,
  block_number TEXT,
  confirmations INTEGER,
  network_fee TEXT,
  refund_tx_hash TEXT UNIQUE,
  refund_amount_usdc TEXT,
  refund_recipient TEXT,
  evidence_url TEXT,
  operator_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS order_events (
  event_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  event_type TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  actor TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_events_order_id ON order_events(order_id, created_at DESC);
