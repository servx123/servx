import { Body, Controller, Get, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { CustomerAuthGuard } from '../public/customer-auth.guard';
import { CreateGameDto, JoinGameDto, MoveDto } from './dto/game.dto';
import { GamesService } from './games.service';

type GuestRequest = { customer: { customerId: string } };

// Static routes (current, join) are declared before ':id' so they are not read as ids.
@Controller('guest/games')
@UseGuards(CustomerAuthGuard)
export class GuestGamesController {
  constructor(private readonly games: GamesService) {}

  // Sends the JSON value null when there is no game. A plain return would send an empty body.
  @Get('current')
  async current(@Req() req: GuestRequest, @Res() res: Response) {
    res.json(await this.games.current(req.customer.customerId));
  }

  @Post()
  create(@Req() req: GuestRequest, @Body() dto: CreateGameDto) {
    return this.games.create(req.customer.customerId, dto.mode, dto.difficulty);
  }

  @Post('join')
  join(@Req() req: GuestRequest, @Body() dto: JoinGameDto) {
    return this.games.join(req.customer.customerId, dto.code);
  }

  @Get(':id')
  get(@Req() req: GuestRequest, @Param('id') id: string) {
    return this.games.get(req.customer.customerId, id);
  }

  @Post(':id/move')
  move(@Req() req: GuestRequest, @Param('id') id: string, @Body() dto: MoveDto) {
    return this.games.move(req.customer.customerId, id, dto.cell);
  }
}
