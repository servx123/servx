import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AssistStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssistDto } from './dto/create-assist.dto';

type Actor = { orgId: string; outletId?: string | null };
type CartLine = { menuItemId: string; name: string; quantity: number };

// Allowed staff steps. Anything else is refused.
const NEXT: Record<AssistStatus, AssistStatus[]> = {
  OPEN: ['ACKNOWLEDGED', 'CANCELLED'],
  ACKNOWLEDGED: ['RESOLVED'],
  RESOLVED: [],
  CANCELLED: [],
};

@Injectable()
export class AssistService {
  constructor(private readonly prisma: PrismaService) {}

  private async activeSession(customerId: string) {
    const session = await this.prisma.tableSession.findFirst({
      where: { customerId, expiresAt: { gt: new Date() } },
      orderBy: { startedAt: 'desc' },
    });
    if (!session) {
      throw new ForbiddenException('Scan the table QR code to request help.');
    }
    return session;
  }

  // The cart the guest wants the waiter to take. Only names and quantities are stored.
  // Prices are read again when the waiter places the order.
  private async cartSnapshot(
    organizationId: string,
    items: { menuItemId: string; quantity: number }[],
  ): Promise<CartLine[]> {
    const ids = [...new Set(items.map((i) => i.menuItemId))];
    const menu = await this.prisma.menuItem.findMany({
      where: { id: { in: ids }, organizationId, isAvailable: true },
      select: { id: true, name: true },
    });
    const byId = new Map(menu.map((m) => [m.id, m]));
    return items.map((i) => {
      const m = byId.get(i.menuItemId);
      if (!m) {
        throw new BadRequestException('Some items are no longer available. Please refresh the menu.');
      }
      return { menuItemId: m.id, name: m.name, quantity: i.quantity };
    });
  }

  async createRequest(customerId: string, dto: CreateAssistDto) {
    const session = await this.activeSession(customerId);
    const openKey = `${session.id}:${dto.type}`;
    const note = dto.note?.trim() || null;

    let cart: CartLine[] | null = null;
    if (dto.type === 'ORDER_REQUEST') {
      if (!dto.items || dto.items.length === 0) {
        throw new BadRequestException('Add dishes to your cart first.');
      }
      cart = await this.cartSnapshot(session.organizationId, dto.items);
    }

    try {
      return await this.prisma.waiterRequest.create({
        data: {
          organizationId: session.organizationId,
          outletId: session.outletId,
          tableSessionId: session.id,
          type: dto.type,
          note,
          openKey,
          ...(cart ? { cart } : {}),
        },
      });
    } catch (e) {
      // Already open for this table and type: return that request instead of making a new one.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const open = await this.prisma.waiterRequest.findUnique({ where: { openKey } });
        if (!open) throw e;
        // An order request is refreshed with the latest cart, so the waiter always sees the current list.
        if (cart) {
          return this.prisma.waiterRequest.update({
            where: { openKey },
            data: { cart, note },
          });
        }
        return open;
      }
      throw e;
    }
  }

  async myRequests(customerId: string) {
    const session = await this.activeSession(customerId);
    return this.prisma.waiterRequest.findMany({
      where: { tableSessionId: session.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async staffRequests(actor: Actor, outletIdFilter?: string) {
    const outletId = actor.outletId ?? outletIdFilter;
    return this.prisma.waiterRequest.findMany({
      where: {
        organizationId: actor.orgId,
        ...(outletId ? { outletId } : {}),
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        tableSession: {
          select: {
            id: true,
            table: { select: { id: true, name: true } },
            customer: { select: { name: true } },
          },
        },
      },
    });
  }

  async setStatus(actor: Actor, id: string, status: AssistStatus) {
    const req = await this.prisma.waiterRequest.findFirst({
      where: {
        id,
        organizationId: actor.orgId,
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
      },
    });
    if (!req) throw new NotFoundException('Request not found');

    if (!NEXT[req.status].includes(status)) {
      throw new BadRequestException(`Cannot change a request from ${req.status} to ${status}`);
    }

    const now = new Date();
    const closing = status === 'RESOLVED' || status === 'CANCELLED';
    return this.prisma.waiterRequest.update({
      where: { id },
      data: {
        status,
        ...(status === 'ACKNOWLEDGED' ? { acknowledgedAt: now } : {}),
        ...(status === 'RESOLVED'
          ? { resolvedAt: now, acknowledgedAt: req.acknowledgedAt ?? now }
          : {}),
        // A closed request frees its slot: the key is replaced with one that is unique to this request.
        ...(closing ? { openKey: `closed:${id}` } : {}),
      },
    });
  }
}
