import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

class StaffOrderLineDto {
  @IsString()
  menuItemId!: string;

  @IsInt()
  @Min(1)
  @Max(20)
  quantity!: number;
}

// Placed by a waiter for the guest seated at a table.
export class StaffOrderDto {
  @IsString()
  tableId!: string;

  @IsString()
  @Length(8, 100)
  idempotencyKey!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => StaffOrderLineDto)
  items!: StaffOrderLineDto[];

  @IsOptional()
  @IsString()
  @Length(0, 200)
  note?: string;
}
