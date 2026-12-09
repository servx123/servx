import { IsString, Length } from 'class-validator';

export class TableSessionDto {
  @IsString()
  @Length(8, 200)
  token!: string;
}
