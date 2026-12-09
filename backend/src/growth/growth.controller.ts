import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { GoogleReviewSettingsDto } from './dto/growth.dto';
import { GrowthService } from './growth.service';

type StaffRequest = { user: { orgId: string } };

@Controller('feedback')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'MANAGER')
export class GrowthController {
  constructor(private readonly growth: GrowthService) {}

  @Get()
  list(@Req() req: StaffRequest) {
    return this.growth.staffFeedback(req.user);
  }

  @Patch('settings')
  settings(@Req() req: StaffRequest, @Body() dto: GoogleReviewSettingsDto) {
    return this.growth.setGoogleReviewUrl(req.user, dto.googleReviewUrl ?? null);
  }
}
