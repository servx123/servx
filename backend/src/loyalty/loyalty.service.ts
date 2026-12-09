import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type Actor = { orgId: string };

// 1 point for every ₹100 spent (10,000 paise).
const PAISE_PER_POINT = 10000;

// Bonus for the referrer when a friend's first order is served.
const REFERRAL_BONUS = 50;

@Injectable()
export class LoyaltyService {
  constructor(private readonly prisma: PrismaService) {}

  // Called when an order is marked SERVED.
  async earnForOrder(order: {
    id: string;
    organizationId: string;
    customerId: string;
    totalPaise: number;
  }) {
    const points = Math.floor(order.totalPaise / PAISE_PER_POINT);
    if (points <= 0) return;

    try {
      await this.prisma.loyaltyEntry.create({
        data: {
          organizationId: order.organizationId,
          customerId: order.customerId,
          points,
          reason: 'ORDER_EARN',
          orderId: order.id,
        },
      });
    } catch (e) {
      // Points already awarded for this order. Nothing to do.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return;
      throw e;
    }
  }

  async guestSummary(customerId: string) {
    const [agg, history, visits] = await Promise.all([
      this.prisma.loyaltyEntry.findMany({ where: { customerId }, select: { points: true } }),
      this.prisma.loyaltyEntry.findMany({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, points: true, reason: true, note: true, createdAt: true },
      }),
      this.prisma.order.count({ where: { customerId, status: 'SERVED' } }),
    ]);
    const points = agg.reduce((sum, e) => sum + e.points, 0);
    return { points, visits, history };
  }

  // Staff customer list with simple segments.
  async customers(actor: Actor, segment?: string) {
    const customers = await this.prisma.customer.findMany({
      where: { organizationId: actor.orgId },
      select: {
        id: true,
        name: true,
        mobile: true,
        marketingConsent: true,
        orders: { where: { status: 'SERVED' }, select: { totalPaise: true, createdAt: true } },
        loyaltyEntries: { select: { points: true } },
      },
    });

    const now = Date.now();
    const DAY = 86400000;

    const rows = customers.map((c) => {
      const lastVisit = c.orders.reduce<Date | null>(
        (latest, o) => (!latest || o.createdAt.getTime() > latest.getTime() ? o.createdAt : latest),
        null,
      );
      return {
        id: c.id,
        name: c.name,
        mobile: c.mobile,
        marketingConsent: c.marketingConsent,
        visits: c.orders.length,
        spendPaise: c.orders.reduce((sum, o) => sum + o.totalPaise, 0),
        lastVisit,
        points: c.loyaltyEntries.reduce((sum, e) => sum + e.points, 0),
      };
    });

    const filtered = rows.filter((r) => {
      const days = r.lastVisit ? (now - r.lastVisit.getTime()) / DAY : Infinity;
      switch (segment) {
        case 'ACTIVE_30':
          return days <= 30;
        case 'LAPSED_30':
          return days > 30 && r.visits > 0;
        case 'REPEAT':
          return r.visits >= 2;
        case 'MARKETING':
          return r.marketingConsent;
        default:
          return true;
      }
    });

    return filtered.sort((a, b) => (b.lastVisit?.getTime() ?? 0) - (a.lastVisit?.getTime() ?? 0));
  }

  async adjust(actor: Actor, customerId: string, points: number, note: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, organizationId: actor.orgId },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    return this.prisma.loyaltyEntry.create({
      data: {
        organizationId: actor.orgId,
        customerId,
        points,
        reason: 'MANUAL',
        // orderId is unique and required, so each manual entry gets its own key.
        orderId: `adjust:${randomUUID()}`,
        note: note.trim(),
      },
    });
  }

  // When a referred guest's first order is served, the referrer gets bonus points, once.
  async rewardReferrer(order: { organizationId: string; customerId: string }) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: order.customerId },
      select: { referredById: true },
    });
    if (!customer?.referredById) return;

    const servedCount = await this.prisma.order.count({
      where: { customerId: order.customerId, status: 'SERVED' },
    });
    if (servedCount !== 1) return;

    try {
      await this.prisma.loyaltyEntry.create({
        data: {
          organizationId: order.organizationId,
          customerId: customer.referredById,
          points: REFERRAL_BONUS,
          reason: 'REFERRAL',
          // Unique key so the bonus is paid only once per friend.
          orderId: `referral:${order.customerId}`,
          note: 'Friend placed their first order',
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return;
      throw e;
    }
  }
}
