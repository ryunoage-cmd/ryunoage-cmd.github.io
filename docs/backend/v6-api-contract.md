# NOAGE v6 API contract (draft; not deployed)

- GET /health: minimal readiness status, no secrets or customer data.
- POST /v6/bookings: disabled until release approval. Validate all six steps, consent version, service area, cargo and time ranges on server. Server obtains road distance; omakase under 35 km = 1280 + round(distance_m / 10) yen; 35 km or more and charter require individual quote. Never trust browser price. Tax handling pending approval.
- Require random idempotency key; bind to canonical request hash; conflicting reuse returns 409. Insert booking and initial event atomically; retry returns existing result only to authorized request owner. Tracking token recovery/retry design must be finalized before implementation; store token hash, never raw token in logs.
- Admin routes: require verified identity and role on every request. Revision checks prevent concurrent overwrites. Validate state transitions and required proof for each destination.
- Customer tracking: high-entropy token, rate limit, minimal response, no indexing or caching; never expose admin/customer lists. Avoid token leakage via referrer/logs. Proofs use private object storage and authorized short-lived access.
- Notifications: transactional outbox, retry with provider idempotency where supported; do not send real messages in staging.
- Payment: Square hosted checkout, verify signed webhook and event uniqueness; never collect card data directly.
- Release gates: test migrations in isolated D1; private R2; authentication; secrets configured in Cloudflare, never GitHub Pages; retention/deletion policy; backup restore; device tests; approved legal terms and pricing. Production remains disabled.
