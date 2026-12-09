import { IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class UpdateRuleDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  @Length(10, 280)
  body?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  cooldownDays?: number;
}
