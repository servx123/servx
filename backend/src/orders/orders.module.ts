import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AutomationsModule } from '../automations/automations.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { GuestOrdersController } from './guest-orders.controller';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [AuthModule, LoyaltyModule, AutomationsModule],
  controllers: [GuestOrdersController, OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
