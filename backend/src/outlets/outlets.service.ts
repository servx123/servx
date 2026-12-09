import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const OUTLET_SELECT = { id: true, name: true, createdAt: true } as const;

@Injectable()
export class OutletsService {
  constructor(private readonly prisma: PrismaService) {}

  // If the staff member is tied to one outlet, they only see that outlet.
  list(orgId: string, staffOutletId?: string | null) {
    return this.prisma.outlet.findMany({
      where: {
        organizationId: orgId,
        ...(staffOutletId ? { id: staffOutletId } : {}),
      },
      orderBy: { createdAt: 'asc' },
      select: OUTLET_SELECT,
    });
  }

  create(orgId: string, name: string) {
    return this.prisma.outlet.create({
      data: { organizationId: orgId, name },
      select: OUTLET_SELECT,
    });
  }

  async rename(orgId: string, id: string, name: string) {
    await this.findOwned(orgId, id);
    return this.prisma.outlet.update({
      where: { id },
      data: { name },
      select: OUTLET_SELECT,
    });
  }

  async remove(orgId: string, id: string) {
    await this.findOwned(orgId, id);
    await this.prisma.outlet.delete({ where: { id } });
    return { deleted: true };
  }

  // Looks up the outlet only inside the caller's organization.
  // Another restaurant's outlet id returns "not found", not "forbidden".
  private async findOwned(orgId: string, id: string) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { id, organizationId: orgId },
    });
    if (!outlet) {
      throw new NotFoundException('Outlet not found');
    }
    return outlet;
  }
}
