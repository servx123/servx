import { StaffRole } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, Length, Matches } from 'class-validator';

export class CreateStaffDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  // The login name, for example "ravi" or "kitchen1". Email is not needed.
  @IsString()
  @Length(3, 30)
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'Username can use letters, numbers, dots, underscores and dashes only',
  })
  username!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsEnum(StaffRole)
  role!: StaffRole;

  @IsOptional()
  @IsString()
  outletId?: string;
}
