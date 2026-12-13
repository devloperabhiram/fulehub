import { Body, Controller, Get, Inject, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/current-user.decorator';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { RequestUser } from '../common/types';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  CompletePasswordSetupDto,
  FirebaseLoginDto,
  LoginDto,
  PrepareFirebaseResetDto,
  RequestEmailChangeDto,
  SyncFirebaseProfileDto,
  UpdateMyProfileDto,
} from './auth.dto';

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.password);
  }

  @Post('firebase-login')
  firebaseLogin(@Body() dto: FirebaseLoginDto) {
    return this.auth.loginWithFirebase(dto.idToken);
  }

  @Post('prepare-firebase-reset')
  prepareFirebaseReset(@Body() dto: PrepareFirebaseResetDto) {
    return this.auth.prepareFirebaseReset(dto.email);
  }

  @Post('complete-password-setup')
  completePasswordSetup(@Body() dto: CompletePasswordSetupDto) {
    return this.auth.completePasswordSetup(dto.idToken, dto.newPassword);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: RequestUser) {
    return this.auth.identity(user.id);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  updateProfile(@CurrentUser() user: RequestUser, @Body() dto: UpdateMyProfileDto) {
    return this.auth.updateProfile(user, dto);
  }

  @Get('firebase-token')
  @UseGuards(JwtAuthGuard)
  firebaseToken(@CurrentUser() user: RequestUser) {
    return this.auth.firebaseSessionToken(user);
  }

  @Post('prepare-firebase-account')
  @UseGuards(JwtAuthGuard)
  prepareFirebaseAccount(@CurrentUser() user: RequestUser) {
    return this.auth.prepareFirebaseAccount(user);
  }

  @Post('request-email-change')
  @UseGuards(JwtAuthGuard)
  requestEmailChange(@CurrentUser() user: RequestUser, @Body() dto: RequestEmailChangeDto) {
    return this.auth.requestEmailChange(user, dto.newEmail);
  }

  @Post('sync-firebase-profile')
  @UseGuards(JwtAuthGuard)
  syncFirebaseProfile(@CurrentUser() user: RequestUser, @Body() dto: SyncFirebaseProfileDto) {
    return this.auth.syncFirebaseProfile(user, dto.idToken);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(@CurrentUser() user: RequestUser, @Body() dto: ChangePasswordDto) {
    await this.auth.changePassword(user.id, dto.currentPassword, dto.newPassword);
    return { success: true, message: 'Password changed. Please sign in again.' };
  }
}
