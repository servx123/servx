import { Module } from '@nestjs/common';
import { GuestSudokuController } from './guest-sudoku.controller';
import { SudokuService } from './sudoku.service';

@Module({
  controllers: [GuestSudokuController],
  providers: [SudokuService],
})
export class SudokuModule {}
