import { IsIn, IsInt, Max, Min } from 'class-validator';

export class CreateSudokuDto {
  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty!: 'EASY' | 'MEDIUM' | 'HARD';
}

export class SetCellDto {
  @IsInt()
  @Min(0)
  @Max(80)
  cell!: number;

  // 1 to 9 places a number. 0 clears a square the guest filled in.
  @IsInt()
  @Min(0)
  @Max(9)
  value!: number;
}
