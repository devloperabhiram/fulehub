import { Body, Controller, Delete, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { GlobalRoles } from '../common/global-roles.decorator';
import { GlobalRolesGuard } from '../common/global-roles.guard';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import { CreateOrganizationDto, CreateStationDto, UpdateOrganizationDto, UpdateStationDto } from './organizations.dto';
import { OrganizationsService } from './organizations.service';

@Controller('organizations')
@UseGuards(JwtAuthGuard, GlobalRolesGuard)
@GlobalRoles('SUPER_ADMIN')
export class OrganizationsController {
  constructor(@Inject(OrganizationsService) private readonly organizations: OrganizationsService) {}

  @Get()
  list(@Query('includeDeleted') includeDeleted?: string) {
    return this.organizations.list(includeDeleted === 'true');
  }

  @Get('stations')
  listAllStations() {
    return this.organizations.listAllActiveStations();
  }

  @Get(':id/stations')
  @GlobalRoles()
  listOrgStations(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.organizations.listStations(id, user);
  }

  @Post(':id/stations')
  createStation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateStationDto, @CurrentUser() user: RequestUser) {
    return this.organizations.createStation(id, dto, user);
  }

  @Patch(':id/stations/:stationId')
  updateStation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stationId', ParseUUIDPipe) stationId: string,
    @Body() dto: UpdateStationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.organizations.updateStation(id, stationId, dto, user);
  }

  @Post()
  create(@Body() dto: CreateOrganizationDto, @CurrentUser() user: RequestUser) {
    return this.organizations.create(dto, user);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOrganizationDto, @CurrentUser() user: RequestUser) {
    return this.organizations.update(id, dto, user);
  }

  @Delete(':id')
  softDelete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.organizations.softDelete(id, user);
  }

  @Post(':id/restore')
  restore(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: RequestUser) {
    return this.organizations.restore(id, user);
  }
}
