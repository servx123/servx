import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { UpdateItemDto } from './dto/update-item.dto';

const CATEGORY_SELECT = { id: true, name: true, isActive: true } as const;
const ITEM_SELECT = {
  id: true,
  name: true,
  description: true,
  pricePaise: true,
  isVeg: true,
  isAvailable: true,
} as const;

// Rupees to paise, rounded to avoid floating-point errors (249.5 -> 24950).
function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

@Injectable()
export class MenuService {
  constructor(private readonly prisma: PrismaService) {}

  list(orgId: string) {
    return this.prisma.menuCategory.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'asc' },
      select: {
        ...CATEGORY_SELECT,
        items: { orderBy: { createdAt: 'asc' }, select: ITEM_SELECT },
      },
    });
  }

  createCategory(orgId: string, dto: CreateCategoryDto) {
    return this.prisma.menuCategory.create({
      data: { organizationId: orgId, name: dto.name },
      select: CATEGORY_SELECT,
    });
  }

  async updateCategory(orgId: string, id: string, dto: UpdateCategoryDto) {
    await this.findCategory(orgId, id);
    return this.prisma.menuCategory.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      select: CATEGORY_SELECT,
    });
  }

  async removeCategory(orgId: string, id: string) {
    await this.findCategory(orgId, id);
    const itemCount = await this.prisma.menuItem.count({ where: { categoryId: id } });
    if (itemCount > 0) {
      throw new ConflictException('This category still has items. Delete them first.');
    }
    await this.prisma.menuCategory.delete({ where: { id } });
    return { deleted: true };
  }

  async createItem(orgId: string, dto: CreateItemDto) {
    await this.findCategory(orgId, dto.categoryId);
    return this.prisma.menuItem.create({
      data: {
        organizationId: orgId,
        categoryId: dto.categoryId,
        name: dto.name,
        description: dto.description ?? null,
        pricePaise: toPaise(dto.price),
        isVeg: dto.isVeg ?? true,
      },
      select: ITEM_SELECT,
    });
  }

  async updateItem(orgId: string, id: string, dto: UpdateItemDto) {
    await this.findItem(orgId, id);
    return this.prisma.menuItem.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.price !== undefined ? { pricePaise: toPaise(dto.price) } : {}),
        ...(dto.isVeg !== undefined ? { isVeg: dto.isVeg } : {}),
        ...(dto.isAvailable !== undefined ? { isAvailable: dto.isAvailable } : {}),
      },
      select: ITEM_SELECT,
    });
  }

  async removeItem(orgId: string, id: string) {
    await this.findItem(orgId, id);
    await this.prisma.menuItem.delete({ where: { id } });
    return { deleted: true };
  }

  private async findCategory(orgId: string, id: string) {
    const category = await this.prisma.menuCategory.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  private async findItem(orgId: string, id: string) {
    const item = await this.prisma.menuItem.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }
    return item;
  }
}
