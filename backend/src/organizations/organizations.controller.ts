import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SetPausedDto } from './dto/set-paused.dto';
import { UpdateBrandingDto } from './dto/update-branding.dto';
import { OrganizationsService } from './organizations.service';

type AuthedRequest = { user: { orgId: string; role: string } };

@Controller('organizations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get('me')
  getMine(@Req() req: AuthedRequest) {
    return this.organizations.getMine(req.user.orgId);
  }

  // Only the owner can pause or resume the restaurant.
  @Patch('me/pause')
  @Roles('OWNER')
  setPaused(@Req() req: AuthedRequest, @Body() dto: SetPausedDto) {
    return this.organizations.setPaused(req.user.orgId, dto.paused);
  }

  @Patch('me')
  @Roles('OWNER', 'MANAGER')
  updateBranding(@Req() req: AuthedRequest, @Body() dto: UpdateBrandingDto) {
    return this.organizations.updateBranding(req.user.orgId, dto);
  }
}
