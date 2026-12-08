# NOAGE v6 staging deployment runbook
2026-12-08 — not deployed. Production and existing public site must remain unchanged.

## First operator session
Open Cloudflare dashboard > Workers & Pages. Identify existing noage-api Worker and its deployments, bindings, routes and source repository. Record names only; do not copy credentials. Confirm rollback deployment and database backup. Do not edit existing production Worker.
Create a separate staging Worker and disposable D1 database and private R2 bucket only after confirming account access and naming. Suggested names: noage-v6-staging, noage-v6-staging-db, noage-v6-staging-proofs. Do not bind production resources.
Use Cloudflare Access with an explicit administrator allowlist; verify JWT cryptographically and protect direct origin. Never commit secrets.
## Deployment order
1. Deploy health-only entrypoint. Verify GET /health returns staging and bookingEnabled false; all writes return 503.
2. Apply base schema and extension to disposable D1; verify constraints, indexes and rollback plan.
3. Resolve schema/adapter inconsistencies, integrate authenticated read-only admin routes and test authorization.
4. Implement and test server-side route distance, full booking validation, owner binding, atomic booking/status/outbox, private proofs, tracking expiry, payment reconciliation.
5. Use fictional bookings only. Connect test frontend and verify browser origin, iPhone/Android, duplicate submissions, offline behavior and recovery.
6. Connect LINE test recipient and Square sandbox only after consent and signed webhook checks. Never use live charges or real customers.
7. Require explicit release approval, legal review, verified contact information, backups, real-device acceptance tests and production configuration review.
## Stop conditions
Any unexpected production binding, real customer data, enabled booking, failed auth, duplicate charge/notification or exposed proof: stop and investigate. No automatic production switch.
## Current blockers
Cloudflare dashboard and deployed Worker source/configuration not verified. D1/R2 integration, cryptographic authentication, full API routes, real browser tests and external service connections incomplete. Draft modules are not deployable as a complete backend.
