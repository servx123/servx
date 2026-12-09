import { IsOptional, IsString, IsUrl, Length, Matches } from 'class-validator';

export class UpdateBrandingDto {
  @IsOptional()
  @IsString()
  @Length(2, 80)
  name?: string;

  @IsOptional()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'brandColor must be a hex colour such as #B23C59',
  })
  brandColor?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  logoUrl?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  welcomeMessage?: string;
}
