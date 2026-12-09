import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AutomationTrigger } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateRuleDto } from './dto/update-rule.dto';

type Actor = { orgId: string };

const DAY = 86400000;

// A guest counts as lapsed after this many days without a served order.
const LAPSED_DAYS = 30;

const DEFAULT_RULES: { trigger: AutomationTrigger; name: string; body: string; cooldownDays: number }[] = [
  {
    trigger: 'ORDER_SERVED',
    name: 'Thank you after a visit',
    body: 'Thanks for dining with {restaurant}, {name}! We hope to see you again soon.',
    cooldownDays: 7,
  },
  {
    trigger: 'WIN_BACK',
    name: 'Win back lapsed guests',
    body: 'We miss you, {name}! Come back to {restaurant} this week and earn bonus points.',
    cooldownDays: 14,
  },
];

@Injectable()
export class AutomationsService {
  private readonly logger = new Logger(AutomationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Creates the two default rules for a restaurant the first time it is needed.
  private async ensureDefaults(orgId: string) {
    for (const rule of DEFAULT_RULES) {
      await this.prisma.automationRule.upsert({
        where: { organizationId_trigger: { organizationId: orgId, trigger: rule.trigger } },
        update: {},
        create: { organizationId: orgId, ...rule },
      });
    }
  }

  async list(actor: Actor) {
    await this.ensureDefaults(actor.orgId);
    return this.prisma.automationRule.findMany({
      where: { organizationId: actor.orgId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async update(actor: Actor, id: string, dto: UpdateRuleDto) {
    const rule = await this.prisma.automationRule.findFirst({
      where: { id, organizationId: actor.orgId },
    });
    if (!rule) throw new NotFoundException('Automation not found');

    return this.prisma.automationRule.update({
      where: { id },
      data: {
        ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
        ...(dto.body !== undefined ? { body: dto.body.trim() } : {}),
        ...(dto.cooldownDays !== undefined ? { cooldownDays: dto.cooldownDays } : {}),
      },
    });
  }

  async messages(actor: Actor) {
    const rows = await this.prisma.automationMessage.findMany({
      where: { organizationId: actor.orgId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        body: true,
        createdAt: true,
        customerId: true,
        rule: { select: { name: true } },
      },
    });

    const ids = [...new Set(rows.map((r) => r.customerId))];
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    const nameById = new Map(customers.map((c) => [c.id, c.name]));

    return rows.map((r) => ({
      id: r.id,
      body: r.body,
      createdAt: r.createdAt,
      ruleName: r.rule.name,
      customerName: nameById.get(r.customerId) ?? 'Guest',
    }));
  }

  // Called after an order is served. Never throws, so a message problem cannot break the order.
  async onOrderServed(orgId: string, customerId: string) {
    try {
      const rule = await this.enabledRule(orgId, 'ORDER_SERVED');
      if (!rule) return;

      const [customer, org] = await Promise.all([
        this.prisma.customer.findUnique({
          where: { id: customerId },
          select: { name: true, marketingConsent: true },
        }),
        this.prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } }),
      ]);
      if (!customer?.marketingConsent) return;
      if (await this.recentlyMessaged(orgId, customerId, rule.id, rule.cooldownDays)) return;

      await this.logMessage(orgId, rule.id, customerId, rule.body, customer.name, org?.name ?? '');
    } catch (e) {
      this.logger.warn(`Thank-you message skipped: ${(e as Error).message}`);
    }
  }

  // Staff button: logs a win-back message for every lapsed guest who agreed to offers.
  async runWinBack(actor: Actor) {
    await this.ensureDefaults(actor.orgId);
    const rule = await this.enabledRule(actor.orgId, 'WIN_BACK');
    if (!rule) return { logged: 0, reason: 'This automation is turned off.' };

    const org = await this.prisma.organization.findUnique({
      where: { id: actor.orgId },
      select: { name: true },
    });

    const customers = await this.prisma.customer.findMany({
      where: { organizationId: actor.orgId, marketingConsent: true },
      select: {
        id: true,
        name: true,
        orders: {
          where: { status: 'SERVED' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    });

    const cutoff = Date.now() - LAPSED_DAYS * DAY;
    let logged = 0;
    for (const c of customers) {
      const last = c.orders[0]?.createdAt;
      // Skip guests who never had a served order, or who visited recently.
      if (!last || last.getTime() > cutoff) continue;
      if (await this.recentlyMessaged(actor.orgId, c.id, rule.id, rule.cooldownDays)) continue;

      await this.logMessage(actor.orgId, rule.id, c.id, rule.body, c.name, org?.name ?? '');
      logged++;
    }
    return { logged, reason: null };
  }

  private enabledRule(orgId: string, trigger: AutomationTrigger) {
    return this.prisma.automationRule.findFirst({
      where: { organizationId: orgId, trigger, enabled: true },
    });
  }

  private async recentlyMessaged(orgId: string, customerId: string, ruleId: string, cooldownDays: number) {
    const since = new Date(Date.now() - cooldownDays * DAY);
    const count = await this.prisma.automationMessage.count({
      where: { organizationId: orgId, customerId, ruleId, createdAt: { gt: since } },
    });
    return count > 0;
  }

  private logMessage(
    orgId: string,
    ruleId: string,
    customerId: string,
    template: string,
    customerName: string,
    restaurantName: string,
  ) {
    const body = template
      .split('{name}').join(customerName.split(' ')[0] || 'there')
      .split('{restaurant}').join(restaurantName || 'us');
    return this.prisma.automationMessage.create({
      data: { organizationId: orgId, ruleId, customerId, body },
    });
  }
}
