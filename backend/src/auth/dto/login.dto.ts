import { IsString, Length, MinLength } from 'class-validator';

export class LoginDto {
  // A staff username, or the email an owner signed up with.
  @IsString()
  @Length(3, 120)
  login!: string;

  @IsString()
  @MinLength(6)
  password!: string;
}
