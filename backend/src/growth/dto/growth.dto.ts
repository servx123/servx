import {
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Max,
  Min,
} from 'class-validator';

export class ClaimReferralDto {
  @IsString()
  @Length(4, 12)
  code!: string;
}

export class FeedbackDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  comment?: string;
}

export class GoogleReviewSettingsDto {
  // Send null to remove the link.
  @IsOptional()
  @IsUrl({ require_protocol: true })
  googleReviewUrl?: string | null;
}
