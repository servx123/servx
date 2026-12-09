import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { CustomerAuthGuard } from './customer-auth.guard';
import { OtpRequestDto } from './dto/otp-request.dto';
import { OtpVerifyDto } from './dto/otp-verify.dto';
import { TableSessionDto } from './dto/table-session.dto';
import { PublicService } from './public.service';

// Guest-facing routes. No staff login is needed, but every call checks the QR token.
@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Get('qr/:token')
  scan(@Param('token') token: string) {
    return this.publicService.getScanInfo(token);
  }

  @Post('otp/request')
  requestOtp(@Body() dto: OtpRequestDto) {
    return this.publicService.requestOtp(dto);
  }

  @Post('otp/verify')
  verifyOtp(@Body() dto: OtpVerifyDto) {
    return this.publicService.verifyOtp(dto);
  }

  // Returning guests: scanning a table QR starts a fresh table session without a new OTP.
  @Post('table-session')
  @UseGuards(CustomerAuthGuard)
  startTableSession(@Req() req: { customer: { customerId: string } }, @Body() dto: TableSessionDto) {
    return this.publicService.startTableSession(req.customer.customerId, dto.token);
  }

  @Get('me')
  @UseGuards(CustomerAuthGuard)
  me(@Req() req: { customer: { customerId: string } }) {
    return this.publicService.me(req.customer.customerId);
  }
}
