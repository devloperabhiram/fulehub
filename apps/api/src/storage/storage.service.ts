import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../common/audit.service';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService } from '../firebase/firebase.service';
import { RequestUploadUrlDto } from './storage.dto';

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').slice(0, 120);
  return cleaned || 'document';
}

@Injectable()
export class StorageService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FirebaseService) private readonly firebase: FirebaseService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  private assertNotDeveloper(user: RequestUser): void {
    if (user.platformRole === 'DEVELOPER') {
      throw new ForbiddenException('Developer accounts cannot access customer or tenant storage documents.');
    }
  }

  private async resolveAccessibleOrgIds(user: RequestUser): Promise<{ isSuperAdmin: boolean; orgIds: string[] }> {
    this.assertNotDeveloper(user);
    if (user.platformRole === 'SUPER_ADMIN') {
      return { isSuperAdmin: true, orgIds: [] };
    }
    if (user.platformRole === 'ADMIN') {
      if (!user.adminPermissions.includes('organizations.read') && !user.adminPermissions.includes('stations.read')) {
        throw new ForbiddenException('Your Admin account does not have permission to view organisation documents.');
      }
      const scopes = await this.database.query<{ organization_id: string }>(
        'SELECT DISTINCT organization_id FROM admin_scopes WHERE admin_user_id = $1',
        [user.id],
      );
      return { isSuperAdmin: false, orgIds: scopes.rows.map((r) => r.organization_id) };
    }
    if (!user.memberships.length) {
      throw new ForbiddenException('No active organisation membership found.');
    }
    return { isSuperAdmin: false, orgIds: user.memberships.map((m) => m.organizationId) };
  }

  private async assertCanWriteOrganization(user: RequestUser, organizationId?: string): Promise<string | null> {
    this.assertNotDeveloper(user);
    if (user.platformRole === 'SUPER_ADMIN') {
      return organizationId ?? null;
    }
    if (!organizationId) {
      throw new BadRequestException('organizationId is required for tenant document uploads.');
    }
    if (user.platformRole === 'ADMIN') {
      if (!user.adminPermissions.includes('organizations.read') && !user.adminPermissions.includes('support.manage')) {
        throw new ForbiddenException('Your Admin account lacks document upload permission.');
      }
      const scope = await this.database.query(
        'SELECT id FROM admin_scopes WHERE admin_user_id = $1 AND organization_id = $2',
        [user.id, organizationId],
      );
      if (!scope.rowCount) throw new ForbiddenException('Organisation is outside your Admin scope.');
      return organizationId;
    }

    const membership = user.memberships.find((m) => m.organizationId === organizationId);
    if (!membership) throw new ForbiddenException('Organisation is outside your active membership.');
    if (!['OWNER', 'MANAGER', 'ACCOUNTANT', 'SUPERVISOR'].includes(membership.role)) {
      throw new ForbiddenException('Your role does not permit uploading documents to the organisation vault.');
    }
    return organizationId;
  }

  async list(user: RequestUser, organizationId?: string) {
    const fbStatus = this.firebase.getStatus();
    const access = await this.resolveAccessibleOrgIds(user);

    if (organizationId && !access.isSuperAdmin && !access.orgIds.includes(organizationId)) {
      throw new ForbiddenException('Organisation is outside your access scope.');
    }

    const params: unknown[] = [];
    let where = 'd.deleted_at IS NULL';
    if (organizationId) {
      params.push(organizationId);
      where += ` AND d.organization_id = $${params.length}`;
    } else if (!access.isSuperAdmin) {
      if (!access.orgIds.length) {
        return { configured: fbStatus.storageConfigured, bucket: fbStatus.storageBucket, documents: [] };
      }
      params.push(access.orgIds);
      where += ` AND d.organization_id = ANY($${params.length}::uuid[])`;
    }

    const result = await this.database.query(
      `SELECT d.id, d.organization_id AS "organizationId", o.name AS "organizationName",
              d.station_id AS "stationId", s.name AS "stationName",
              d.original_name AS "originalName", d.content_type AS "contentType",
              d.size_bytes::int AS "sizeBytes", d.category, d.status,
              d.bucket_name AS "bucketName", d.object_path AS "objectPath",
              u.full_name AS "uploadedByName", d.created_at AS "createdAt"
       FROM storage_documents d
       JOIN users u ON u.id = d.uploaded_by
       LEFT JOIN organizations o ON o.id = d.organization_id
       LEFT JOIN stations s ON s.id = d.station_id
       WHERE ${where}
       ORDER BY d.created_at DESC
       LIMIT 100`,
      params,
    );

    return {
      configured: fbStatus.storageConfigured,
      bucket: fbStatus.storageBucket,
      documents: result.rows,
    };
  }

  async requestUploadUrl(dto: RequestUploadUrlDto, user: RequestUser) {
    const fbStatus = this.firebase.getStatus();
    if (!fbStatus.storageConfigured || !fbStatus.storageBucket) {
      throw new ServiceUnavailableException(
        'Firebase Storage is not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY and FIREBASE_STORAGE_BUCKET.',
      );
    }

    this.firebase.validateUploadRequest(dto.contentType, dto.sizeBytes);
    const orgId = await this.assertCanWriteOrganization(user, dto.organizationId);

    if (dto.stationId) {
      if (!orgId) throw new BadRequestException('stationId requires organizationId.');
      const st = await this.database.query(
        'SELECT id FROM stations WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL',
        [dto.stationId, orgId],
      );
      if (!st.rowCount) throw new BadRequestException('Selected station does not belong to the chosen organisation.');
    }

    const docId = randomUUID();
    const category = dto.category ?? 'GENERAL';
    const safeName = sanitizeFileName(dto.fileName);
    const prefix = orgId ? `organizations/${orgId}` : 'platform';
    const objectPath = `${prefix}/${category.toLowerCase()}/${docId}-${safeName}`;

    const { uploadUrl, bucketName } = await this.firebase.createSignedUploadUrl(objectPath, dto.contentType);

    await this.database.query(
      `INSERT INTO storage_documents (id, organization_id, station_id, uploaded_by, bucket_name, object_path, original_name, content_type, size_bytes, category, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING_UPLOAD')`,
      [docId, orgId, dto.stationId ?? null, user.id, bucketName, objectPath, dto.fileName.trim(), dto.contentType, dto.sizeBytes, category],
    );

    await this.audit.record(user, 'STORAGE_UPLOAD_REQUESTED', 'storage_document', docId, {
      organizationId: orgId,
      category,
      contentType: dto.contentType,
      sizeBytes: dto.sizeBytes,
    });

    return { documentId: docId, uploadUrl, objectPath, bucketName, expiresInSeconds: 900 };
  }

  async confirmUpload(id: string, user: RequestUser) {
    const doc = await this.getAccessibleDocument(id, user);
    const exists = await this.firebase.objectExists(doc.object_path);
    if (!exists) {
      throw new BadRequestException('Uploaded object was not found in Firebase Storage yet.');
    }

    const updated = await this.database.query(
      `UPDATE storage_documents SET status = 'ACTIVE', updated_at = NOW()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, status, updated_at AS "updatedAt"`,
      [id],
    );
    await this.audit.record(user, 'STORAGE_UPLOAD_CONFIRMED', 'storage_document', id, { objectPath: doc.object_path });
    return updated.rows[0];
  }

  async getDownloadUrl(id: string, user: RequestUser) {
    const doc = await this.getAccessibleDocument(id, user);
    if (doc.status !== 'ACTIVE') {
      throw new BadRequestException('Document upload has not been confirmed yet.');
    }
    const downloadUrl = await this.firebase.createSignedDownloadUrl(doc.object_path);
    return { id: doc.id, originalName: doc.original_name, downloadUrl, expiresInSeconds: 600 };
  }

  async softDelete(id: string, user: RequestUser) {
    const doc = await this.getAccessibleDocument(id, user);
    if (user.platformRole !== 'SUPER_ADMIN') {
      if (!doc.organization_id) throw new ForbiddenException('Only Super Admin can remove platform documents.');
      await this.assertCanWriteOrganization(user, doc.organization_id);
    }

    await this.database.query(
      `UPDATE storage_documents SET status = 'DELETED', deleted_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [id],
    );
    if (this.firebase.getStatus().storageConfigured) {
      await this.firebase.deleteObject(doc.object_path).catch(() => undefined);
    }
    await this.audit.record(user, 'STORAGE_DOCUMENT_DELETED', 'storage_document', id, { objectPath: doc.object_path });
    return { success: true };
  }

  private async getAccessibleDocument(id: string, user: RequestUser) {
    const access = await this.resolveAccessibleOrgIds(user);
    const result = await this.database.query<{
      id: string;
      organization_id: string | null;
      object_path: string;
      original_name: string;
      status: string;
    }>(
      'SELECT id, organization_id, object_path, original_name, status FROM storage_documents WHERE id = $1 AND deleted_at IS NULL',
      [id],
    );
    const doc = result.rows[0];
    if (!doc) throw new NotFoundException('Storage document not found.');
    if (!access.isSuperAdmin && (!doc.organization_id || !access.orgIds.includes(doc.organization_id))) {
      throw new ForbiddenException('You do not have access to this document.');
    }
    return doc;
  }
}
