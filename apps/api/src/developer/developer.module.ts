import { Module } from '@nestjs/common';
import { DeveloperEnterpriseController } from './developer-enterprise.controller';
import { DeveloperEnterpriseService } from './developer-enterprise.service';
import { DeveloperIntelligenceService } from './developer-intelligence.service';
import { DeveloperController } from './developer.controller';
import { DeveloperOpsService } from './developer-ops.service';
import { DeveloperService } from './developer.service';
import { EngineRuntimeService } from './engine-runtime.service';

@Module({
  controllers: [DeveloperController, DeveloperEnterpriseController],
  providers: [
    DeveloperService,
    DeveloperOpsService,
    DeveloperIntelligenceService,
    DeveloperEnterpriseService,
    EngineRuntimeService,
  ],
  exports: [EngineRuntimeService],
})
export class DeveloperModule {}
