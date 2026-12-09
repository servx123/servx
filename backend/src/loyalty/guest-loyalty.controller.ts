import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { CustomerAuthGuard } from '../public/customer-auth.guard';
import { LoyaltyService } from './loyalty.service';

@Controller('guest/loyalty')
@UseGuards(CustomerAuthGuard)
export class GuestLoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get()
  summary(@Req() req: { customer: { customerId: string } }) {
    return this.loyalty.guestSummary(req.customer.customerId);
  }
}
