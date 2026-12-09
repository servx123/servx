import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

type Actor = { orgId: string };

@Injectable()
export class GrowthService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- Referrals (guest side) ----------

  async myReferral(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { referralCode: true, referredById: true },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const friendsJoined = await this.prisma.customer.count({ where: { referredById: customerId } });
    const code = customer.referralCode ?? (await this.assignCode(customerId));
    return {
      code,
      friendsJoined,
      alreadyReferred: customer.referredById !== null,
    };
  }

  private async assignCode(customerId: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
      // No unique index in MongoDB for this field, so check first.
      const taken = await this.prisma.customer.findFirst({ where: { referralCode: code }, select: { id: true } });
      if (taken) continue;
      try {
        await this.prisma.customer.update({
          where: { id: customerId },
          data: { referralCode: code },
        });
        return code;
      } catch (e) {
        // Code already taken by someone else. Try another.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
    throw new BadRequestException('Could not create a referral code. Please try again.');
  }

  async claimReferral(customerId: string, code: string) {
    const clean = code.trim().toUpperCase();

    const me = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { organizationId: true, referredById: true, referralCode: true },
    });
    if (!me) throw new NotFoundException('Customer not found');

    if (me.referredById) {
      throw new BadRequestException('You have already used a referral code.');
    }
    if (me.referralCode === clean) {
      throw new BadRequestException("You can't use your own referral code.");
    }

    // The bonus applies to a first order, so the code must be entered before any order is served.
    const served = await this.prisma.order.count({ where: { customerId, status: 'SERVED' } });
    if (served > 0) {
      throw new BadRequestException('Referral codes can only be added before your first served order.');
    }

    const referrer = await this.prisma.customer.findFirst({
      where: { referralCode: clean, organizationId: me.organizationId },
      select: { id: true },
    });
    if (!referrer) throw new NotFoundException('That referral code was not found.');

    await this.prisma.customer.update({
      where: { id: customerId },
      data: { referredById: referrer.id },
    });
    return { ok: true };
  }

  // ---------- Reviews (guest side) ----------

  async guestFeedbackConfig(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        organization: { select: { name: true, googleReviewUrl: true } },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return {
      restaurantName: customer.organization.name,
      googleReviewUrl: customer.organization.googleReviewUrl,
    };
  }

  async submitFeedback(customerId: string, rating: number, comment?: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { organizationId: true },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    return this.prisma.feedback.create({
      data: {
        organizationId: customer.organizationId,
        customerId,
        rating,
        comment: comment?.trim() || null,
      },
      select: { id: true, rating: true },
    });
  }

  // ---------- Staff side ----------

  async staffFeedback(actor: Actor) {
    const [recent, ratings] = await Promise.all([
      this.prisma.feedback.findMany({
        where: { organizationId: actor.orgId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          customer: { select: { name: true } },
        },
      }),
      this.prisma.feedback.findMany({
        where: { organizationId: actor.orgId },
        select: { rating: true },
      }),
    ]);
    const count = ratings.length;
    const avg = count ? ratings.reduce((sum, f) => sum + f.rating, 0) / count : null;
    return {
      average: avg ? Math.round(avg * 10) / 10 : null,
      count,
      recent,
    };
  }

  async setGoogleReviewUrl(actor: Actor, url: string | null) {
    await this.prisma.organization.update({
      where: { id: actor.orgId },
      data: { googleReviewUrl: url },
    });
    return { ok: true };
  }
}
