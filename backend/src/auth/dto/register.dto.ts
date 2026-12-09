import { IsEmail, IsString, Length, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  @Length(2, 80)
  restaurantName!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsEmail()
  @MaxLength(120)
  email!: string;

  // bcrypt only uses the first 72 bytes, so longer passwords are refused.
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}
