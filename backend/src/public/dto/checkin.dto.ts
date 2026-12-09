import { IsString, Length, Matches } from 'class-validator';

export class CheckinDto {
  @IsString()
  @Length(20, 200)
  token!: string;

  @IsString()
  @Length(2, 40)
  firstName!: string;

  // Digits, optionally starting with + and a country code. Spaces and dashes are allowed.
  @IsString()
  @Matches(/^\+?[0-9\s()-]{8,20}$/, { message: 'Enter a valid phone number with country code' })
  phone!: string;
}
