import { IsString, Length } from 'class-validator';

export class OutletNameDto {
  @IsString()
  @Length(2, 80)
  name!: string;
}
