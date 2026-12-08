-- NOAGE D1 proposed schema. Not deployed. No customer data.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS bookings (
 id TEXT PRIMARY KEY,
 idempotency_key TEXT NOT NULL UNIQUE,
 request_hash TEXT NOT NULL,
 tracking_token_hash TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL DEFAULT '仮受付' CHECK(status IN ('仮受付','予約確定','集荷へ移動中','集荷完了','配送中','配達完了','受付不可','キャンセル')),
 plan TEXT NOT NULL CHECK(plan IN ('omakase','charter')),
 distance_m INTEGER CHECK(distance_m >= 0),
 quote_yen INTEGER CHECK(quote_yen >= 0),
 customer_json TEXT NOT NULL CHECK(json_valid(customer_json)),
 pickup_json TEXT NOT NULL CHECK(json_valid(pickup_json)),
 destinations_json TEXT NOT NULL CHECK(json_valid(destinations_json)),
 schedule_json TEXT NOT NULL CHECK(json_valid(schedule_json)),
 cargo_json TEXT NOT NULL CHECK(json_valid(cargo_json)),
 handoff_json TEXT NOT NULL CHECK(json_valid(handoff_json)),
 consent_version TEXT NOT NULL,
 consent_at TEXT NOT NULL,
 payment_status TEXT NOT NULL DEFAULT '未確認',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS booking_events (
 id TEXT PRIMARY KEY,
 booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
 status TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS booking_events_lookup ON booking_events(booking_id,created_at);
CREATE TABLE IF NOT EXISTS proofs (
 id TEXT PRIMARY KEY,
 booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
 destination_index INTEGER NOT NULL DEFAULT 0 CHECK(destination_index>=0),
 kind TEXT NOT NULL CHECK(kind IN ('pickup_photo','delivery_photo','signature')),
 object_key TEXT NOT NULL UNIQUE,
 mime_type TEXT NOT NULL CHECK(mime_type IN ('image/jpeg','image/png')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notification_outbox (
 id TEXT PRIMARY KEY,
 booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
 event_id TEXT NOT NULL REFERENCES booking_events(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('line','email')),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','sent','failed')),
 attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt_at TEXT,
 UNIQUE(event_id,channel)
);
CREATE INDEX IF NOT EXISTS bookings_status ON bookings(status,created_at);
