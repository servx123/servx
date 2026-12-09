import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateTableDto } from './dto/create-table.dto';
import { TablesService } from './tables.service';

type AuthedRequest = {
  user: { orgId: string; role: string; outletId?: string | null };
};

@Controller('tables')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TablesController {
  constructor(private readonly tables: TablesService) {}

  @Get()
  list(@Req() req: AuthedRequest, @Query('outletId') outletId?: string) {
    return this.tables.list(req.user, outletId);
  }

  @Post()
  @Roles('OWNER', 'MANAGER')
  create(@Req() req: AuthedRequest, @Body() dto: CreateTableDto) {
    return this.tables.create(req.user, dto);
  }

  // Shows the table's current QR again, without changing it.
  @Get(':id/qr')
  @Roles('OWNER', 'MANAGER')
  showQr(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.tables.getQr(req.user, id);
  }

  @Post(':id/qr')
  @Roles('OWNER', 'MANAGER')
  rotateQr(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.tables.rotateQr(req.user, id);
  }

  @Delete(':id')
  @Roles('OWNER', 'MANAGER')
  remove(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.tables.remove(req.user, id);
  }
}
