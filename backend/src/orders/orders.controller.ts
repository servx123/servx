import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { StaffOrderDto } from './dto/staff-order.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { OrdersService } from './orders.service';
import type { BillingSettingsInput } from './orders.service';

type StaffRequest = { user: { sub: string; orgId: string; outletId?: string | null } };

@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly realtime: RealtimeGateway,
  ) {}

  // Any signed-in staff can see open orders for their outlet.
  @Get()
  list(@Req() req: StaffRequest, @Query('outletId') outletId?: string) {
    return this.orders.staffOrders(req.user, outletId);
  }

  // Tables with a guest seated, for the order screen.
  @Get('tables')
  @Roles('OWNER', 'MANAGER', 'WAITER')
  seated(@Req() req: StaffRequest) {
    return this.orders.staffTables(req.user);
  }

  // A waiter places the order for the guest at the table.
  @Post()
  @Roles('OWNER', 'MANAGER', 'WAITER')
  async place(@Req() req: StaffRequest, @Body() dto: StaffOrderDto) {
    const result = await this.orders.placeStaffOrder(req.user, req.user.sub, dto);
    this.realtime.notify(req.user.orgId);
    return result;
  }

  @Get('history')
  @Roles('OWNER', 'MANAGER', 'WAITER')
  history(
    @Req() req: StaffRequest,
    @Query('tableId') tableId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.orders.staffHistory(req.user, { tableId, from, to });
  }

  @Get('history/export')
  @Roles('OWNER', 'MANAGER', 'WAITER')
  async exportHistory(
    @Req() req: StaffRequest,
    @Res() res: Response,
    @Query('tableId') tableId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const csv = await this.orders.staffHistoryCsv(req.user, { tableId, from, to });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="order-history.csv"');
    res.send(csv);
  }

  @Patch(':id/status')
  @Roles('OWNER', 'MANAGER', 'WAITER', 'KITCHEN')
  async setStatus(@Req() req: StaffRequest, @Param('id') id: string, @Body() dto: UpdateStatusDto) {
    const result = await this.orders.setStatus(req.user, id, dto.status);
    this.realtime.notify(req.user.orgId);
    return result;
  }

  // Tables with a guest still seated, and their food total so far. An estimate only.
  @Get('bills')
  @Roles('OWNER', 'MANAGER', 'WAITER')
  bills(@Req() req: StaffRequest, @Query('outletId') outletId?: string) {
    return this.orders.openBills(req.user, outletId);
  }

  // The waiter marks the bill settled after the guest has paid at the counter (outside the app).
  // The payment method is optional and only recorded for reference. 'paid' is kept as an alias.
  @Post(['bills/:sessionId/settle', 'bills/:sessionId/paid'])
  @Roles('OWNER', 'MANAGER', 'WAITER')
  async billSettled(
    @Req() req: StaffRequest,
    @Param('sessionId') sessionId: string,
    @Body() body: { method?: string | null },
  ) {
    const result = await this.orders.markBillPaid(req.user, req.user.sub, sessionId, body?.method ?? null);
    this.realtime.notify(req.user.orgId);
    return result;
  }

  // Owner or manager reads the billing setup for an outlet.
  @Get('billing-settings')
  @Roles('OWNER', 'MANAGER')
  billingSettings(@Req() req: StaffRequest, @Query('outletId') outletId: string) {
    return this.orders.getBillingSettings(req.user, outletId);
  }

  // Owner or manager saves the billing setup for an outlet.
  @Patch('billing-settings')
  @Roles('OWNER', 'MANAGER')
  saveBillingSettings(@Req() req: StaffRequest, @Body() body: BillingSettingsInput) {
    return this.orders.saveBillingSettings(req.user, body);
  }

  // Who did what, newest first.
  @Get('audit')
  @Roles('OWNER', 'MANAGER')
  audit(@Req() req: StaffRequest, @Query('limit') limit?: string) {
    return this.orders.auditLog(req.user, Number(limit) || 100);
  }
}
