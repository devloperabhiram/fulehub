-- FUELVERSE Phase 1 foundation schema (PostgreSQL)
-- Run via: npm run db:migrate -w @fuelverse/api

DO $$ BEGIN
  CREATE TYPE platform_role AS ENUM ('SUPER_ADMIN', 'DEVELOPER', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE organization_role AS ENUM ('OWNER', 'MANAGER', 'ACCOUNTANT', 'SUPERVISOR', 'ATTENDANT', 'FLEET_CUSTOMER', 'CUSTOMER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  platform_role platform_role NULL,
  admin_category TEXT NULL,
  admin_permissions JSONB NOT NULL DEFAULT '[]'::JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_active_uq ON users (LOWER(email)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS users_platform_role_idx ON users(platform_role) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')),
  primary_contact_name TEXT NULL,
  primary_contact_email TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS organizations_slug_active_uq ON organizations (LOWER(slug)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS organizations_status_idx ON organizations(status) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS stations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL,
  UNIQUE (organization_id, code)
);
CREATE INDEX IF NOT EXISTS stations_org_idx ON stations(organization_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS organization_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  role organization_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, organization_id)
);
CREATE INDEX IF NOT EXISTS memberships_org_role_idx ON organization_memberships(organization_id, role) WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS memberships_user_idx ON organization_memberships(user_id) WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS admin_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES users(id),
  organization_id UUID NOT NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (admin_user_id, organization_id, station_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS admin_scopes_org_unique ON admin_scopes(admin_user_id, organization_id) WHERE station_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS admin_scopes_station_unique ON admin_scopes(admin_user_id, station_id) WHERE station_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS admin_scopes_user_idx ON admin_scopes(admin_user_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID NULL REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  ip_address INET NULL,
  user_agent TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_logs_created_idx ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs(actor_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
