import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { GlobalRolesGuard } from './global-roles.guard';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TelemetryMiddleware, TelemetryService } from './telemetry.service';

@Global()
@Module({
  providers: [AuditService, JwtAuthGuard, GlobalRolesGuard, TelemetryService, TelemetryMiddleware],
  exports: [AuditService, JwtAuthGuard, GlobalRolesGuard, TelemetryService, TelemetryMiddleware],
})
export class CommonModule {}
