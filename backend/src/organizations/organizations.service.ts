import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateBrandingDto } from './dto/update-branding.dto';

const ORG_SELECT = {
  id: true,
  name: true,
  slug: true,
  brandColor: true,
  logoUrl: true,
  welcomeMessage: true,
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

  updateBranding(orgId: string, dto: UpdateBrandingDto) {
    return this.prisma.organization.update({
      where: { id: orgId },
      data: dto,
      select: ORG_SELECT,
    });
  }
}
