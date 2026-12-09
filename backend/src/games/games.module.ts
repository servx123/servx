import { Module } from '@nestjs/common';
import { GuestGamesController } from './guest-games.controller';
import { GamesService } from './games.service';

@Module({
  controllers: [GuestGamesController],
  providers: [GamesService],
})
export class GamesModule {}
