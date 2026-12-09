import { AssistType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

class CartLineDto {
  @IsString()
  menuItemId!: string;

  @IsInt()
  @Min(1)
  @Max(20)
  quantity!: number;
}

export class CreateAssistDto {
  @IsEnum(AssistType)
  type!: AssistType;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  note?: string;

  // Only for ORDER_REQUEST: the cart the guest wants the waiter to take.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  items?: CartLineDto[];
}
