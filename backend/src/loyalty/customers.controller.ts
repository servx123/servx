import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdjustPointsDto } from './dto/adjust-points.dto';
import { LoyaltyService } from './loyalty.service';

type StaffRequest = { user: { orgId: string } };

@Controller('customers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'MANAGER')
export class CustomersController {
  constructor(private readonly loyalty: LoyaltyService) {}

  @Get()
  list(@Req() req: StaffRequest, @Query('segment') segment?: string) {
    return this.loyalty.customers(req.user, segment);
  }

  @Post(':id/adjust')
  adjust(@Req() req: StaffRequest, @Param('id') id: string, @Body() dto: AdjustPointsDto) {
    return this.loyalty.adjust(req.user, id, dto.points, dto.note);
  }
}
