import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { CustomerAuthGuard } from '../public/customer-auth.guard';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AssistService } from './assist.service';
import { CreateAssistDto } from './dto/create-assist.dto';

@Controller('guest/assist')
@UseGuards(CustomerAuthGuard)
export class GuestAssistController {
  constructor(
    private readonly assist: AssistService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Post()
  async create(@Req() req: { customer: { customerId: string } }, @Body() dto: CreateAssistDto) {
    const request = await this.assist.createRequest(req.customer.customerId, dto);
    // The saved request carries its restaurant, so only that restaurant's screens are told.
    this.realtime.notify(request.organizationId);
    return request;
  }

  @Get()
  mine(@Req() req: { customer: { customerId: string } }) {
    return this.assist.myRequests(req.customer.customerId);
  }
}
