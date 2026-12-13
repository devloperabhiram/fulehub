# Implementation Status — Phase 1 + Firebase Ecosystem

| Area | Status | Notes |
|---|---|---|
| Next.js / React / TypeScript | Implemented | App Router, client workspace screens, and role-based route boundaries. |
| Tailwind CSS 4 setup | Implemented | Tailwind configured; visual system uses custom CSS tokens for glass surfaces. |
| Liquid Glass light UI | Implemented | Responsive sidebar, cards, status badges, mobile navigation, reduced-motion preferences. |
| Super Admin Panel | Implemented (Phase 1) | Overview, organisation & multi-station management, Admin management, station & org scopes, custom permissions, audit trail, storage vault, deleted-record restore. |
| Developer Panel | Implemented (Phase 1) | Live API, PostgreSQL, Firebase Auth/Firestore/RTDB/Storage probes, audit trail explorer, and optional external engine probes. |
| Admin Panel | Implemented (Phase 1) | Assigned organisation & station lists, `dashboard.read` / `organizations.read` / `stations.read` checks, document vault access when permitted, centrally managed scope notice. |
| Business Role Workspaces | Foundation | Dedicated routes for `/owner`, `/manager`, `/accountant`, `/supervisor`, `/attendant`, `/fleet`, `/customer` backed by live PostgreSQL memberships and stations. |
| NestJS API | Implemented | Auth (local + Firebase ID token + custom token), roles, dashboard, organisations/stations, admins, storage vault, audit explorer, workspace preferences/presence, developer health. |
| PostgreSQL | Implemented | Authoritative relational schema (`001_phase1_foundation.sql`, `002_firebase_and_phase1_hardening.sql`) and multi-file migration runner. |
| Firebase Authentication | Implemented (Adapter) | `firebase-admin` token verification (`POST /api/auth/firebase-login`), `firebase_uid` linkage for provisioned accounts, server-minted custom tokens (`GET /api/auth/firebase-token`), and optional client login UI. Requires Firebase project credentials. |
| Cloud Firestore | Implemented (Metadata & Rules) | User preferences sync (`user_preferences`), notification/support security rules (`firestore.rules`), and composite indexes (`firestore.indexes.json`). Requires Firebase project credentials. |
| Firebase Realtime Database | Implemented (Presence & Rules) | Live user presence (`presence/{scope}/{userId}`) & `.info/connected` hook, status event helper, and `database.rules.json`. Requires `FIREBASE_DATABASE_URL`. |
| Firebase Storage | Implemented (Signed Vault & Rules) | Tenant-isolated V4 signed upload/download URLs tracked in PostgreSQL `storage_documents`, MIME/size validation, and `storage.rules`. Requires `FIREBASE_STORAGE_BUCKET`. |
| Session security | Implemented for Phase 1 | HTTP-only cookie proxy (`fv_session`) + token version revocation + automated unit/security tests. |
| Tenant isolation | Implemented (Phase 1) | Organisation & station scope enforcement in API guards, storage paths, and Firebase security rules. |
| Python engine | Planned | Not bundled in Phase 1. Optional health URL probe only. |
| C/C++ engine | Planned | Native build environment and device/vendor interface required. |
| Java Handler Hub | Planned | Separate Spring Boot service required. |
| IndexedDB offline sync | Planned | Phase 3; offline outbox and conflict-safe sync. |
| Three.js / GSAP | Planned | Phase 5; not loaded into operational pages yet. |
| Fuel business modules | Not yet implemented | Phase 2 onward. |
| Payments / messaging / vendor APIs | Not connected | Requires account credentials and partner support. |
