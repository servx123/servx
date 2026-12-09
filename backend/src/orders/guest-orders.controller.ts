import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { CustomerAuthGuard } from '../public/customer-auth.guard';
import { OrdersService } from './orders.service';

type GuestRequest = { customer: { customerId: string } };

// Guests cannot place orders. A waiter places them after the guest sends a cart or asks by voice.
@Controller('guest')
@UseGuards(CustomerAuthGuard)
export class GuestOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('menu')
  menu(@Req() req: GuestRequest) {
    return this.orders.guestMenu(req.customer.customerId);
  }

  @Get('orders')
  mine(@Req() req: GuestRequest) {
    return this.orders.myOrders(req.customer.customerId);
  }

  @Get('orders/history')
  history(@Req() req: GuestRequest) {
    return this.orders.guestHistory(req.customer.customerId);
  }

  @Get('bill')
  bill(@Req() req: GuestRequest) {
    return this.orders.guestBill(req.customer.customerId);
  }

  @Get('orders/history/export')
  async exportHistory(@Req() req: GuestRequest, @Res() res: Response) {
    const csv = await this.orders.guestHistoryCsv(req.customer.customerId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="my-orders.csv"');
    res.send(csv);
  }
}
