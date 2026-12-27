-- Enforce the append-only audit contract at the database layer.
-- Apply only after the migration has been reviewed and the deferred CI gate passes.
CREATE TRIGGER IF NOT EXISTS order_events_no_update
BEFORE UPDATE ON order_events
BEGIN
  SELECT RAISE(ABORT, 'order audit events are immutable');
END;

CREATE TRIGGER IF NOT EXISTS order_events_no_delete
BEFORE DELETE ON order_events
BEGIN
  SELECT RAISE(ABORT, 'order audit events are immutable');
END;
