import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { AuthController } from '../src/auth/auth.controller';
import { AuthService } from '../src/auth/auth.service';
import { AdminsController } from '../src/admins/admins.controller';
import { AdminsService } from '../src/admins/admins.service';
import { AuditController } from '../src/audit/audit.controller';
import { OrganizationsService } from '../src/organizations/organizations.service';
import { BusinessController } from '../src/business/business.controller';
import { BusinessOperationsService } from '../src/business/business-operations.service';
import { BusinessScopeHelper } from '../src/business/business-scope.helper';
import { DashboardController } from '../src/dashboard/dashboard.controller';
import { DatabaseService } from '../src/database/database.service';
import { DeveloperController } from '../src/developer/developer.controller';
import { DeveloperEnterpriseController } from '../src/developer/developer-enterprise.controller';
import { DeveloperEnterpriseService } from '../src/developer/developer-enterprise.service';
import { DeveloperIntelligenceService } from '../src/developer/developer-intelligence.service';
import { DeveloperOpsService } from '../src/developer/developer-ops.service';
import { EngineRuntimeService } from '../src/developer/engine-runtime.service';
import { GlobalRolesGuard } from '../src/common/global-roles.guard';
import { HealthController } from '../src/health/health.controller';
import { OrganizationsController } from '../src/organizations/organizations.controller';
import { StorageController } from '../src/storage/storage.controller';
import { StorageService } from '../src/storage/storage.service';
import { SuperAdminController } from '../src/super-admin/super-admin.controller';
import { SuperAdminService } from '../src/super-admin/super-admin.service';
import { WorkspaceController } from '../src/workspace/workspace.controller';
import { FirebaseService } from '../src/firebase/firebase.service';
import type { RequestUser } from '../src/common/types';

function mockExecutionContext(user: Partial<RequestUser> | undefined) {
  return {
    getHandler: () => () => undefined,
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as never;
}

test('GlobalRolesGuard blocks Developer from SUPER_ADMIN routes and Admin from DEVELOPER routes', () => {
  const reflector = {
    getAllAndOverride: () => ['SUPER_ADMIN'],
  } as unknown as Reflector;
  const guard = new GlobalRolesGuard(reflector);

  assert.throws(
    () => guard.canActivate(mockExecutionContext({ platformRole: 'DEVELOPER' })),
    ForbiddenException,
  );
  assert.throws(
    () => guard.canActivate(mockExecutionContext({ platformRole: 'ADMIN' })),
    ForbiddenException,
  );
  assert.equal(guard.canActivate(mockExecutionContext({ platformRole: 'SUPER_ADMIN' })), true);
});

test('FirebaseService reports not_configured honestly when credentials are absent', async () => {
  const savedProjectId = process.env.FIREBASE_PROJECT_ID;
  const savedEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const savedKey = process.env.FIREBASE_PRIVATE_KEY;
  const savedAdc = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  delete process.env.FIREBASE_PROJECT_ID;
  delete process.env.FIREBASE_CLIENT_EMAIL;
  delete process.env.FIREBASE_PRIVATE_KEY;
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

  try {
    const firebase = new FirebaseService();
    const status = firebase.getStatus();
    assert.equal(status.configured, false);
    assert.equal(status.authConfigured, false);
    assert.equal(status.firestoreConfigured, false);
    assert.equal(status.rtdbConfigured, false);
    assert.equal(status.storageConfigured, false);

    const probes = await firebase.probeHealth();
    assert.equal(probes.length, 4);
    for (const probe of probes) {
      assert.equal(probe.status, 'not_configured');
      assert.equal(probe.configured, false);
    }
  } finally {
    if (savedProjectId !== undefined) process.env.FIREBASE_PROJECT_ID = savedProjectId;
    if (savedEmail !== undefined) process.env.FIREBASE_CLIENT_EMAIL = savedEmail;
    if (savedKey !== undefined) process.env.FIREBASE_PRIVATE_KEY = savedKey;
    if (savedAdc !== undefined) process.env.GOOGLE_APPLICATION_CREDENTIALS = savedAdc;
  }
});

test('FirebaseService.validateUploadRequest enforces MIME allowlist and 10 MB limit', () => {
  const firebase = new FirebaseService();
  assert.doesNotThrow(() => firebase.validateUploadRequest('application/pdf', 1024));
  assert.doesNotThrow(() => firebase.validateUploadRequest('image/png', 10 * 1024 * 1024));

  assert.throws(() => firebase.validateUploadRequest('text/html', 100), BadRequestException);
  assert.throws(() => firebase.validateUploadRequest('application/x-msdownload', 100), BadRequestException);
  assert.throws(() => firebase.validateUploadRequest('application/pdf', 0), BadRequestException);
  assert.throws(() => firebase.validateUploadRequest('application/pdf', 10 * 1024 * 1024 + 1), BadRequestException);
});

test('StorageService enforces developer isolation, tenant isolation and storage config checks', async () => {
  const mockDb = {
    query: async () => ({ rows: [], rowCount: 0 }),
  } as never;
  const firebase = new FirebaseService();
  const mockAudit = { record: async () => undefined } as never;
  const storage = new StorageService(mockDb, firebase, mockAudit);

  const developer: RequestUser = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'dev@fuelverse.in',
    fullName: 'Dev',
    platformRole: 'DEVELOPER',
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };

  await assert.rejects(() => storage.list(developer), ForbiddenException);

  const owner: RequestUser = {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'owner@station.in',
    fullName: 'Owner',
    platformRole: null,
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [
      {
        organizationId: '11111111-1111-4111-8111-111111111111',
        organizationName: 'Org A',
        role: 'OWNER',
      },
    ],
  };

  await assert.rejects(
    () => storage.list(owner, '22222222-2222-4222-8222-222222222222'),
    ForbiddenException,
  );

  await assert.rejects(
    () =>
      storage.requestUploadUrl(
        {
          organizationId: '11111111-1111-4111-8111-111111111111',
          fileName: 'invoice.pdf',
          contentType: 'application/pdf',
          sizeBytes: 2048,
        },
        owner,
      ),
    ServiceUnavailableException,
  );
});

test('AuthService.loginWithFirebase refuses unprovisioned or unverified Firebase users', async () => {
  const mockDb = {
    query: async () => ({ rows: [], rowCount: 0 }),
  } as never;
  const fakeFirebase = {
    verifyIdToken: async () => ({
      uid: 'fb-uid-123',
      email: 'stranger@example.com',
      email_verified: false,
    }),
  } as never;
  const mockAudit = { record: async () => undefined } as never;
  const auth = new AuthService(mockDb, fakeFirebase, mockAudit);

  await assert.rejects(() => auth.loginWithFirebase('fake-token-string-over-20-chars'), ForbiddenException);
});

test('NestJS AppModule resolves all controllers and AuthController.login DI under tsx', async () => {
  const savedDbUrl = process.env.DATABASE_URL;
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = 'postgresql://postgres:test@127.0.0.1:5432/fuelverse_test';
  }

  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    const authController = app.get(AuthController);
    const database = app.get(DatabaseService);
    assert.ok(authController);
    assert.ok(app.get(HealthController));
    assert.ok(app.get(DashboardController));
    assert.ok(app.get(BusinessController));
    assert.ok(app.get(OrganizationsController));
    assert.ok(app.get(AdminsController));
    assert.ok(app.get(DeveloperController));
    assert.ok(app.get(DeveloperEnterpriseController));
    assert.ok(app.get(SuperAdminController));
    assert.ok(app.get(StorageController));
    assert.ok(app.get(AuditController));
    assert.ok(app.get(WorkspaceController));

    database.query = (async () => ({ rows: [], rowCount: 0 })) as never;
    await assert.rejects(
      () => authController.login({ email: 'missing@fuelverse.in', password: 'wrong-password' }),
      UnauthorizedException,
    );
  } finally {
    await app.close();
    if (savedDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedDbUrl;
  }
});

test('DeveloperOpsService enforces Read-Only SQL Analyzer, CONFIRM-RESTORE, and Production deployment gates', async () => {
  const mockDb = {
    query: async (sql: string) => {
      if (sql.includes('deployment_releases')) {
        return {
          rows: [{ id: 'rel-1', environment: 'PRODUCTION', approval_status: 'PENDING', backup_verified: false, rollback_version: null }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as never;
  const mockAudit = { record: async () => undefined } as never;
  const ops = new DeveloperOpsService(mockDb, new FirebaseService(), { getLiveSnapshot: () => ({}) } as never, mockAudit);
  const devUser: RequestUser = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'dev@fuelverse.in',
    fullName: 'Dev',
    platformRole: 'DEVELOPER',
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };

  await assert.rejects(() => ops.analyzeReadOnlyQuery({ sql: 'DELETE FROM users' }, devUser), ForbiddenException);
  await assert.rejects(() => ops.analyzeReadOnlyQuery({ sql: 'SELECT 1; DROP TABLE users' }, devUser), BadRequestException);
  await assert.rejects(() => ops.executeRestore({ backupId: 'b1', confirmPhrase: 'WRONG' }, devUser), BadRequestException);
  await assert.rejects(() => ops.executeDeployment('rel-1', devUser), ForbiddenException);
});

test('SuperAdminService isolates Developer accounts and blocks self-suspension', async () => {
  const mockDb = {
    query: async (sql: string) => {
      if (sql.includes('SELECT platform_role FROM users')) {
        return { rows: [{ platform_role: 'DEVELOPER' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  } as never;
  const mockAudit = { record: async () => undefined } as never;
  const service = new SuperAdminService(mockDb, mockAudit);
  const superAdmin: RequestUser = {
    id: '00000000-0000-4000-8000-000000000099',
    email: 'super@fuelverse.in',
    fullName: 'Super',
    platformRole: 'SUPER_ADMIN',
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };

  await assert.rejects(() => service.updateUserStatus(superAdmin.id, false, superAdmin), BadRequestException);
  await assert.rejects(() => service.updateUserStatus('00000000-0000-4000-8000-000000000001', false, superAdmin), BadRequestException);
});

test('AuthService.requestEmailChange rejects identical email before touching Firebase', async () => {
  const auth = new AuthService({ query: async () => ({ rows: [], rowCount: 0 }) } as never, new FirebaseService(), { record: async () => undefined } as never);
  const user: RequestUser = {
    id: '00000000-0000-4000-8000-000000000010',
    email: 'owner@fuelverse.in',
    fullName: 'Owner',
    platformRole: null,
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };
  await assert.rejects(() => auth.requestEmailChange(user, 'owner@fuelverse.in'), BadRequestException);
});

test('EngineRuntimeService executes real Python (NumPy/Pandas) and C/C++ Native engines and blocks unallowed routes', async () => {
  const runtime = new EngineRuntimeService();

  const pyHealth = await runtime.probeEngine('python', 'Python Analytics Engine');
  assert.equal(pyHealth.status, 'healthy');
  assert.equal(pyHealth.mode, 'local-runtime');

  const pyWork = await runtime.executeWorkload('python', '/analyze/sales', {
    records: [
      { product: 'MS', liters: 20, amount: 2000 },
      { product: 'HSD', liters: 40, amount: 3600 },
    ],
  });
  assert.equal((pyWork.result as { rowCount: number }).rowCount, 2);
  assert.equal((pyWork.result as { totalLiters: number }).totalLiters, 60);

  const nativeHealth = await runtime.probeEngine('native', 'C/C++ Native Engine');
  assert.equal(nativeHealth.status, 'healthy');
  assert.equal(nativeHealth.mode, 'local-runtime');

  const nativeWork = await runtime.executeWorkload('native', '/compute/flow-metrics', {
    openingTotalizer: 1000,
    closingTotalizer: 1200,
    observedLiters: 200,
    temperatureC: 25,
    densityKgM3: 745,
  });
  assert.equal((nativeWork.result as { totalizerDeltaLiters: number }).totalizerDeltaLiters, 200);
  assert.ok((nativeWork.result as { crc32: string }).crc32);

  await assert.rejects(() => runtime.executeWorkload('python', '/etc/passwd', {}), BadRequestException);
});

test('AuthService.login handles malformed password hashes and database unavailability without 500 Internal Server Error', async () => {
  const malformedHashDb = {
    query: async (sql: string) => {
      if (sql.includes('FROM users')) {
        return {
          rows: [
            {
              id: '00000000-0000-4000-8000-000000000055',
              email: 'user@fuelverse.in',
              full_name: 'User',
              password_hash: 'not-a-valid-argon2-hash',
              platform_role: 'SUPER_ADMIN',
              admin_category: null,
              admin_permissions: [],
              token_version: 0,
              is_active: true,
              must_change_password: false,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as never;

  const authWithBadHash = new AuthService(malformedHashDb, new FirebaseService(), { record: async () => undefined } as never);
  await assert.rejects(() => authWithBadHash.login('user@fuelverse.in', 'SomePassword123!'), UnauthorizedException);

  const offlineDb = {
    query: async () => {
      const err = new Error('connect ECONNREFUSED 127.0.0.1:5432') as Error & { code?: string };
      err.code = 'ECONNREFUSED';
      throw err;
    },
  } as never;

  const authOffline = new AuthService(offlineDb, new FirebaseService(), { record: async () => undefined } as never);
  await assert.rejects(() => authOffline.login('user@fuelverse.in', 'SomePassword123!'), ServiceUnavailableException);
});

test('AuthService.loginWithFirebase error messages do not expose Firebase branding', async () => {
  const auth = new AuthService(
    { query: async () => ({ rows: [], rowCount: 0 }) } as never,
    { verifyIdToken: async () => { throw new Error('invalid token'); } } as never,
    { record: async () => undefined } as never,
  );
  await assert.rejects(
    () => auth.loginWithFirebase('fake-token-string-over-20-chars'),
    (error: unknown) => {
      assert.ok(error instanceof UnauthorizedException);
      assert.equal(/firebase/i.test(error.message), false);
      return true;
    },
  );
});

test('DeveloperIntelligenceService.askCopilot returns read-only evidence-backed diagnostics', async () => {
  const mockDb = {
    query: async () => ({ rows: [], rowCount: 0 }),
    check: async () => ({ ok: true, latencyMs: 2 }),
  } as never;
  const mockDev = {
    overview: async () => ({
      summary: { activeServices: 3, totalServices: 5, activeIncidents: 0 },
      performance: { ramUsagePct: 42, ramUsedMb: 4096, ramTotalMb: 8192, cpuUsagePct: 12, diskUsagePct: 30, diskUsedGb: 30, diskTotalGb: 100, dbQueryLatencyMs: 2 },
      checks: [{ key: 'java', label: 'Java Enterprise Hub', status: 'not_configured', configured: false, detail: 'Not deployed' }],
    }),
  } as never;
  const intel = new DeveloperIntelligenceService(
    mockDb,
    new FirebaseService(),
    { getLiveSnapshot: () => ({ avgLatencyMs: 12, p50LatencyMs: 10, p95LatencyMs: 25, p99LatencyMs: 40, requestsPerMinute: 4, errorRatePct: 0, totalRequests: 10, totalErrors: 0 }) } as never,
    { record: async () => undefined } as never,
    mockDev,
    new EngineRuntimeService(),
  );
  const devUser: RequestUser = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'dev@fuelverse.in',
    fullName: 'Dev',
    platformRole: 'DEVELOPER',
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };

  const session = await intel.askCopilot({ mode: 'DIAGNOSE', prompt: 'Why is the Java Handler Hub disconnected?' }, devUser);
  assert.equal(session.mode, 'DIAGNOSE');
  assert.ok(Number(session.confidencePct) >= 80);
  assert.match(String(session.answer), /Java Enterprise Hub/);

  const overview = await intel.getCopilotOverview();
  assert.equal(overview.guardrailPolicy.mode, 'READ_ONLY_ADVISOR');
  assert.equal(overview.guardrailPolicy.autonomousProductionMutations, false);
});

test('DeveloperEnterpriseService enforces non-empty workflows and masks integration secrets', async () => {
  const mockDb = {
    query: async () => ({ rows: [{ id: 'int-1', key: 'github', name: 'GitHub', category: 'DEVELOPMENT', provider: 'GitHub', status: 'DEGRADED', hasSecret: true }], rowCount: 1 }),
  } as never;
  const ent = new DeveloperEnterpriseService(
    mockDb,
    new FirebaseService(),
    { record: async () => undefined } as never,
    new EngineRuntimeService(),
  );
  const devUser: RequestUser = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'dev@fuelverse.in',
    fullName: 'Dev',
    platformRole: 'DEVELOPER',
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };

  await assert.rejects(
    () => ent.createWorkflow({ name: 'Empty', description: 'Invalid empty flow', triggerType: 'MANUAL', blocks: [] }, devUser),
    BadRequestException,
  );

  const created = await ent.createIntegration(
    { key: 'github', name: 'GitHub', category: 'DEVELOPMENT', provider: 'GitHub', secretValue: 'ghp_super_secret_token' },
    devUser,
  );
  assert.equal(created.hasSecret, true);
  assert.equal('secretValue' in created, false);
});

test('BusinessScopeHelper enforces multi-tenant isolation and BusinessOperationsService validates manual readings', async () => {
  const scope = new BusinessScopeHelper();
  const attendant: RequestUser = {
    id: '00000000-0000-4000-8000-000000000021',
    email: 'attendant@station.in',
    fullName: 'Attendant',
    platformRole: null,
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [
      {
        organizationId: '11111111-1111-4111-8111-111111111111',
        organizationName: 'Org A',
        role: 'ATTENDANT',
      },
    ],
  };

  assert.throws(
    () => scope.resolveOrganizationContext(attendant, '22222222-2222-4222-8222-222222222222'),
    ForbiddenException,
  );
  assert.throws(() => scope.requireOrgRoles('ATTENDANT', ['OWNER', 'ACCOUNTANT'], 'post ledger entries'), ForbiddenException);

  const ops = new BusinessOperationsService({ query: async () => ({ rows: [], rowCount: 0 }) } as never, { record: async () => undefined } as never, scope);
  await assert.rejects(
    () =>
      ops.recordNozzleReading(
        {
          nozzleId: '33333333-3333-4333-8333-333333333333',
          openingReading: 500,
          closingReading: 450,
        },
        attendant,
      ),
    BadRequestException,
  );
});

test('AuthService.loginWithFirebase relinks verified Google identity when existing firebase_uid differs without collision', async () => {
  process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-characters-ok';
  const executedSql: string[] = [];
  const mockDb = {
    query: async (sql: string) => {
      executedSql.push(sql);
      if (sql.includes('WHERE firebase_uid = $1 AND deleted_at IS NULL')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL')) {
        return {
          rows: [
            {
              id: '00000000-0000-4000-8000-000000000050',
              email: 'owner@fuelstation.in',
              full_name: 'Station Owner',
              password_hash: 'hash',
              firebase_uid: '00000000-0000-4000-8000-000000000050',
              platform_role: null,
              admin_category: null,
              admin_permissions: [],
              token_version: 1,
              is_active: true,
              must_change_password: true,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('WHERE firebase_uid = $1 AND id <> $2')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('FROM users WHERE id = $1 AND deleted_at IS NULL')) {
        return {
          rows: [
            {
              id: '00000000-0000-4000-8000-000000000050',
              email: 'owner@fuelstation.in',
              full_name: 'Station Owner',
              platform_role: null,
              admin_category: null,
              admin_permissions: [],
              token_version: 1,
              is_active: true,
              must_change_password: false,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as never;

  const mockFirebase = {
    verifyIdToken: async () => ({
      uid: 'google-oauth-uid-999',
      email: 'owner@fuelstation.in',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    }),
  } as never;

  const auth = new AuthService(mockDb, mockFirebase, { record: async () => undefined } as never);
  const res = await auth.loginWithFirebase('dummy.firebase.id.token.value');
  assert.ok(res.accessToken);
  assert.ok(executedSql.some((q) => q.includes('UPDATE users SET firebase_uid = $2')));
});

test('AuthService.completePasswordSetup hashes new password into PostgreSQL and clears must_change_password', async () => {
  const updates: unknown[][] = [];
  const mockDb = {
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes('SELECT id, email, firebase_uid, is_active FROM users')) {
        return {
          rows: [
            {
              id: '00000000-0000-4000-8000-000000000060',
              email: 'invited.admin@fuelverse.in',
              firebase_uid: '00000000-0000-4000-8000-000000000060',
              is_active: true,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE users SET')) {
        updates.push(params);
      }
      return { rows: [], rowCount: 1 };
    },
  } as never;

  const mockFirebase = {
    verifyIdToken: async () => ({
      uid: '00000000-0000-4000-8000-000000000060',
      email: 'invited.admin@fuelverse.in',
      email_verified: true,
    }),
  } as never;

  const auth = new AuthService(mockDb, mockFirebase, { record: async () => undefined } as never);
  const result = await auth.completePasswordSetup('valid.firebase.id.token.123456', 'StrongPumpPass#2026');
  assert.equal(result.ok, true);
  assert.equal(result.email, 'invited.admin@fuelverse.in');
  assert.equal(updates.length, 1);
  assert.match(String(updates[0][1]), /^\$argon2id\$/);
});

test('Invitations for Admins, Owners, and Staff issue email setup delivery without exposing random passwords', async () => {
  const fakeFirebase = {
    provisionPasswordSetupInvite: async ({ email }: { email: string }) => ({
      firebaseUid: 'fb-uid-1',
      email,
      emailSent: true,
      delivery: 'email_sent' as const,
      detail: `Password setup link sent to ${email} via Firebase Authentication.`,
      setupLink: null,
    }),
  } as never;

  const actor: RequestUser = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'super@fuelverse.in',
    fullName: 'Super Admin',
    platformRole: 'SUPER_ADMIN',
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };

  const mockAdminDb = {
    transaction: async (fn: (client: { query: (sql: string) => Promise<{ rows: Array<{ id: string }>; rowCount: number }> }) => Promise<string>) =>
      fn({
        query: async () => ({ rows: [{ id: '00000000-0000-4000-8000-000000000070' }], rowCount: 1 }),
      }),
    query: async () => ({ rows: [], rowCount: 0 }),
  } as never;
  const adminsService = new AdminsService(mockAdminDb, { record: async () => undefined } as never, fakeFirebase);
  const adminRes = await adminsService.create({ fullName: 'Support Lead', email: 'support@fuelverse.in' }, actor);
  assert.equal('temporaryPassword' in adminRes.invitation, false);
  assert.equal(adminRes.invitation.emailSent, true);
  assert.equal(adminRes.invitation.delivery, 'email_sent');

  const mockOrgDb = {
    transaction: async (
      fn: (client: {
        query: () => Promise<{ rows: Array<{ id: string; name?: string; slug?: string; status?: string }>; rowCount: number }>;
      }) => Promise<{ organization: { id: string; name: string; slug: string; status: string }; ownerUserId: string }>,
    ) =>
      fn({
        query: async () => ({ rows: [{ id: '00000000-0000-4000-8000-000000000080', name: 'Jai Hind Fuel', slug: 'jai-hind', status: 'ACTIVE' }], rowCount: 1 }),
      }),
    query: async () => ({ rows: [], rowCount: 0 }),
  } as never;
  const orgsService = new OrganizationsService(mockOrgDb, { record: async () => undefined } as never, fakeFirebase);
  const orgRes = await orgsService.create(
    {
      name: 'Jai Hind Fuel',
      slug: 'jai-hind',
      ownerFullName: 'Ramesh Patel',
      ownerEmail: 'owner@jaihindfuel.in',
    },
    actor,
  );
  assert.equal('temporaryPassword' in orgRes.ownerInvitation, false);
  assert.equal(orgRes.ownerInvitation.emailSent, true);

  const scope = new BusinessScopeHelper();
  const managerUser: RequestUser = {
    id: '00000000-0000-4000-8000-000000000090',
    email: 'manager@jaihindfuel.in',
    fullName: 'Manager',
    platformRole: null,
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [{ organizationId: '11111111-1111-4111-8111-111111111111', organizationName: 'Jai Hind', role: 'MANAGER' }],
  };
  const ops = new BusinessOperationsService(
    { query: async () => ({ rows: [], rowCount: 0 }) } as never,
    { record: async () => undefined } as never,
    scope,
    fakeFirebase,
  );
  await assert.rejects(
    () => ops.inviteStaffAccount({ fullName: 'Other Manager', email: 'm2@jaihindfuel.in', role: 'MANAGER' }, managerUser),
    ForbiddenException,
  );
});

test('DeveloperIntelligenceService generates distinct technical reports via Python engine and avoids fake billing costs', async () => {
  const mockDb = {
    query: async () => ({ rows: [], rowCount: 0 }),
  } as never;
  const mockDev = {
    overview: async () => ({
      summary: { activeServices: 3, totalServices: 3, activeIncidents: 0, overallHealth: 'HEALTHY', availabilityPct: 100 },
      performance: { apiResponseTimeMs: 8, p95LatencyMs: 14, errorRatePct: 0, cpuUsagePct: 15, ramUsagePct: 50, ramUsedMb: 4000, ramTotalMb: 8000, diskUsagePct: 40, diskUsedGb: 40, diskTotalGb: 100 },
      checks: [{ key: 'python', label: 'Python Analytics Engine', status: 'healthy', configured: true, latencyMs: 12, detail: 'ready' }],
    }),
  } as never;
  const intel = new DeveloperIntelligenceService(
    mockDb,
    new FirebaseService(),
    { getLiveSnapshot: () => ({ avgLatencyMs: 8, p50LatencyMs: 7, p95LatencyMs: 14, p99LatencyMs: 20, requestsPerMinute: 6, errorRatePct: 0, totalRequests: 12, totalErrors: 0, recentRequests: [] }) } as never,
    { record: async () => undefined } as never,
    mockDev,
    new EngineRuntimeService(),
  );
  const devUser: RequestUser = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'dev@fuelverse.in',
    fullName: 'Dev',
    platformRole: 'DEVELOPER',
    adminCategory: null,
    adminPermissions: [],
    tokenVersion: 0,
    memberships: [],
  };

  const errReport = await intel.generateTechnicalReport({ reportType: 'ERROR_ANALYSIS' }, devUser);
  const secReport = await intel.generateTechnicalReport({ reportType: 'SECURITY' }, devUser);
  assert.equal(errReport.reportType, 'ERROR_ANALYSIS');
  assert.equal(secReport.reportType, 'SECURITY');
  assert.notDeepEqual(errReport.sections, secReport.sections);

  const cap = await intel.getCapacityAndCost();
  assert.equal(cap.billingIntegration.connected, false);
  assert.equal('estimatedInfrastructureCost' in cap, false);
  assert.ok(cap.billingIntegration.measuredFootprint.length >= 3);
});
