import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { RequestUser } from '../common/types';
import { DatabaseService } from '../database/database.service';
import { FirebaseService, UserPreferencesDoc } from '../firebase/firebase.service';
import { UpdatePreferencesDto } from './workspace.dto';

@Injectable()
export class WorkspaceService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FirebaseService) private readonly firebase: FirebaseService,
  ) {}

  async getPreferences(user: RequestUser) {
    const fbStatus = this.firebase.getStatus();
    const pgResult = await this.database.query<{
      default_station_id: string | null;
      reduced_motion: boolean;
      compact_tables: boolean;
      notifications_enabled: boolean;
      sync_backend: string;
      updated_at: string;
    }>(
      `SELECT default_station_id, reduced_motion, compact_tables, notifications_enabled, sync_backend, updated_at
       FROM user_preferences WHERE user_id = $1`,
      [user.id],
    );

    const pgRow = pgResult.rows[0];
    let firestoreDoc: UserPreferencesDoc | null = null;
    if (fbStatus.firestoreConfigured) {
      firestoreDoc = await this.firebase.getUserPreferences(user.id).catch(() => null);
    }

    const preferences: UserPreferencesDoc = {
      reducedMotion: firestoreDoc?.reducedMotion ?? pgRow?.reduced_motion ?? false,
      compactTables: firestoreDoc?.compactTables ?? pgRow?.compact_tables ?? false,
      notificationsEnabled: firestoreDoc?.notificationsEnabled ?? pgRow?.notifications_enabled ?? true,
      defaultStationId: firestoreDoc?.defaultStationId ?? pgRow?.default_station_id ?? null,
      updatedAt: firestoreDoc?.updatedAt ?? pgRow?.updated_at ?? new Date().toISOString(),
    };

    return {
      preferences,
      firebase: {
        firestoreConfigured: fbStatus.firestoreConfigured,
        rtdbConfigured: fbStatus.rtdbConfigured,
        storageConfigured: fbStatus.storageConfigured,
      },
      syncBackend: fbStatus.firestoreConfigured ? 'firestore+postgresql' : 'postgresql',
    };
  }

  async updatePreferences(user: RequestUser, dto: UpdatePreferencesDto) {
    if (dto.defaultStationId) {
      const orgIds = user.memberships.map((m) => m.organizationId);
      if (user.platformRole !== 'SUPER_ADMIN') {
        const stationCheck = await this.database.query(
          'SELECT id FROM stations WHERE id = $1 AND organization_id = ANY($2::uuid[]) AND deleted_at IS NULL',
          [dto.defaultStationId, orgIds],
        );
        if (!stationCheck.rowCount) {
          throw new BadRequestException('Selected default station is not in your active organisations.');
        }
      }
    }

    const current = await this.getPreferences(user);
    const fbStatus = this.firebase.getStatus();
    const syncBackend = fbStatus.firestoreConfigured ? 'firestore+postgresql' : 'postgresql';
    const next: UserPreferencesDoc = {
      reducedMotion: dto.reducedMotion ?? current.preferences.reducedMotion,
      compactTables: dto.compactTables ?? current.preferences.compactTables,
      notificationsEnabled: dto.notificationsEnabled ?? current.preferences.notificationsEnabled,
      defaultStationId: dto.defaultStationId === undefined ? current.preferences.defaultStationId : dto.defaultStationId,
      updatedAt: new Date().toISOString(),
    };

    await this.database.query(
      `INSERT INTO user_preferences (user_id, default_station_id, reduced_motion, compact_tables, notifications_enabled, sync_backend, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         default_station_id = EXCLUDED.default_station_id,
         reduced_motion = EXCLUDED.reduced_motion,
         compact_tables = EXCLUDED.compact_tables,
         notifications_enabled = EXCLUDED.notifications_enabled,
         sync_backend = EXCLUDED.sync_backend,
         updated_at = NOW()`,
      [user.id, next.defaultStationId, next.reducedMotion, next.compactTables, next.notificationsEnabled, syncBackend],
    );

    if (fbStatus.firestoreConfigured) {
      await this.firebase.upsertUserPreferences(user.id, next);
    }

    return {
      preferences: next,
      firebase: {
        firestoreConfigured: fbStatus.firestoreConfigured,
        rtdbConfigured: fbStatus.rtdbConfigured,
        storageConfigured: fbStatus.storageConfigured,
      },
      syncBackend,
    };
  }

  async publishPresence(user: RequestUser, online = true) {
    const fbStatus = this.firebase.getStatus();
    if (!fbStatus.rtdbConfigured) {
      return { published: false, rtdbConfigured: false, path: null };
    }
    const scopePath = user.platformRole
      ? 'platform'
      : user.memberships[0]
        ? `organizations/${user.memberships[0].organizationId}`
        : 'platform';

    const published = await this.firebase.publishPresence(scopePath, user.id, online).catch(() => false);
    return { published, rtdbConfigured: true, path: `presence/${scopePath}/${user.id}` };
  }
}
