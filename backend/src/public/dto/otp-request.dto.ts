import { IsString, Length, Matches } from 'class-validator';

export class OtpRequestDto {
  @IsString()
  @Length(20, 200)
  token!: string;

  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Enter a valid mobile number' })
  mobile!: string;
}
