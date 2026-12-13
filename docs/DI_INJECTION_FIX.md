# NestJS Dependency Injection Fix

## Symptom

The login endpoint returned HTTP 500 (`Internal server error`) and the API logged `Cannot read properties of undefined (reading 'login')` from `AuthController.login`. This meant the controller's `AuthService` reference was `undefined`.

## Root cause addressed

The API is run in development using `tsx watch`, which transpiles TypeScript via `esbuild`. `esbuild` does not emit TypeScript `design:paramtypes` reflection metadata, so NestJS constructor injection without explicit `@Inject(...)` decorators leaves constructor-injected parameters undefined under `tsx` (and `reflect-metadata` alone does not populate `design:paramtypes`).

## Fix

All constructor-injected dependencies across every controller, service, and guard in `apps/api/src/` now use explicit `@Inject(Token)` decorators, including:

- `auth` (`AuthController`, `AuthService`)
- `common` (`AuditService`, `JwtAuthGuard`, `GlobalRolesGuard` with `@Inject(Reflector)`)
- `health` (`HealthController`)
- `dashboard` (`DashboardController`, `DashboardService`)
- `organizations` (`OrganizationsController`, `OrganizationsService`)
- `admins` (`AdminsController`, `AdminsService`)
- `developer` (`DeveloperController`, `DeveloperService`)
- `storage` (`StorageController`, `StorageService`)
- `audit` (`AuditController`)
- `workspace` (`WorkspaceController`, `WorkspaceService`)

## Verification

Run the automated test suite (which boots `AppModule` under `tsx` and tests controller/service DI resolution), TypeScript checks, and production builds:

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

Then restart any running `npm run dev` process (`Ctrl+C` and `npm.cmd run dev`) so the updated `tsx watch` process loads cleanly.
