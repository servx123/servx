import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { CustomerAuthGuard } from '../public/customer-auth.guard';
import { ClaimReferralDto, FeedbackDto } from './dto/growth.dto';
import { GrowthService } from './growth.service';

type GuestRequest = { customer: { customerId: string } };

@Controller('guest')
@UseGuards(CustomerAuthGuard)
export class GuestGrowthController {
  constructor(private readonly growth: GrowthService) {}

  @Get('referral')
  referral(@Req() req: GuestRequest) {
    return this.growth.myReferral(req.customer.customerId);
  }

  @Post('referral/claim')
  claim(@Req() req: GuestRequest, @Body() dto: ClaimReferralDto) {
    return this.growth.claimReferral(req.customer.customerId, dto.code);
  }

  @Get('feedback/config')
  config(@Req() req: GuestRequest) {
    return this.growth.guestFeedbackConfig(req.customer.customerId);
  }

  @Post('feedback')
  feedback(@Req() req: GuestRequest, @Body() dto: FeedbackDto) {
    return this.growth.submitFeedback(req.customer.customerId, dto.rating, dto.comment);
  }
}
