import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { AutomationsService } from '../automations/automations.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { PrismaService } from '../prisma/prisma.service';
import { recordAudit } from '../audit/audit.util';
import { StaffOrderDto } from './dto/staff-order.dto';

type Actor = { orgId: string; outletId?: string | null; sub?: string };
type HistoryFilter = { tableId?: string; from?: string; to?: string };
type Line = {
  menuItemId: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
};

// Which status changes staff may make. Anything not listed is refused.
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],
  CANCELLED: [],
  REJECTED: [],
};

const OPEN_STATUSES: OrderStatus[] = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY'];

function parseDate(v?: string): Date | undefined {
  if (!v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// Date range for history. The "to" date covers the whole of that day.
function createdRange(from?: string, to?: string) {
  const f = parseDate(from);
  const t = parseDate(to);
  if (!f && !t) return undefined;
  return {
    ...(f ? { gte: f } : {}),
    ...(t ? { lte: new Date(t.getTime() + 24 * 60 * 60 * 1000 - 1) } : {}),
  };
}

// CSV with a byte-order mark, so Excel shows the rupee sign and accents correctly.
function toCsv(rows: (string | number)[][]) {
  const body = rows
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  return '﻿' + body;
}

const rupees = (paise: number) => (paise / 100).toFixed(2);
const itemsText = (items: { name: string; quantity: number }[]) =>
  items.map((i) => `${i.quantity} x ${i.name}`).join('; ');

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly loyalty: LoyaltyService,
    private readonly automations: AutomationsService,
  ) {}

  // The guest must have an active table session (QR scan + mobile verified).
  private async activeSession(customerId: string) {
    const session = await this.prisma.tableSession.findFirst({
      where: { customerId, expiresAt: { gt: new Date() } },
      orderBy: { startedAt: 'desc' },
    });
    if (!session) {
      throw new ForbiddenException('Scan the table QR code to start ordering.');
    }
    return session;
  }

  async guestMenu(customerId: string) {
    const session = await this.activeSession(customerId);
    const categories = await this.prisma.menuCategory.findMany({
      where: { organizationId: session.organizationId, isActive: true },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        items: {
          where: { isAvailable: true },
          orderBy: { createdAt: 'asc' },
          select: { id: true, name: true, description: true, pricePaise: true, isVeg: true },
        },
      },
    });
    return { categories: categories.filter((c) => c.items.length > 0) };
  }

  // Prices come from the database, never from the app.
  private async priceLines(
    organizationId: string,
    items: { menuItemId: string; quantity: number }[],
  ): Promise<Line[]> {
    const ids = [...new Set(items.map((i) => i.menuItemId))];
    const menu = await this.prisma.menuItem.findMany({
      where: {
        id: { in: ids },
        organizationId,
        isAvailable: true,
        category: { isActive: true },
      },
    });
    const byId = new Map(menu.map((m) => [m.id, m]));
    return items.map((i) => {
      const m = byId.get(i.menuItemId);
      if (!m) {
        throw new BadRequestException('Some items are no longer available. Please refresh the menu.');
      }
      return {
        menuItemId: m.id,
        name: m.name,
        unitPricePaise: m.pricePaise,
        quantity: i.quantity,
        lineTotalPaise: m.pricePaise * i.quantity,
      };
    });
  }

  // A waiter places the order for the guest seated at the table. The guest cannot do this.
  async placeStaffOrder(actor: Actor, staffId: string, dto: StaffOrderDto) {
    const session = await this.prisma.tableSession.findFirst({
      where: {
        organizationId: actor.orgId,
        tableId: dto.tableId,
        customerId: { not: null },
        expiresAt: { gt: new Date() },
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
      },
      orderBy: { startedAt: 'desc' },
    });
    if (!session || !session.customerId) {
      throw new ForbiddenException(
        'No guest is seated at this table. Ask the guest to scan the table QR code first.',
      );
    }
    const customerId = session.customerId;

    // Retry with the same key: return the order already created.
    const existing = await this.findByKey(customerId, dto.idempotencyKey);
    if (existing) return existing;

    const lines = await this.priceLines(session.organizationId, dto.items);
    const totalPaise = lines.reduce((sum, l) => sum + l.lineTotalPaise, 0);

    try {
      const order = await this.prisma.order.create({
        data: {
          organizationId: session.organizationId,
          outletId: session.outletId,
          tableSessionId: session.id,
          customerId,
          placedById: staffId,
          idempotencyKey: dto.idempotencyKey,
          note: dto.note?.trim() || null,
          totalPaise,
          items: { create: lines },
        },
        include: { items: true },
      });
      // The guest's cart request is now handled, so it closes.
      await this.closeOrderRequests(session.id);
      const placedAt = await this.prisma.table.findUnique({ where: { id: session.tableId }, select: { name: true } });
      await recordAudit(this.prisma, {
        organizationId: session.organizationId,
        outletId: session.outletId,
        actorId: staffId,
        action: 'ORDER_PLACED',
        target: `Table ${placedAt?.name ?? ''}`.trim(),
        detail: { totalPaise, items: lines.length },
      });
      return order;
    } catch (e) {
      // Two identical requests raced. The database unique key blocked the second one.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const again = await this.findByKey(customerId, dto.idempotencyKey);
        if (again) return again;
      }
      throw e;
    }
  }

  // Each open order request for this session is marked resolved and its key freed.
  private async closeOrderRequests(tableSessionId: string) {
    const open = await this.prisma.waiterRequest.findMany({
      where: {
        tableSessionId,
        type: 'ORDER_REQUEST',
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
      },
      select: { id: true },
    });
    for (const r of open) {
      await this.prisma.waiterRequest.update({
        where: { id: r.id },
        data: { status: 'RESOLVED', resolvedAt: new Date(), openKey: `closed:${r.id}` },
      });
    }
  }

  private findByKey(customerId: string, idempotencyKey: string) {
    return this.prisma.order.findUnique({
      where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
      include: { items: true },
    });
  }

  async myOrders(customerId: string) {
    const session = await this.activeSession(customerId);
    return this.prisma.order.findMany({
      where: { tableSessionId: session.id, customerId },
      orderBy: { createdAt: 'desc' },
      include: { items: true },
    });
  }

  // Tables with a guest seated, for the waiter's order screen.
  async staffTables(actor: Actor) {
    const sessions = await this.prisma.tableSession.findMany({
      where: {
        organizationId: actor.orgId,
        customerId: { not: null },
        expiresAt: { gt: new Date() },
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
      },
      orderBy: { startedAt: 'desc' },
      select: {
        id: true,
        tableId: true,
        startedAt: true,
        table: { select: { name: true } },
        customer: { select: { name: true } },
      },
    });
    const seen = new Set<string>();
    return sessions
      .filter((s) => {
        if (seen.has(s.tableId)) return false;
        seen.add(s.tableId);
        return true;
      })
      .map((s) => ({
        tableId: s.tableId,
        tableName: s.table.name,
        sessionId: s.id,
        guestName: s.customer?.name ?? 'Guest',
        startedAt: s.startedAt,
      }));
  }

  async staffOrders(actor: Actor, outletIdFilter?: string) {
    const outletId = actor.outletId ?? outletIdFilter;
    return this.prisma.order.findMany({
      where: {
        organizationId: actor.orgId,
        ...(outletId ? { outletId } : {}),
        status: { in: OPEN_STATUSES },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        items: { select: { name: true, quantity: true, lineTotalPaise: true } },
        customer: { select: { name: true } },
        tableSession: { select: { table: { select: { name: true } } } },
      },
    });
  }

  async staffHistory(actor: Actor, f: HistoryFilter) {
    const rows = await this.prisma.order.findMany({
      where: {
        organizationId: actor.orgId,
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
        ...(f.tableId ? { tableSession: { tableId: f.tableId } } : {}),
        ...(createdRange(f.from, f.to) ? { createdAt: createdRange(f.from, f.to) } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        items: { select: { name: true, quantity: true } },
        customer: { select: { name: true } },
        tableSession: { select: { table: { select: { name: true } } } },
      },
    });

    const staffIds = [...new Set(rows.map((r) => r.placedById).filter((x): x is string => !!x))];
    const staff = staffIds.length
      ? await this.prisma.staffUser.findMany({
          where: { id: { in: staffIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(staff.map((s) => [s.id, s.name]));

    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      status: r.status,
      tableName: r.tableSession.table.name,
      guestName: r.customer.name,
      placedByName: r.placedById ? names.get(r.placedById) ?? 'Staff' : 'Guest',
      items: r.items,
      totalPaise: r.totalPaise,
      note: r.note,
    }));
  }

  async staffHistoryCsv(actor: Actor, f: HistoryFilter) {
    const rows = await this.staffHistory(actor, f);
    return toCsv([
      ['Date', 'Table', 'Guest', 'Items', 'Total (Rs)', 'Status', 'Placed by', 'Note'],
      ...rows.map((r) => [
        new Date(r.createdAt).toLocaleString('en-IN'),
        r.tableName,
        r.guestName,
        itemsText(r.items),
        rupees(r.totalPaise),
        r.status,
        r.placedByName,
        r.note ?? '',
      ]),
    ]);
  }

  // A guest's own orders at this restaurant, across visits.
  async guestHistory(customerId: string) {
    const rows = await this.prisma.order.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        items: { select: { name: true, quantity: true } },
        tableSession: { select: { table: { select: { name: true } } } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      status: r.status,
      tableName: r.tableSession.table.name,
      items: r.items,
      totalPaise: r.totalPaise,
    }));
  }

  async guestHistoryCsv(customerId: string) {
    const rows = await this.guestHistory(customerId);
    return toCsv([
      ['Date', 'Table', 'Items', 'Total (Rs)', 'Status'],
      ...rows.map((r) => [
        new Date(r.createdAt).toLocaleString('en-IN'),
        r.tableName,
        itemsText(r.items),
        rupees(r.totalPaise),
        r.status,
      ]),
    ]);
  }

  async setStatus(actor: Actor, id: string, status: OrderStatus) {
    const order = await this.prisma.order.findFirst({
      where: {
        id,
        organizationId: actor.orgId,
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (!NEXT[order.status].includes(status)) {
      throw new BadRequestException(`Cannot change an order from ${order.status} to ${status}`);
    }

    const updated = await this.prisma.order.update({ where: { id }, data: { status } });
    await recordAudit(this.prisma, {
      organizationId: actor.orgId,
      outletId: order.outletId,
      actorId: actor.sub,
      action: 'ORDER_STATUS_CHANGED',
      target: `Order ${order.id.slice(-6)}`,
      detail: { from: order.status, to: status },
    });

    // Points are awarded once, when the order is served.
    if (status === 'SERVED') {
      await this.loyalty.earnForOrder(updated);
      await this.loyalty.rewardReferrer(updated);
      await this.automations.onOrderServed(updated.organizationId, updated.customerId);
    }
    return updated;
  }

  // ---- Billing. The app shows an estimate of the food only. Payment is taken outside the app.

  // Tables with a guest still seated, with their food total so far.
  async openBills(actor: Actor, outletIdFilter?: string) {
    const outletId = actor.outletId ?? outletIdFilter;
    const sessions = await this.prisma.tableSession.findMany({
      where: {
        organizationId: actor.orgId,
        ...(outletId ? { outletId } : {}),
        customerId: { not: null },
        expiresAt: { gt: new Date() },
      },
      orderBy: { startedAt: 'asc' },
      select: {
        id: true,
        outletId: true,
        tableId: true,
        table: { select: { name: true } },
        customer: { select: { name: true } },
      },
    });
    const ids = sessions.map((s) => s.id);
    if (ids.length === 0) return [];

    const orders = await this.prisma.order.findMany({
      where: { tableSessionId: { in: ids }, status: { notIn: ['REJECTED', 'CANCELLED'] } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        tableSessionId: true,
        status: true,
        createdAt: true,
        totalPaise: true,
        items: { select: { name: true, quantity: true } },
      },
    });
    const asked = await this.prisma.waiterRequest.findMany({
      where: { tableSessionId: { in: ids }, type: 'BILL', status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      select: { tableSessionId: true },
    });
    const billAsked = new Set(asked.map((a) => a.tableSessionId));

    const outlets = await this.prisma.outlet.findMany({
      where: { id: { in: [...new Set(sessions.map((s) => s.outletId))] } },
      select: { id: true, billingSettings: true },
    });
    const settingsByOutlet = new Map(
      outlets.map((o) => [o.id, (o.billingSettings ?? null) as unknown as BillingSettings | null]),
    );

    return sessions.map((s) => {
      const mine = orders.filter((o) => o.tableSessionId === s.id);
      const subtotal = mine.reduce((sum, o) => sum + o.totalPaise, 0);
      return {
        sessionId: s.id,
        tableId: s.tableId,
        tableName: s.table.name,
        guestName: s.customer?.name ?? 'Guest',
        billRequested: billAsked.has(s.id),
        subtotalPaise: subtotal,
        bill: computeBill(subtotal, settingsByOutlet.get(s.outletId) ?? null),
        orders: mine.map((o) => ({
          id: o.id,
          status: o.status,
          createdAt: o.createdAt,
          totalPaise: o.totalPaise,
          items: o.items,
        })),
      };
    });
  }

  // The waiter marks the bill settled after the guest has paid outside the app. This ends the table's visit.
  // ServX does not take payments, so the method is optional and recorded only for reference.
  async markBillPaid(actor: Actor, staffId: string, sessionId: string, method: string | null) {
    const allowed = ['CASH', 'UPI', 'CARD', 'OTHER'];
    if (method && !allowed.includes(method)) {
      throw new BadRequestException('Payment method must be cash, UPI, card or other, or left empty.');
    }
    const session = await this.prisma.tableSession.findFirst({
      where: {
        id: sessionId,
        organizationId: actor.orgId,
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
        expiresAt: { gt: new Date() },
      },
    });
    if (!session) throw new NotFoundException('This bill is no longer open.');

    const billed = await this.prisma.order.findMany({
      where: { tableSessionId: session.id, status: { notIn: ['REJECTED', 'CANCELLED'] } },
      select: { totalPaise: true },
    });
    const subtotal = billed.reduce((sum, o) => sum + o.totalPaise, 0);
    const bill = computeBill(subtotal, await this.outletSettings(session.outletId));

    const now = new Date();
    await this.prisma.tableSession.update({
      where: { id: session.id },
      data: {
        paidAt: now,
        paymentMethod: method || null,
        paidById: staffId,
        expiresAt: now,
        billSnapshot: bill as unknown as Prisma.InputJsonValue,
      },
    });

    const open = await this.prisma.waiterRequest.findMany({
      where: { tableSessionId: session.id, type: 'BILL', status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
      select: { id: true },
    });
    for (const r of open) {
      await this.prisma.waiterRequest.update({
        where: { id: r.id },
        data: { status: 'RESOLVED', resolvedAt: now, openKey: `closed:${r.id}` },
      });
    }
    const paidAt = await this.prisma.table.findUnique({ where: { id: session.tableId }, select: { name: true } });
    await recordAudit(this.prisma, {
      organizationId: session.organizationId,
      outletId: session.outletId,
      actorId: staffId,
      action: 'BILL_PAID',
      target: `Table ${paidAt?.name ?? ''}`.trim(),
      detail: { method: method || null, totalPaise: bill.totalPaise ?? subtotal },
    });
    return { paid: true, bill };
  }

  // The guest's own food total for their current visit. An estimate only.
  async guestBill(customerId: string) {
    const session = await this.activeSession(customerId);
    const table = await this.prisma.table.findUnique({
      where: { id: session.tableId },
      select: { name: true },
    });
    const orders = await this.prisma.order.findMany({
      where: { tableSessionId: session.id, status: { notIn: ['REJECTED', 'CANCELLED'] } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        status: true,
        createdAt: true,
        totalPaise: true,
        items: { select: { name: true, quantity: true, lineTotalPaise: true } },
      },
    });
    const subtotal = orders.reduce((sum, o) => sum + o.totalPaise, 0);
    return {
      tableName: table?.name ?? '',
      bill: computeBill(subtotal, await this.outletSettings(session.outletId)),
      subtotalPaise: subtotal,
      orders,
    };
  }

  // ---- Billing settings. The owner chooses an estimate or an exact bill for each outlet.

  async getBillingSettings(actor: Actor, outletId: string) {
    const outlet = await this.ownedOutlet(actor, outletId);
    return {
      outletId: outlet.id,
      settings: (outlet.billingSettings ?? DEFAULT_BILLING) as unknown as BillingSettings,
    };
  }

  async saveBillingSettings(actor: Actor, input: BillingSettingsInput) {
    await this.ownedOutlet(actor, input.outletId);
    const settings = validateBilling(input.settings);
    await this.prisma.outlet.update({
      where: { id: input.outletId },
      data: { billingSettings: settings as unknown as Prisma.InputJsonValue },
    });
    await recordAudit(this.prisma, {
      organizationId: actor.orgId,
      outletId: input.outletId,
      actorId: actor.sub,
      action: 'BILLING_SETTINGS_SAVED',
      target: `Outlet ${input.outletId.slice(-6)}`,
    });
    return { outletId: input.outletId, settings };
  }

  private async ownedOutlet(actor: Actor, outletId: string) {
    if (actor.outletId && actor.outletId !== outletId) {
      throw new ForbiddenException('You can only change billing for your own outlet.');
    }
    const outlet = await this.prisma.outlet.findFirst({
      where: { id: outletId, organizationId: actor.orgId },
      select: { id: true, billingSettings: true },
    });
    if (!outlet) throw new NotFoundException('Outlet not found');
    return outlet;
  }

  // Newest first. Owners and managers see the whole restaurant. Outlet managers see their outlet.
  async auditLog(actor: Actor, limit: number) {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        organizationId: actor.orgId,
        ...(actor.outletId ? { outletId: actor.outletId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 300),
    });
    const ids = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))];
    const staff = ids.length
      ? await this.prisma.staffUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
      : [];
    const names = new Map(staff.map((s) => [s.id, s.name]));
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      action: r.action,
      target: r.target,
      detail: r.detail,
      actorName: r.actorId ? names.get(r.actorId) ?? 'Staff' : 'Guest',
    }));
  }

  private async outletSettings(outletId: string): Promise<BillingSettings | null> {
    const o = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { billingSettings: true },
    });
    return (o?.billingSettings ?? null) as unknown as BillingSettings | null;
  }
}

export type BillingSettings = {
  mode: 'ESTIMATE' | 'EXACT';
  gstPercent: number;
  gstIncluded: boolean;
  serviceChargePercent: number;
  // FIXED: value is in paise. PERCENT: value is a percentage of the food subtotal.
  extras: { name: string; mode: 'FIXED' | 'PERCENT'; value: number }[];
};

export type BillingSettingsInput = { outletId: string; settings: BillingSettings };

export type BillLine = { label: string; amountPaise: number };

const DEFAULT_BILLING: BillingSettings = {
  mode: 'ESTIMATE',
  gstPercent: 5,
  gstIncluded: false,
  serviceChargePercent: 0,
  extras: [],
};

// Estimate: food only, with a note that GST and extras are added at the counter.
// Exact: the owner's settings are applied to the food subtotal, in whole paise.
export function computeBill(subtotalPaise: number, s: BillingSettings | null) {
  if (!s || s.mode !== 'EXACT') {
    return { mode: 'ESTIMATE' as const, lines: [] as BillLine[], totalPaise: null as number | null };
  }

  const lines: BillLine[] = [{ label: 'Food', amountPaise: subtotalPaise }];

  const service = Math.round((subtotalPaise * s.serviceChargePercent) / 100);
  if (service > 0) lines.push({ label: `Service charge (${s.serviceChargePercent}%)`, amountPaise: service });

  const taxable = subtotalPaise + service;
  let gst = 0;
  if (s.gstPercent > 0) {
    gst = s.gstIncluded
      ? Math.round(taxable - (taxable * 100) / (100 + s.gstPercent))
      : Math.round((taxable * s.gstPercent) / 100);
    lines.push({
      label: s.gstIncluded ? `GST included (${s.gstPercent}%)` : `GST (${s.gstPercent}%)`,
      amountPaise: gst,
    });
  }

  let extrasTotal = 0;
  for (const e of s.extras) {
    const amount = e.mode === 'FIXED' ? Math.round(e.value) : Math.round((subtotalPaise * e.value) / 100);
    extrasTotal += amount;
    lines.push({ label: e.name, amountPaise: amount });
  }

  const totalPaise = taxable + (s.gstIncluded ? 0 : gst) + extrasTotal;
  return { mode: 'EXACT' as const, lines, totalPaise };
}

function validateBilling(s: BillingSettings): BillingSettings {
  if (s.mode !== 'ESTIMATE' && s.mode !== 'EXACT') {
    throw new BadRequestException('Choose a billing mode.');
  }
  const gst = Number(s.gstPercent);
  const service = Number(s.serviceChargePercent);
  if (!(gst >= 0 && gst <= 28)) throw new BadRequestException('GST must be between 0 and 28 percent.');
  if (!(service >= 0 && service <= 30)) {
    throw new BadRequestException('Service charge must be between 0 and 30 percent.');
  }
  const extras = (s.extras ?? []).slice(0, 10).map((e) => {
    const name = String(e.name ?? '').trim();
    const value = Math.round(Number(e.value));
    if (!name || name.length > 40) {
      throw new BadRequestException('Each extra charge needs a name of up to 40 characters.');
    }
    if (e.mode !== 'FIXED' && e.mode !== 'PERCENT') {
      throw new BadRequestException('Extra charges must be fixed amounts or percentages.');
    }
    if (!(value >= 0)) throw new BadRequestException('Extra charge amounts cannot be negative.');
    if (e.mode === 'PERCENT' && value > 100) {
      throw new BadRequestException('A percentage charge cannot be over 100.');
    }
    return { name, mode: e.mode, value };
  });
  return { mode: s.mode, gstPercent: gst, gstIncluded: !!s.gstIncluded, serviceChargePercent: service, extras };
}
