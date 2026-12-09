import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { CustomerAuthGuard } from '../public/customer-auth.guard';
import { AssistService } from './assist.service';
import { CreateAssistDto } from './dto/create-assist.dto';

@Controller('guest/assist')
@UseGuards(CustomerAuthGuard)
export class GuestAssistController {
  constructor(private readonly assist: AssistService) {}

  @Post()
  create(@Req() req: { customer: { customerId: string } }, @Body() dto: CreateAssistDto) {
    return this.assist.createRequest(req.customer.customerId, dto);
  }

  @Get()
  mine(@Req() req: { customer: { customerId: string } }) {
    return this.assist.myRequests(req.customer.customerId);
  }
}
