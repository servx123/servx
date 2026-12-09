import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as QRCode from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../audit/audit.util';
import { CreateTableDto } from './dto/create-table.dto';
import { decryptQrToken, encryptQrToken, generateQrToken, hashQrToken } from './qr-token.util';

type Actor = { orgId: string; outletId?: string | null; sub?: string };

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  // Staff tied to an outlet only see that outlet's tables. Archived tables are hidden.
  list(actor: Actor, requestedOutletId?: string) {
    return this.listRows(actor, requestedOutletId);
  }

  // Archived tables are filtered in code, because older rows may not have the isArchived field at all.
  private async listRows(actor: Actor, requestedOutletId?: string) {
    const outletId = actor.outletId ?? requestedOutletId;

    const rows = await this.prisma.table.findMany({
      where: {
        organizationId: actor.orgId,
        ...(outletId ? { outletId } : {}),
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        outletId: true,
        createdAt: true,
        isArchived: true,
        outlet: { select: { name: true } },
        qrTokens: {
          where: { revokedAt: null },
          select: { id: true, createdAt: true },
        },
      },
    });
    return rows.filter((t) => !t.isArchived);
  }

  async create(actor: Actor, dto: CreateTableDto) {
    this.assertOutletAllowed(actor, dto.outletId);
    await this.assertOutletBelongs(actor.orgId, dto.outletId);

    const existing = await this.prisma.table.findFirst({
      where: { outletId: dto.outletId, name: dto.name },
    });
    if (existing) {
      if (!existing.isArchived) {
        throw new ConflictException('A table with this name already exists in this outlet');
      }
      // A deleted table with this name is brought back, so the name can be reused.
      return this.prisma.table.update({
        where: { id: existing.id },
        data: { isArchived: false },
        select: { id: true, name: true, outletId: true, createdAt: true },
      });
    }

    return this.prisma.table.create({
      data: { organizationId: actor.orgId, outletId: dto.outletId, name: dto.name },
      select: { id: true, name: true, outletId: true, createdAt: true },
    });
  }

  // A table that has never had a guest is deleted. A table with visit or order history is archived,
  // so past orders keep their table. Either way its QR stops working.
  async remove(actor: Actor, id: string) {
    const table = await this.findOwned(actor, id);

    const visits = await this.prisma.tableSession.count({ where: { tableId: table.id } });
    if (visits === 0) {
      await this.prisma.$transaction([
        this.prisma.qrToken.deleteMany({ where: { tableId: table.id } }),
        this.prisma.table.delete({ where: { id: table.id } }),
      ]);
      await recordAudit(this.prisma, { organizationId: actor.orgId, outletId: table.outletId, actorId: actor.sub, action: 'TABLE_DELETED', target: `Table ${table.name}` });
    return { deleted: true, archived: false };
    }

    await this.prisma.$transaction([
      this.prisma.qrToken.updateMany({
        where: { tableId: table.id },
        data: { revokedAt: new Date() },
      }),
      this.prisma.table.update({
        where: { id: table.id },
        data: { isArchived: true },
      }),
    ]);
    await recordAudit(this.prisma, { organizationId: actor.orgId, outletId: table.outletId, actorId: actor.sub, action: 'TABLE_ARCHIVED', target: `Table ${table.name}` });
    return { deleted: true, archived: true };
  }

  // Makes a new QR for the table and revokes the older one. Used for Generate (first time) and Rotate.
  async rotateQr(actor: Actor, id: string) {
    const table = await this.findOwned(actor, id);

    const hadQr = (await this.prisma.qrToken.count({ where: { tableId: table.id, revokedAt: null } })) > 0;
    const token = generateQrToken();
    await this.prisma.$transaction([
      this.prisma.qrToken.updateMany({
        where: { tableId: table.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.qrToken.create({
        data: {
          tableId: table.id,
          tokenHash: hashQrToken(token),
          tokenEnc: encryptQrToken(token, this.secret()),
          revokedAt: null,
        },
      }),
    ]);

    await recordAudit(this.prisma, { organizationId: actor.orgId, outletId: table.outletId, actorId: actor.sub, action: hadQr ? 'QR_ROTATED' : 'QR_GENERATED', target: `Table ${table.name}` });
    return this.buildQr(table, token);
  }

  // Shows the table's current QR again. It does not change unless it is rotated.
  async getQr(actor: Actor, id: string) {
    const table = await this.findOwned(actor, id);

    const active = await this.prisma.qrToken.findFirst({
      where: { tableId: table.id, revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!active) {
      throw new NotFoundException('This table has no QR yet. Generate one first.');
    }
    if (!active.tokenEnc) {
      throw new ConflictException(
        'This QR was made before Show QR was added. Use Rotate QR once to make a permanent one.',
      );
    }

    return this.buildQr(table, decryptQrToken(active.tokenEnc, this.secret()));
  }

  private async buildQr(table: { id: string; name: string }, token: string) {
    const appUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:3000');
    const url = `${appUrl}/t/${token}`;
    const qrDataUrl = await QRCode.toDataURL(url, { width: 480, margin: 2 });
    return { table: { id: table.id, name: table.name }, url, qrDataUrl };
  }

  private secret(): string {
    return this.config.get<string>('JWT_SECRET', '');
  }

  private async findOwned(actor: Actor, id: string) {
    const table = await this.prisma.table.findFirst({
      where: {
        id,
        organizationId: actor.orgId,
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
      },
    });
    if (!table || table.isArchived) {
      throw new NotFoundException('Table not found');
    }
    return table;
  }

  private assertOutletAllowed(actor: Actor, outletId: string) {
    if (actor.outletId && outletId !== actor.outletId) {
      throw new ForbiddenException('You can only manage tables in your own outlet');
    }
  }

  private async assertOutletBelongs(orgId: string, outletId: string) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { id: outletId, organizationId: orgId },
    });
    if (!outlet) {
      throw new BadRequestException('That outlet does not exist in your restaurant');
    }
  }
}
