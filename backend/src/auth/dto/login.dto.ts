import { IsOptional, IsString, Length, MinLength } from 'class-validator';

export class LoginDto {
  // A staff username, or the email an owner signed up with.
  @IsString()
  @Length(3, 120)
  login!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  // The 5-character business code. Staff need it to sign in; owners leave it out.
  @IsOptional()
  @IsString()
  @Length(5, 5)
  businessCode?: string;
}
