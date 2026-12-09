import { IsBoolean, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateItemDto {
  @IsString()
  categoryId!: string;

  @IsString()
  @Length(2, 80)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  description?: string;

  // Price in rupees, for example 199 or 249.50
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(100000)
  price!: number;

  @IsOptional()
  @IsBoolean()
  isVeg?: boolean;
}
