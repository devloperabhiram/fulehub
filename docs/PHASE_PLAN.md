# FUELVERSE Development Plan

## Phase 1 — Foundation + Firebase Infrastructure (current deliverable)

- [x] Monorepo with Next.js web and NestJS API.
- [x] Light liquid-glass responsive design system.
- [x] Sign-in with HTTP-only session cookie proxy (`POST /api/auth/login` and `POST /api/auth/firebase-login`).
- [x] Platform and organisation role model with dedicated role routes (`/super-admin`, `/developer`, `/admin`, `/owner`, `/manager`, `/accountant`, `/supervisor`, `/attendant`, `/fleet`, `/customer`).
- [x] PostgreSQL multi-file migration (`001_phase1_foundation.sql`, `002_firebase_and_phase1_hardening.sql`) and bootstrap script.
- [x] Super Admin overview, organisation & multi-station CRUD, suspend/soft-delete/restore.
- [x] First station and Owner provisioning during organisation creation.
- [x] Admin create/list/update/suspend/soft-delete/restore/password reset.
- [x] Admin organisation-level and station-level scope UI + custom permission assignment.
- [x] Temporary password forced-change workflow.
- [x] Audit log explorer (`/audit-logs`) for Super Admin and Developer.
- [x] Firebase Authentication adapter, server-minted custom tokens, and `firebase_uid` account linkage.
- [x] Cloud Firestore preferences sync + `firestore.rules` + `firestore.indexes.json`.
- [x] Firebase Realtime Database live presence + `database.rules.json`.
- [x] Firebase Storage tenant-isolated signed-URL Document Vault (`/storage`) + `storage.rules`.
- [x] Developer health checks for real API, PostgreSQL, Firebase Auth/Firestore/RTDB/Storage, and optional engine probes.
- [x] Database-backed summary cards; no fake metrics.
- [x] Automated unit and security tests (`npm test`).
- [ ] Full policy engine with per-feature business module permissions (Phase 2+).

## Phase 2 — Core fuel-station business

- Organisation/station setup and configuration.
- Fuel grades, dispensers, nozzles and price history.
- Opening/closing totalizer readings.
- Tank and calibration records; dip readings.
- Fuel receipts and delivery verification.
- Shift creation, assignment, closing and approvals.
- Cash/UPI/card/credit tender records.
- Daily reconciliation and owner reports.
- Employee and credit-customer management.

Acceptance criteria: calculations are unit-tested, records are tenant-scoped, approved closings have correction/reversal paths, and pilot data agrees with station records.

## Phase 3 — Specialised engines and offline sync

- Python analytics service with versioned, explainable models.
- Java Spring Boot integration/handler hub.
- C/C++ native library or edge service only where justified.
- IndexedDB offline outbox and conflict-safe synchronisation.

Acceptance criteria: documented service contracts, service authentication, idempotent event handling, observed health checks, failure/retry tests, and no duplicate source of truth.

## Phase 4 — Intelligence and business ecosystem

- Exception Centre.
- Demand forecasting and anomaly indicators.
- Fleet/vehicle/driver portal and credit controls.
- Customer CRM and loyalty.
- Suppliers, invoices and document vault workflows.
- Maintenance, safety and compliance workflows.
- Multi-station reports and Owner Morning Brief.

Acceptance criteria: analytics are validated against historical data, alerts include evidence and resolution workflow, and no automated system makes unsupported accusations.

## Phase 5 — Premium enterprise experience

- Three.js landing-page visualisation.
- GSAP motion system and advanced 3D visualisations.
- Enterprise integrations with verified vendor interfaces.
- Subscription billing and customer support operations.
- Performance, accessibility, security and disaster-recovery validation.

Acceptance criteria: measured performance budgets, reduced-motion mode, responsive testing, penetration testing, backup restore drills and production runbooks.
