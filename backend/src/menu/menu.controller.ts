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
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { MenuService } from './menu.service';

type AuthedRequest = { user: { orgId: string; role: string } };

@Controller('menu')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  // Every logged-in staff member can read the menu.
  @Get()
  list(@Req() req: AuthedRequest) {
    return this.menu.list(req.user.orgId);
  }

  @Post('categories')
  @Roles('OWNER', 'MANAGER')
  createCategory(@Req() req: AuthedRequest, @Body() dto: CreateCategoryDto) {
    return this.menu.createCategory(req.user.orgId, dto);
  }

  @Patch('categories/:id')
  @Roles('OWNER', 'MANAGER')
  updateCategory(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.menu.updateCategory(req.user.orgId, id, dto);
  }

  @Delete('categories/:id')
  @Roles('OWNER', 'MANAGER')
  removeCategory(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.menu.removeCategory(req.user.orgId, id);
  }

  @Post('items')
  @Roles('OWNER', 'MANAGER')
  createItem(@Req() req: AuthedRequest, @Body() dto: CreateItemDto) {
    return this.menu.createItem(req.user.orgId, dto);
  }

  @Patch('items/:id')
  @Roles('OWNER', 'MANAGER')
  updateItem(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateItemDto,
  ) {
    return this.menu.updateItem(req.user.orgId, id, dto);
  }

  @Delete('items/:id')
  @Roles('OWNER', 'MANAGER')
  removeItem(@Req() req: AuthedRequest, @Param('id') id: string) {
    return this.menu.removeItem(req.user.orgId, id);
  }
}
