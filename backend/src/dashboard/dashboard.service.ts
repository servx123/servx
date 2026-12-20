import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

type Actor = { orgId: string; outletId?: string | null };
export type DashboardRange = { from: Date; to: Date };

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;

function parseDate(value: string | undefined, name: string): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new BadRequestException(`${name} must be a valid date`);
  return d;
}

// The browser sends the start and end of the chosen local days as ISO times.
export function parseDashboardRange(from?: string, to?: string): DashboardRange | undefined {
  const start = parseDate(from, 'from');
  const end = parseDate(to, 'to');
  if (!start && !end) return undefined;
  if (!start || !end) throw new BadRequestException('Both from and to are required');
  if (end <= start) throw new BadRequestException('to must be after from');
  if ((end.getTime() - start.getTime()) / DAY_MS > MAX_RANGE_DAYS) {
    throw new BadRequestException(`The range can be at most ${MAX_RANGE_DAYS} days`);
  }
  return { from: start, to: end };
}

// Default: the last 14 local days, including today.
function defaultRange(): DashboardRange {
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - 13);
  const to = new Date();
  to.setHours(0, 0, 0, 0);
  to.setDate(to.getDate() + 1);
  return { from, to };
}

// Percentage change against the previous period. Null means there is nothing to compare with.
function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(actor: Actor, range?: DashboardRange) {
    const orgId = actor.orgId;
    const outletFilter = actor.outletId ? { outletId: actor.outletId } : {};
    const period = range ?? defaultRange();
    const spanMs = period.to.getTime() - period.from.getTime();
    const previous: DashboardRange = { from: new Date(period.from.getTime() - spanMs), to: period.from };

    const [customers, newNow, newPrevious, servedAll, feedback, recentOrders, recentCustomers] = await Promise.all([
      this.prisma.customer.count({ where: { organizationId: orgId } }),
      this.prisma.customer.count({
        where: { organizationId: orgId, createdAt: { gte: period.from, lt: period.to } },
      }),
      this.prisma.customer.count({
        where: { organizationId: orgId, createdAt: { gte: previous.from, lt: previous.to } },
      }),
      // Every served order for this org/outlet. Used for totals and for guest history.
      this.prisma.order.findMany({
        where: { organizationId: orgId, status: 'SERVED', ...outletFilter },
        select: { customerId: true, createdAt: true, totalPaise: true },
      }),
      this.prisma.feedback.findMany({
        where: { organizationId: orgId },
        select: { rating: true, createdAt: true },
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

    const inRange = (d: Date, r: DashboardRange) => d >= r.from && d < r.to;
    const servedNow = servedAll.filter((o) => inRange(o.createdAt, period));
    const servedPrev = servedAll.filter((o) => inRange(o.createdAt, previous));

    // MongoDB does not support groupBy in Prisma, so the counts are made here.
    const servedPerGuest = new Map<string, number>();
    const firstServed = new Map<string, number>();
    const lastSeen = new Map<string, number>();
    for (const o of servedAll) {
      servedPerGuest.set(o.customerId, (servedPerGuest.get(o.customerId) ?? 0) + 1);
      const t = o.createdAt.getTime();
      const seen = firstServed.get(o.customerId);
      if (seen === undefined || t < seen) firstServed.set(o.customerId, t);
      const last = lastSeen.get(o.customerId);
      if (last === undefined || t > last) lastSeen.set(o.customerId, t);
    }

    // A returning guest was served in the period and also had a served order before it started.
    const returningIn = (list: typeof servedAll, start: Date) => {
      const guests = new Set(list.map((o) => o.customerId));
      let returning = 0;
      for (const id of guests) {
        const first = firstServed.get(id);
        if (first !== undefined && first < start.getTime()) returning++;
      }
      return { guests: guests.size, returning };
    };
    const returnedNow = returningIn(servedNow, period.from);
    const returnedPrev = returningIn(servedPrev, previous.from);
    const allTimeReturning = [...servedPerGuest.values()].filter((n) => n >= 2).length;

    const ratingsNow = feedback.filter((f) => inRange(f.createdAt, period)).map((f) => f.rating);
    const ratingsPrev = feedback.filter((f) => inRange(f.createdAt, previous)).map((f) => f.rating);
    const avgNow = average(ratingsNow);
    const avgPrev = average(ratingsPrev);

    // Served orders per local day in the period, for the chart.
    const bucketCount = Math.max(1, Math.ceil(spanMs / DAY_MS));
    const series = Array.from({ length: bucketCount }, (_, i) => {
      const start = new Date(period.from.getTime() + i * DAY_MS);
      return { date: start.toISOString().slice(0, 10), start: start.toISOString(), count: 0, revenue: 0 };
    });
    for (const o of servedNow) {
      const idx = Math.floor((o.createdAt.getTime() - period.from.getTime()) / DAY_MS);
      if (idx >= 0 && idx < bucketCount) {
        series[idx].count++;
        series[idx].revenue += o.totalPaise;
      }
    }

    // Revenue is order value of served orders. Collected payments are not tracked yet.
    const revenueNow = servedNow.reduce((a, o) => a + o.totalPaise, 0);
    const revenuePrev = servedPrev.reduce((a, o) => a + o.totalPaise, 0);
    const guestsNow = new Set(servedNow.map((o) => o.customerId));
    const guestsPrev = new Set(servedPrev.map((o) => o.customerId));
    const retained = [...guestsNow].filter((id) => guestsPrev.has(id)).length;
    const newGuests = [...guestsNow].filter((id) => {
      const first = firstServed.get(id);
      return first !== undefined && first >= period.from.getTime();
    }).length;
    const regularGuests = [...guestsNow].filter((id) => (servedPerGuest.get(id) ?? 0) >= 3).length;
    const cutoff = Date.now() - 30 * DAY_MS;
    let inactive = 0;
    for (const last of lastSeen.values()) {
      if (last < cutoff) inactive++;
    }
    const distribution = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: ratingsNow.filter((r) => r === star).length,
    }));

    const allRatings = feedback.map((f) => f.rating);

    const extras = await this.operations(actor);
    return {
      ...extras,
      range: {
        from: period.from.toISOString(),
        to: period.to.toISOString(),
        previousFrom: previous.from.toISOString(),
        previousTo: previous.to.toISOString(),
        days: Math.round(spanMs / DAY_MS),
      },
      kpis: {
        customers: {
          total: customers,
          newInPeriod: newNow,
          previousNewInPeriod: newPrevious,
          changePct: percentChange(newNow, newPrevious),
        },
        servedOrders: {
          value: servedNow.length,
          previous: servedPrev.length,
          changePct: percentChange(servedNow.length, servedPrev.length),
        },
        returningCustomers: {
          value: returnedNow.returning,
          uniqueCustomers: returnedNow.guests,
          percent: returnedNow.guests ? Math.round((returnedNow.returning / returnedNow.guests) * 1000) / 10 : null,
          previous: returnedPrev.returning,
          changePct: percentChange(returnedNow.returning, returnedPrev.returning),
        },
        averageRating: {
          value: avgNow,
          count: ratingsNow.length,
          previous: avgPrev,
          previousCount: ratingsPrev.length,
          change: avgNow !== null && avgPrev !== null ? Math.round((avgNow - avgPrev) * 10) / 10 : null,
        },
      },
      totals: {
        customers,
        returningCustomers: allTimeReturning,
        servedOrders: servedAll.length,
        averageRating: average(allRatings),
        ratingCount: feedback.length,
      },
      insights: {
        revenue: {
          value: revenueNow,
          previous: revenuePrev,
          changePct: percentChange(revenueNow, revenuePrev),
          averageOrderValue: servedNow.length ? Math.round(revenueNow / servedNow.length) : null,
          previousAverageOrderValue: servedPrev.length ? Math.round(revenuePrev / servedPrev.length) : null,
        },
        guests: {
          unique: guestsNow.size,
          new: newGuests,
          returning: returnedNow.returning,
          regular: regularGuests,
          inactive,
          retentionPct: guestsPrev.size ? Math.round((retained / guestsPrev.size) * 1000) / 10 : null,
          averageOrdersPerGuest: guestsNow.size ? Math.round((servedNow.length / guestsNow.size) * 10) / 10 : null,
        },
        ratings: { distribution },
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

  // Operations and alerts use live records only. Reservations, inventory, payments and attendance are not tracked yet.
  private async operations(actor: Actor) {
    const orgId = actor.orgId;
    const outletFilter = actor.outletId ? { outletId: actor.outletId } : {};
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    const [tablesTotal, tablesOccupied, menuTotal, menuUnavailable, staffActive, pendingOrders, pendingLate, openRequests] =
      await Promise.all([
        this.prisma.table.count({ where: { organizationId: orgId, isArchived: false, ...outletFilter } }),
        this.prisma.tableSession.count({
          where: { organizationId: orgId, paidAt: null, expiresAt: { gt: now }, ...outletFilter },
        }),
        this.prisma.menuItem.count({ where: { organizationId: orgId } }),
        this.prisma.menuItem.count({ where: { organizationId: orgId, isAvailable: false } }),
        this.prisma.staffUser.count({ where: { organizationId: orgId, isActive: true, ...outletFilter } }),
        this.prisma.order.count({ where: { organizationId: orgId, status: 'PENDING', ...outletFilter } }),
        this.prisma.order.count({
          where: { organizationId: orgId, status: 'PENDING', createdAt: { lt: fiveMinutesAgo }, ...outletFilter },
        }),
        this.prisma.waiterRequest.count({ where: { organizationId: orgId, status: 'OPEN', ...outletFilter } }),
      ]);

    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
    const attention: {
      id: string;
      severity: 'critical' | 'warning' | 'info';
      title: string;
      description: string;
      count: number;
      href: string;
    }[] = [];

    if (pendingLate > 0) {
      attention.push({
        id: 'pending-late',
        severity: 'warning',
        title: 'Orders waiting for confirmation',
        description: `${plural(pendingLate, 'order')} pending for more than 5 minutes`,
        count: pendingLate,
        href: '/dashboard/orders',
      });
    } else if (pendingOrders > 0) {
      attention.push({
        id: 'pending-orders',
        severity: 'info',
        title: 'New orders to confirm',
        description: plural(pendingOrders, 'order') + ' waiting',
        count: pendingOrders,
        href: '/dashboard/orders',
      });
    }
    if (openRequests > 0) {
      attention.push({
        id: 'open-requests',
        severity: 'info',
        title: 'Guest requests open',
        description: `${plural(openRequests, 'request')} waiting for staff`,
        count: openRequests,
        href: '/dashboard/assist',
      });
    }
    if (menuUnavailable > 0) {
      attention.push({
        id: 'unavailable-items',
        severity: 'warning',
        title: 'Unavailable menu items',
        description: `${plural(menuUnavailable, 'item')} marked unavailable`,
        count: menuUnavailable,
        href: '/dashboard/menu',
      });
    }

    return {
      operations: {
        tables: {
          total: tablesTotal,
          occupied: tablesOccupied,
          available: Math.max(0, tablesTotal - tablesOccupied),
        },
        menu: { total: menuTotal, unavailable: menuUnavailable, active: menuTotal - menuUnavailable },
        staff: { active: staffActive },
      },
      attention,
    };
  }

}
