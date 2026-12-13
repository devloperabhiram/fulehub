import { IsEmail, IsOptional, IsString, Length, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  password!: string;
}

export class FirebaseLoginDto {
  @IsString()
  @MinLength(20)
  idToken!: string;
}

export class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @Length(12, 128)
  newPassword!: string;
}

export class PrepareFirebaseResetDto {
  @IsEmail()
  email!: string;
}

export class RequestEmailChangeDto {
  @IsEmail()
  newEmail!: string;
}

export class SyncFirebaseProfileDto {
  @IsString()
  @MinLength(20)
  idToken!: string;
}

export class CompletePasswordSetupDto {
  @IsString()
  @MinLength(20)
  idToken!: string;

  @IsString()
  @Length(12, 128)
  newPassword!: string;
}

export class UpdateMyProfileDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @Length(4, 30)
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(2, 100)
  designation?: string;

  @IsOptional()
  @IsString()
  @Length(2, 100)
  department?: string;
}
