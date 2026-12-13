import { Module } from '@nestjs/common';
import { DeveloperModule } from '../developer/developer.module';
import { BusinessController } from './business.controller';
import { BusinessIntelligenceService } from './business-intelligence.service';
import { BusinessOperationsService } from './business-operations.service';
import { BusinessScopeHelper } from './business-scope.helper';

@Module({
  imports: [DeveloperModule],
  controllers: [BusinessController],
  providers: [BusinessScopeHelper, BusinessOperationsService, BusinessIntelligenceService],
})
export class BusinessModule {}
