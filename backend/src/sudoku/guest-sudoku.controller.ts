import { Body, Controller, Get, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { CustomerAuthGuard } from '../public/customer-auth.guard';
import { CreateSudokuDto, SetCellDto } from './dto/sudoku.dto';
import { SudokuService } from './sudoku.service';

type GuestRequest = { customer: { customerId: string } };

@Controller('guest/sudoku')
@UseGuards(CustomerAuthGuard)
export class GuestSudokuController {
  constructor(private readonly sudoku: SudokuService) {}

  // Sends the JSON value null when there is no puzzle. A plain return would send an empty body.
  @Get('current')
  async current(@Req() req: GuestRequest, @Res() res: Response) {
    res.json(await this.sudoku.current(req.customer.customerId));
  }

  @Post()
  create(@Req() req: GuestRequest, @Body() dto: CreateSudokuDto) {
    return this.sudoku.create(req.customer.customerId, dto.difficulty);
  }

  @Post(':id/cell')
  setCell(@Req() req: GuestRequest, @Param('id') id: string, @Body() dto: SetCellDto) {
    return this.sudoku.setCell(req.customer.customerId, id, dto.cell, dto.value);
  }
}
