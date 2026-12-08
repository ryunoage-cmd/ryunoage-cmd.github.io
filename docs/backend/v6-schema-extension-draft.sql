-- Staging migration proposal; apply once to disposable database after base schema.
ALTER TABLE bookings ADD COLUMN payment_method TEXT CHECK(payment_method IN ('現金','銀行振込','Square','請求書払い'));
ALTER TABLE bookings ADD COLUMN quote_final INTEGER NOT NULL DEFAULT 0 CHECK(quote_final IN (0,1));
ALTER TABLE bookings ADD COLUMN completed_at TEXT;
ALTER TABLE bookings ADD COLUMN tracking_expires_at TEXT;
ALTER TABLE bookings ADD COLUMN tracking_revoked_at TEXT;
CREATE TABLE checkout_attempts (
 id TEXT PRIMARY KEY,
 booking_id TEXT NOT NULL REFERENCES bookings(id),
 quote_revision INTEGER NOT NULL CHECK(quote_revision>=0),
 amount_yen INTEGER NOT NULL CHECK(amount_yen>0),
 idempotency_key TEXT NOT NULL UNIQUE,
 provider_order_id TEXT UNIQUE,
 provider_payment_id TEXT UNIQUE,
 state TEXT NOT NULL CHECK(state IN ('pending','created','paid','failed','uncertain')),
 UNIQUE(booking_id,quote_revision)
);
CREATE TABLE payment_webhook_events (
 event_id TEXT PRIMARY KEY,
 processed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE handoff_records (
 id TEXT PRIMARY KEY,
 booking_id TEXT NOT NULL REFERENCES bookings(id),
 stage TEXT NOT NULL CHECK(stage IN ('pickup','delivery')),
 destination_index INTEGER NOT NULL CHECK(destination_index BETWEEN 0 AND 7),
 package_count INTEGER NOT NULL CHECK(package_count>0),
 receiver_name TEXT,
 recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(booking_id,stage,destination_index)
);
CREATE INDEX notification_pending ON notification_outbox(state,next_attempt_at);
-- Existing tracking credentials remain disabled until explicit expiry backfill and policy approval.
-- No live migration, no automatic checkout creation. Immutable records require application authorization.
