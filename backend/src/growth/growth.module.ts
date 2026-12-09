import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GrowthController } from './growth.controller';
import { GrowthService } from './growth.service';
import { GuestGrowthController } from './guest-growth.controller';

@Module({
  imports: [AuthModule],
  controllers: [GuestGrowthController, GrowthController],
  providers: [GrowthService],
})
export class GrowthModule {}
