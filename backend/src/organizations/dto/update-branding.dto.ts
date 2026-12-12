import { IsIn, IsOptional, IsString, IsUrl, Length, Matches, ValidateIf } from 'class-validator';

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

  // Business details. Empty values clear the field.
  @ValidateIf((o: UpdateBrandingDto) => !!o.phone)
  @Matches(/^\+?[0-9\s()-]{8,20}$/, { message: 'Enter a valid phone number' })
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  addressLine?: string;

  @ValidateIf((o: UpdateBrandingDto) => !!o.gstNumber)
  @Matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, { message: 'GST number must be 15 characters in the standard format' })
  gstNumber?: string;

  // Team defaults: pre-filled when adding staff. Empty clears them.
  @ValidateIf((o: UpdateBrandingDto) => !!o.defaultStaffRole)
  @IsIn(['MANAGER', 'WAITER', 'KITCHEN', 'SUPPORT'], { message: 'Choose a valid default role' })
  defaultStaffRole?: string;

  @ValidateIf((o: UpdateBrandingDto) => !!o.defaultOutletId)
  @IsString()
  defaultOutletId?: string;
}
