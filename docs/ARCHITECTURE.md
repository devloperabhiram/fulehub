# FUELVERSE Architecture Decisions — Phase 1 + Firebase

## 1. System shape

Phase 1 uses a monorepo with two deployable applications plus Firebase rules/config:

```text
Browser
  ├── Next.js / React / TypeScript / Tailwind CSS
  │     ├── public sign-in screen (local + optional Firebase Auth)
  │     ├── Super Admin workspace (/super-admin, /organizations, /administrators, /storage, /audit-logs)
  │     ├── Developer workspace (/developer, /audit-logs)
  │     ├── Admin workspace (/admin, /storage)
  │     ├── Business role workspaces (/owner, /manager, /accountant, /supervisor, /attendant, /fleet, /customer, /storage)
  │     └── same-origin route handlers (HTTP-only cookie proxy)
  │           └── NestJS API (Express adapter)
  │                 ├── Authentication (Argon2id JWT + Firebase ID token verification + custom tokens)
  │                 ├── Organisation & Station management
  │                 ├── Admin management (org & station scopes)
  │                 ├── Storage Vault (signed V4 URLs + PostgreSQL registry)
  │                 ├── Audit Explorer & Workspace Preferences/Presence
  │                 ├── Developer service health (Node, PG, Firebase, optional engines)
  │                 └── PostgreSQL (authoritative source of truth)
  └── Firebase Client SDK (optional, authenticated via server-minted Custom Token)
        ├── Firebase Authentication
        ├── Cloud Firestore (user_preferences, notifications, support threads)
        ├── Firebase Realtime Database (presence, lightweight status_events)
        └── Firebase Storage (tenant-isolated object storage via signed URLs / rules)
```

## 2. Decisions resolving technology boundaries

| Concern | Decision | Reason |
|---|---|---|
| Next.js and React | Next.js App Router hosts the React application | One frontend framework; avoid creating two independent frontends. |
| Node.js, NestJS and Express | NestJS is the structured backend; Nest's Express adapter handles HTTP | Express is not a second application backend. |
| PostgreSQL and Firestore | PostgreSQL is authoritative for financial and relational business records; Firestore holds preferences, notifications, and support collaboration metadata | Avoid dual sources of truth. |
| Firebase Auth and API JWT | Nest-issued short-lived signed access tokens live in an HTTP-only cookie (`fv_session`). Firebase Auth ID tokens are verified by `firebase-admin` and mapped to existing provisioned PostgreSQL users; custom tokens grant client access to Firestore/RTDB/Storage with server claims | Works seamlessly both locally (without Firebase credentials) and with Firebase Auth enabled; never lets public Firebase sign-up mint privileged accounts. |
| Firebase RTDB | Live user presence (`presence/...`) and lightweight status events (`status_events/...`) | Never stores financial or authoritative operational records. |
| Firebase Storage | Tenant-isolated document vault (`organizations/{orgId}/...`) backed by PostgreSQL `storage_documents` metadata and V4 signed URLs | Enforces MIME allowlist, 10 MB limit, tenant isolation, and audit logging. |
| IndexedDB | Planned offline cache and outbox (Phase 3) | Pending writes must sync through the API and pass the same validation/idempotency rules. |
| Python / C++ / Java | Separate internal/specialised engines (Phase 3+) | Read authorised data through explicit contracts; never own core transactions. |
| Three.js and GSAP | Reserved for Phase 5 3D marketing/visualisation and advanced motion | Keep daily operational screens fast and accessible. |

## 3. Authentication and access boundaries

- Platform roles: `SUPER_ADMIN`, `DEVELOPER`, `ADMIN`.
- Organisation roles: `OWNER`, `MANAGER`, `ACCOUNTANT`, `SUPERVISOR`, `ATTENDANT`, `FLEET_CUSTOMER`, `CUSTOMER`.
- Platform roles are stored on the `users` table. Organisation roles are stored in `organization_memberships`.
- Admin organisation and station grants live in `admin_scopes` and are managed by Super Admin only.
- Firebase Custom Tokens embed `{ platformRole, orgIds, orgRoles }` minted exclusively by the NestJS backend so `firestore.rules`, `database.rules.json`, and `storage.rules` enforce identical tenant isolation.
- Developer accounts are explicitly blocked from customer/tenant `storage_documents` endpoints.
- Every business endpoint enforces organisation/station scope checks in the API. Frontend navigation is never a security boundary.

## 4. Session model

1. Browser submits credentials to `/api/auth/login` or a Firebase ID token to `/api/auth/firebase-login`.
2. Next.js forwards to NestJS and stores the API token in an HTTP-only, SameSite=Lax cookie (`fv_session`).
3. Browser JavaScript never reads the API session token.
4. When Firebase is configured, the authenticated client fetches a short-lived Firebase Custom Token from `/api/backend/auth/firebase-token` to connect Firestore/RTDB/Storage under Security Rules.
5. Password resets, disabling and soft deletion increment `token_version` to invalidate existing API sessions.
6. Production must use HTTPS and `COOKIE_SECURE=true`.

## 5. Data model introduced in Phase 1

- `users` (including `firebase_uid`)
- `organizations`
- `stations`
- `organization_memberships`
- `admin_scopes` (org-level and station-level)
- `storage_documents`
- `user_preferences`
- `audit_logs`
- `schema_migrations`

## 6. Developer health model

- Node/NestJS: process is live when the protected developer endpoint responds.
- PostgreSQL: actual `SELECT 1` probe with measured latency.
- Firebase Auth / Firestore / RTDB / Storage: live SDK probes with measured latency when configured; `not_configured` when credentials/URL/bucket are absent.
- Python, C/C++, Java and automation: `not_configured` when their health URL is absent; real HTTP probes only when the URL is provided.
- A panel status is never marked healthy just because a card exists in the UI.
