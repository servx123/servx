import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { OutletNameDto } from './dto/outlet-name.dto';
import { OutletsService } from './outlets.service';

type AuthedRequest = {
  user: { orgId: string; role: string; outletId?: string | null };
};

@Controller('outlets')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OutletsController {
  constructor(private readonly outlets: OutletsService) {}

  // Every logged-in staff member can view outlets (limited to their own if assigned).
  @Get()
  list(@Req() req: AuthedRequest) {
    return this.outlets.list(req.user.orgId, req.user.outletId);
  }

  @Post()
  @Roles('OWNER', 'MANAGER')
  create(@Req() req: AuthedRequest, @Body() dto: OutletNameDto) {
    return this.outlets.create(req.user.orgId, dto.name);
  }

  @Patch(':id')
  @Roles('OWNER', 'MANAGER')
  rename(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() dto: OutletNameDto,
  ) {
    return this.outlets.rename(req.user.orgId, id, dto.name);
  }

  @Delete(':id')
  @Roles('OWNER')
  remove(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.outlets.remove(req.user.orgId, id);
  }
}
