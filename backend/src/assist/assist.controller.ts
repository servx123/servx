import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AssistService } from './assist.service';
import { UpdateAssistDto } from './dto/update-assist.dto';

type StaffRequest = { user: { orgId: string; outletId?: string | null } };

@Controller('assist')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AssistController {
  constructor(private readonly assist: AssistService) {}

  @Get()
  list(@Req() req: StaffRequest, @Query('outletId') outletId?: string) {
    return this.assist.staffRequests(req.user, outletId);
  }

  @Patch(':id')
  @Roles('OWNER', 'MANAGER', 'WAITER')
  update(@Req() req: StaffRequest, @Param('id') id: string, @Body() dto: UpdateAssistDto) {
    return this.assist.setStatus(req.user, id, dto.status);
  }
}
