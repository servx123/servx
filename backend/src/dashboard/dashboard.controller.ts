import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { DashboardService, parseDashboardRange } from './dashboard.service';

type StaffRequest = { user: { orgId: string; outletId?: string | null } };

@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'MANAGER')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  // Optional ?from=<ISO>&to=<ISO> select the period. Without them the last 14 days are used.
  @Get('summary')
  summary(@Req() req: StaffRequest, @Query('from') from?: string, @Query('to') to?: string) {
    return this.dashboard.summary(req.user, parseDashboardRange(from, to));
  }
}
