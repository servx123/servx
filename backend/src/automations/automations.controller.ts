import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AutomationsService } from './automations.service';
import { UpdateRuleDto } from './dto/update-rule.dto';

type StaffRequest = { user: { orgId: string } };

@Controller('automations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'MANAGER')
export class AutomationsController {
  constructor(private readonly automations: AutomationsService) {}

  @Get()
  list(@Req() req: StaffRequest) {
    return this.automations.list(req.user);
  }

  @Patch(':id')
  update(@Req() req: StaffRequest, @Param('id') id: string, @Body() dto: UpdateRuleDto) {
    return this.automations.update(req.user, id, dto);
  }

  @Post('win-back/run')
  runWinBack(@Req() req: StaffRequest) {
    return this.automations.runWinBack(req.user);
  }

  @Get('messages')
  messages(@Req() req: StaffRequest) {
    return this.automations.messages(req.user);
  }
}
