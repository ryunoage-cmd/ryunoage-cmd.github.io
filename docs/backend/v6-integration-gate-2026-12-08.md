# NOAGE v6 integration gate — 2026-12-08

Production release: BLOCKED. Existing public site unchanged. No real data or payments.

## Repository inventory
- v6-schema.sql: OK
- v6-api-contract.md: OK
- v6-security-draft.mjs: OK
- v6-workflow-draft.mjs: OK
- v6-booking-validation-draft.mjs: OK
- v6-notification-draft.mjs: OK
- v6-square-draft.mjs: OK
- v6-d1-booking-draft.mjs: OK
- v6-d1-admin-draft.mjs: OK
- v6-d1-status-draft.mjs: OK
- v6-d1-tracking-draft.mjs: OK
- v6-private-proof-draft.mjs: OK
- v6-proof-storage-draft.mjs: OK

OK means file retrieved and, for JS, syntax parsed after removing module declarations; not integration testing.

## Required before staging deployment
1. Confirm existing Worker source, D1/R2 bindings, staging environment and Cloudflare access. Never commit secrets.
2. Implement actual verified admin identity and customer owner/session binding, tracking expiry/revocation, rate limiting and no-store responses.
3. Align schema with payment method, final quote, provider order/payment IDs, checkout idempotency, immutable handoff receiver/time/count, completed_at and proof verification. Add migrations; test against disposable D1.
4. Wire HTTP routes to validation, server distance calculation, booking insert, admin list/status, tracking and proof storage. Keep real booking disabled. Verify transactional concurrency and duplicate requests with actual D1.
5. Implement trusted image decoding/re-encoding, private R2, orphan reconciliation and proof authorization; verify all destinations before completion.
6. Wire transactional notification outbox, recipient consent, LINE credentials and push subscriptions; use test recipients only.
7. Square sandbox checkout and signed webhook verification, order reconciliation and duplicate event handling. No live charges.
8. Connect test frontend, test iPhone/Android, offline/recovery, full fictional booking-to-report workflow. Confirm legal documents and operator details before public switch.

## Operator checkpoint
Need access to Cloudflare Worker configuration and staging resources. Do not request API tokens in chat. Confirm current bindings and existing deployment before any change. Do not deploy drafts directly.

## Post-audit handoff
Static patches committed for booking payment/cargo fields, status replay and all-destination proof checks, tracking expiry, Square field mapping, notification retry policy, admin identity and proof authorization, and demo restore flags. These patches have not passed integrated execution tests. Recheck SQL bindings and module contracts against disposable D1 before enabling any route.
Next operator action: open Workers & Pages and inspect existing Worker names and bindings without editing. First deployment must be the isolated health-only Worker, not the draft router. Verify GET /health (200, bookingEnabled false), GET /unknown (404), POST /health (503). Stop if production bindings appear. Record only nonsecret resource names and test outcomes. No real bookings, LINE sends or payments.
