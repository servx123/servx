import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CustomersController } from './customers.controller';
import { GuestLoyaltyController } from './guest-loyalty.controller';
import { LoyaltyService } from './loyalty.service';

@Module({
  imports: [AuthModule],
  controllers: [GuestLoyaltyController, CustomersController],
  providers: [LoyaltyService],
  exports: [LoyaltyService],
})
export class LoyaltyModule {}
