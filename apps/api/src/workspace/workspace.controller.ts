import { Body, Controller, Get, Inject, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import { PresenceHeartbeatDto, UpdatePreferencesDto } from './workspace.dto';
import { WorkspaceService } from './workspace.service';

@Controller('workspace')
@UseGuards(JwtAuthGuard)
export class WorkspaceController {
  constructor(@Inject(WorkspaceService) private readonly workspace: WorkspaceService) {}

  @Get('preferences')
  getPreferences(@CurrentUser() user: RequestUser) {
    return this.workspace.getPreferences(user);
  }

  @Put('preferences')
  updatePreferences(@CurrentUser() user: RequestUser, @Body() dto: UpdatePreferencesDto) {
    return this.workspace.updatePreferences(user, dto);
  }

  @Post('presence')
  publishPresence(@CurrentUser() user: RequestUser, @Body() dto: PresenceHeartbeatDto) {
    return this.workspace.publishPresence(user, dto.online ?? true);
  }
}
