import { IsBoolean, IsEmail, IsOptional, IsString, Length, Matches } from 'class-validator';

export class OtpVerifyDto {
  @IsString()
  @Length(20, 200)
  token!: string;

  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Enter a valid mobile number' })
  mobile!: string;

  @Matches(/^[0-9]{6}$/, { message: 'The code is 6 digits' })
  code!: string;

  // Required only for first-time guests.
  @IsOptional()
  @IsString()
  @Length(2, 80)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsBoolean()
  marketingConsent?: boolean;
}
