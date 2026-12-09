import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type Actor = { orgId: string; outletId?: string | null };

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(actor: Actor) {
    const orgId = actor.orgId;
    const outletFilter = actor.outletId ? { outletId: actor.outletId } : {};

    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - 13);

    const [customers, servedByGuest, servedRecent, feedback, recentOrders, recentCustomers] =
      await Promise.all([
        this.prisma.customer.count({ where: { organizationId: orgId } }),
        this.prisma.order.findMany({
          where: { organizationId: orgId, status: 'SERVED', ...outletFilter },
          select: { customerId: true },
        }),
        this.prisma.order.findMany({
          where: { organizationId: orgId, status: 'SERVED', createdAt: { gte: since }, ...outletFilter },
          select: { createdAt: true },
        }),
        this.prisma.feedback.findMany({
          where: { organizationId: orgId },
          select: { rating: true },
        }),
        this.prisma.order.findMany({
          where: { organizationId: orgId, ...outletFilter },
          orderBy: { createdAt: 'desc' },
          take: 6,
          select: {
            id: true,
            status: true,
            totalPaise: true,
            createdAt: true,
            customer: { select: { name: true } },
            tableSession: { select: { table: { select: { name: true } } } },
          },
        }),
        this.prisma.customer.findMany({
          where: { organizationId: orgId },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, name: true, createdAt: true },
        }),
      ]);

    // MongoDB does not support groupBy in Prisma, so the counts are made here.
    const servedPerGuest = new Map<string, number>();
    for (const o of servedByGuest) {
      servedPerGuest.set(o.customerId, (servedPerGuest.get(o.customerId) ?? 0) + 1);
    }
    const servedOrders = servedByGuest.length;
    const returningCustomers = [...servedPerGuest.values()].filter((n) => n >= 2).length;

    // Served orders per day for the last 14 days (server local dates).
    const series: { date: string; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      series.push({ date: d.toISOString().slice(0, 10), count: 0 });
    }
    for (const o of servedRecent) {
      const d = new Date(o.createdAt);
      d.setHours(0, 0, 0, 0);
      const bucket = series.find((s) => s.date === d.toISOString().slice(0, 10));
      if (bucket) bucket.count++;
    }

    const ratingCount = feedback.length;
    const avg = ratingCount ? feedback.reduce((sum, f) => sum + f.rating, 0) / ratingCount : null;

    return {
      totals: {
        customers,
        returningCustomers,
        servedOrders,
        averageRating: avg ? Math.round(avg * 10) / 10 : null,
        ratingCount,
      },
      series,
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        status: o.status,
        totalPaise: o.totalPaise,
        createdAt: o.createdAt,
        customerName: o.customer.name,
        tableName: o.tableSession.table.name,
      })),
      recentCustomers,
    };
  }
}
