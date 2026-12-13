import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AdminsModule } from './admins/admins.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BusinessModule } from './business/business.module';
import { CommonModule } from './common/common.module';
import { TelemetryMiddleware } from './common/telemetry.service';
import { DashboardModule } from './dashboard/dashboard.module';
import { DatabaseModule } from './database/database.module';
import { DeveloperModule } from './developer/developer.module';
import { FirebaseModule } from './firebase/firebase.module';
import { HealthModule } from './health/health.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { StorageModule } from './storage/storage.module';
import { SuperAdminModule } from './super-admin/super-admin.module';
import { WorkspaceModule } from './workspace/workspace.module';

@Module({
  imports: [
    DatabaseModule,
    FirebaseModule,
    CommonModule,
    AuthModule,
    BusinessModule,
    HealthModule,
    DashboardModule,
    OrganizationsModule,
    AdminsModule,
    DeveloperModule,
    SuperAdminModule,
    StorageModule,
    AuditModule,
    WorkspaceModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TelemetryMiddleware).forRoutes('{*path}');
  }
}
