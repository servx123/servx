import { IsOptional, IsString, Length, MinLength, ValidateIf } from 'class-validator';

// Lets a signed-in staff member change their display name and/or password.
export class UpdateAccountDto {
  @IsOptional()
  @IsString()
  @Length(2, 80)
  name?: string;

  // Required whenever a new password is sent.
  @ValidateIf((o) => o.newPassword !== undefined)
  @IsString()
  @MinLength(6)
  currentPassword?: string;

  @IsOptional()
  @IsString()
  @Length(8, 72)
  newPassword?: string;
}
