import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { StaffService } from './staff.service';

type AuthedRequest = { user: { sub: string; orgId: string; role: string } };

// Staff management is limited to owners and managers, enforced by the server.
@Controller('staff')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'MANAGER')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get('code')
  code(@Req() req: AuthedRequest) {
    return this.staff.code(req.user.orgId);
  }

  @Get()
  list(@Req() req: AuthedRequest) {
    return this.staff.list(req.user.orgId);
  }

  @Post()
  create(@Req() req: AuthedRequest, @Body() dto: CreateStaffDto) {
    return this.staff.create(req.user, dto);
  }

  @Patch(':id')
  update(@Req() req: AuthedRequest, @Param('id') id: string, @Body() dto: UpdateStaffDto) {
    return this.staff.update(req.user, id, dto);
  }
}
