import { IsString, Length } from 'class-validator';

export class CreateTableDto {
  @IsString()
  @Length(1, 40)
  name!: string;

  @IsString()
  outletId!: string;
}
