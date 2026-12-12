import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateBrandingDto } from './dto/update-branding.dto';

const ORG_SELECT = {
  id: true,
  name: true,
  slug: true,
  brandColor: true,
  logoUrl: true,
  welcomeMessage: true,
  phone: true,
  addressLine: true,
  gstNumber: true,
  defaultStaffRole: true,
  defaultOutletId: true,
  isPaused: true,
} as const;

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  getMine(orgId: string) {
    return this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: ORG_SELECT,
    });
  }

  setPaused(orgId: string, paused: boolean) {
    return this.prisma.organization.update({
      where: { id: orgId },
      data: { isPaused: paused },
      select: ORG_SELECT,
    });
  }

  async updateBranding(orgId: string, dto: UpdateBrandingDto) {
    const data: Record<string, unknown> = { ...dto };
    // An empty business field means "clear it".
    for (const key of ['phone', 'addressLine', 'gstNumber', 'defaultStaffRole', 'defaultOutletId'] as const) {
      if (typeof data[key] === 'string') {
        const trimmed = (data[key] as string).trim();
        data[key] = trimmed === '' ? null : trimmed;
      }
    }
    if (typeof data.defaultOutletId === 'string') {
      const outlet = await this.prisma.outlet.findFirst({
        where: { id: data.defaultOutletId, organizationId: orgId },
        select: { id: true },
      });
      if (!outlet) {
        throw new BadRequestException('That outlet is not part of this restaurant');
      }
    }
    return this.prisma.organization.update({
      where: { id: orgId },
      data,
      select: ORG_SELECT,
    });
  }
}
