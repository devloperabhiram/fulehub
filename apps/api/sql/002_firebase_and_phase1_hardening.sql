-- FUELVERSE Phase 1 Hardening + Firebase Metadata Registry (PostgreSQL)
-- Run via: npm run db:migrate -w @fuelverse/api

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS firebase_uid TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_active_uq
  ON users (firebase_uid)
  WHERE firebase_uid IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS storage_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NULL REFERENCES organizations(id),
  station_id UUID NULL REFERENCES stations(id),
  uploaded_by UUID NOT NULL REFERENCES users(id),
  storage_provider TEXT NOT NULL DEFAULT 'FIREBASE_STORAGE',
  bucket_name TEXT NOT NULL,
  object_path TEXT NOT NULL,
  original_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  category TEXT NOT NULL DEFAULT 'GENERAL',
  status TEXT NOT NULL DEFAULT 'PENDING_UPLOAD' CHECK (status IN ('PENDING_UPLOAD', 'ACTIVE', 'ARCHIVED', 'DELETED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS storage_documents_org_idx
  ON storage_documents (organization_id, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS storage_documents_uploader_idx
  ON storage_documents (uploaded_by, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  default_station_id UUID NULL REFERENCES stations(id),
  reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
  compact_tables BOOLEAN NOT NULL DEFAULT FALSE,
  notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sync_backend TEXT NOT NULL DEFAULT 'postgresql',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
