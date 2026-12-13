import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('health')
export class HealthController {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  @Get('live')
  live() {
    return { status: 'ok', service: 'fuelverse-api', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready() {
    try {
      const database = await this.database.check();
      return { status: 'ready', checks: { database }, timestamp: new Date().toISOString() };
    } catch {
      throw new ServiceUnavailableException({ status: 'not_ready', checks: { database: { ok: false } } });
    }
  }
}
