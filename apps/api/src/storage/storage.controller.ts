import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import { RequestUploadUrlDto } from './storage.dto';
import { StorageService } from './storage.service';

@Controller('storage')
@UseGuards(JwtAuthGuard)
export class StorageController {
  constructor(@Inject(StorageService) private readonly storage: StorageService) {}

  @Get('documents')
  list(@CurrentUser() user: RequestUser, @Query('organizationId') organizationId?: string) {
    return this.storage.list(user, organizationId);
  }

  @Post('upload-url')
  requestUploadUrl(@Body() dto: RequestUploadUrlDto, @CurrentUser() user: RequestUser) {
    return this.storage.requestUploadUrl(dto, user);
  }

  @Post(':id/confirm')
  confirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.storage.confirmUpload(id, user);
  }

  @Get(':id/download-url')
  downloadUrl(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.storage.getDownloadUrl(id, user);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.storage.softDelete(id, user);
  }
}
