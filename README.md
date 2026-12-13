# FUELVERSE — Phase 1 Foundation + Firebase Ecosystem

A runnable starting point for the FUELVERSE fuel-retail SaaS platform. Phase 1 establishes the web workspace, core API, PostgreSQL foundation, authentication, tenant records, scoped Admin accounts, role-specific business routes, and the integrated Firebase ecosystem (Firebase Authentication, Cloud Firestore, Firebase Storage, and Firebase Realtime Database).

> Fuel dispensing, tank calculations, shift settlement, accounting, Python, Java, C/C++, IndexedDB offline outbox, Three.js and GSAP implementation remain in later phases as described in `docs/ARCHITECTURE.md` and `docs/PHASE_PLAN.md`.

## Phase 1 included

- Next.js App Router + React + TypeScript + Tailwind CSS 4.
- Light Liquid Glass UI, responsive sidebar and mobile navigation.
- Role-specific workspaces: `/super-admin`, `/developer`, `/admin`, `/owner`, `/manager`, `/accountant`, `/supervisor`, `/attendant`, `/fleet`, `/customer`, plus `/storage`, `/audit-logs`, and `/preferences`.
- NestJS 12 API using Express adapter.
- PostgreSQL schema (`001_phase1_foundation.sql`, `002_firebase_and_phase1_hardening.sql`) and SQL migration runner.
- Argon2id password hashing and signed session tokens in an HTTP-only cookie proxy (`fv_session`).
- Super Admin organisation creation, multi-station management, suspension/activation, and soft deletion/restore.
- Super Admin Admin-account creation, organisation & station scope assignment, custom permission assignment, activation/suspension, soft deletion/restore, and password reset.
- Audit trail explorer (`/audit-logs`) backed by PostgreSQL `audit_logs`.
- **Firebase Authentication**: server-side ID token verification (`POST /api/auth/firebase-login`), `firebase_uid` account linkage for provisioned users, server-minted custom tokens (`GET /api/auth/firebase-token`), and optional client sign-in controls.
- **Cloud Firestore**: workspace preferences sync (`user_preferences`) + production Security Rules (`firestore.rules`) and indexes (`firestore.indexes.json`).
- **Firebase Realtime Database**: live session presence (`presence/...`) + `database.rules.json`.
- **Firebase Storage**: tenant-isolated Document Vault (`/storage`) using V4 signed upload/download URLs tracked in PostgreSQL `storage_documents` + `storage.rules`.
- Developer health view checking live Node API, PostgreSQL, Firebase Auth, Firestore, RTDB, Storage, and optional external engine health URLs.
- Automated unit and security tests (`npm test`).

## Requirements

- Node.js 22.12+ (recommended for the Next.js 16 / NestJS 12 toolchain).
- npm 10+.
- PostgreSQL 14+.
- Optional: A Firebase project with Authentication, Firestore, Realtime Database, and Storage enabled.

## 1. Configure environment

From the project root:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Edit `apps/api/.env`:

- Set `DATABASE_URL` to your PostgreSQL database.
- Set `JWT_SECRET` to a cryptographically random value of at least 32 characters.
- Set initial Super Admin and Developer bootstrap email/password values. Bootstrap passwords must be at least 16 characters.
- (Optional) Configure Firebase Admin credentials (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_DATABASE_URL`, `FIREBASE_STORAGE_BUCKET`).

Edit `apps/web/.env`:

- (Optional) Set `NEXT_PUBLIC_FIREBASE_*` keys from your Firebase Web App config to enable client-side Firebase Auth, RTDB presence, Firestore sync, and Storage uploads.

Do not commit `.env` files or share passwords in screenshots or prompts.

## 2. Create the database

For a local development database, start the included PostgreSQL container:

```bash
docker compose up -d postgres
```

Then run:

```bash
npm install
npm run db:migrate
npm run db:bootstrap
```

## 3. Deploy Firebase Rules (when Firebase project is connected)

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use <your-firebase-project-id>
npx -y firebase-tools@latest deploy --only firestore,database,storage
```

## 4. Run tests and applications

```bash
npm test
npm run typecheck
npm run build
npm run dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/api
- API liveness: http://localhost:4000/api/health/live
- API readiness: http://localhost:4000/api/health/ready

## Security notes

- The API validates the token against the current user record and `token_version` on each authenticated request. Disabling an Admin, deleting an Admin, or resetting a password invalidates existing access tokens.
- Firebase ID token login only authenticates already-provisioned, active PostgreSQL users; public Firebase sign-up cannot create Super Admin, Developer, Admin, or tenant accounts.
- Super Admin and Developer are separate platform roles. Developer accounts cannot read customer/tenant `storage_documents`.
- Admin endpoints are guarded server-side (`dashboard.read`, `organizations.read`, `stations.read`). Other permission keys are stored for later modules and must be wired to their endpoints before those modules go live.
- Configure HTTPS, secure cookies (`COOKIE_SECURE=true`), Firebase Storage bucket CORS, rate limits at the edge, database backups, secret management, monitoring, and a tested recovery plan before production.

## Important Phase 1 limitations

- Local environment requires PostgreSQL (and Docker or local Postgres service) plus `.env` files before starting the API or running migrations.
- Without Firebase credentials, all Firebase services report `not_configured` honestly and the app runs cleanly on PostgreSQL + local JWT sessions.
- No payment gateway, email/SMS/WhatsApp delivery, or external vendor automation integration is connected.
- No Python, Java, or native C/C++ engine is included in this Phase 1 runtime. The Developer Panel probes optional health URLs if configured.
- No actual fuel, tank, nozzle, shift, payroll, fleet, or accounting transaction modules are implemented yet.

See `docs/ARCHITECTURE.md`, `docs/PHASE_PLAN.md`, and `docs/IMPLEMENTATION_STATUS.md` before extending the system.
