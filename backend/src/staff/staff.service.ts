import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { ensureStaffCode } from '../common/staff-code.util';

type Actor = { sub: string; orgId: string; role: string };

const STAFF_SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  outlet: { select: { id: true, name: true } },
} as const;

@Injectable()
export class StaffService {
  constructor(private readonly prisma: PrismaService) {}

  code(orgId: string) {
    return ensureStaffCode(this.prisma, orgId).then((code) => ({ code }));
  }

  list(orgId: string) {
    return this.prisma.staffUser.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'asc' },
      select: STAFF_SELECT,
    });
  }

  async create(actor: Actor, dto: CreateStaffDto) {
    this.assertCanAssignRole(actor, dto.role);
    await this.assertOutletBelongs(actor.orgId, dto.outletId);

    const username = dto.username.trim().toLowerCase();

    // Usernames only need to be unique within this business, since sign-in uses the business code.
    const existing = await this.prisma.staffUser.findFirst({
      where: { organizationId: actor.orgId, OR: [{ username }, { email: username }] },
    });
    if (existing) {
      throw new ConflictException('That username is already taken');
    }

    // Temporary password, shown once. Email invites come in a later phase.
    const temporaryPassword = randomBytes(9).toString('base64url');

    const staff = await this.prisma.staffUser.create({
      data: {
        organizationId: actor.orgId,
        name: dto.name.trim(),
        username,
        email: dto.email?.trim().toLowerCase() || null,
        role: dto.role,
        outletId: dto.outletId ?? null,
        passwordHash: await bcrypt.hash(temporaryPassword, 10),
      },
      select: STAFF_SELECT,
    });

    return { staff, temporaryPassword };
  }

  async update(actor: Actor, id: string, dto: UpdateStaffDto) {
    const target = await this.prisma.staffUser.findFirst({
      where: { id, organizationId: actor.orgId },
    });
    if (!target) {
      throw new NotFoundException('Staff member not found');
    }

    const changingOwnAccess =
      target.id === actor.sub &&
      (dto.isActive === false || (dto.role !== undefined && dto.role !== target.role));
    if (changingOwnAccess) {
      throw new BadRequestException('You cannot deactivate yourself or change your own role');
    }

    if (target.role === 'OWNER' && actor.role !== 'OWNER') {
      throw new ForbiddenException('Only an owner can change an owner account');
    }

    if (dto.role !== undefined) {
      this.assertCanAssignRole(actor, dto.role);
    }

    if (dto.outletId !== undefined) {
      await this.assertOutletBelongs(actor.orgId, dto.outletId);
    }

    return this.prisma.staffUser.update({
      where: { id },
      data: {
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.outletId !== undefined ? { outletId: dto.outletId } : {}),
      },
      select: STAFF_SELECT,
    });
  }

  private assertCanAssignRole(actor: Actor, role: string) {
    if (role === 'OWNER' && actor.role !== 'OWNER') {
      throw new ForbiddenException('Only an owner can create or promote owners');
    }
  }

  private async assertOutletBelongs(orgId: string, outletId?: string | null) {
    if (!outletId) return;
    const outlet = await this.prisma.outlet.findFirst({
      where: { id: outletId, organizationId: orgId },
    });
    if (!outlet) {
      throw new BadRequestException('That outlet does not exist in your restaurant');
    }
  }
}
