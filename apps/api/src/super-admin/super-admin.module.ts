import { Module } from '@nestjs/common';
import { SuperAdminController } from './super-admin.controller';
import { SuperAdminOpsService } from './super-admin-ops.service';
import { SuperAdminService } from './super-admin.service';

@Module({
  controllers: [SuperAdminController],
  providers: [SuperAdminService, SuperAdminOpsService],
})
export class SuperAdminModule {}
