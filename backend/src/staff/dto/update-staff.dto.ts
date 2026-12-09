import { StaffRole } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';

export class UpdateStaffDto {
  @IsOptional()
  @IsEnum(StaffRole)
  role?: StaffRole;

  // null means "unassign from any outlet"
  @IsOptional()
  @IsString()
  outletId?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
