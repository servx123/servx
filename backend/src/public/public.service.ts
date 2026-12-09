import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { fromNow, randomOtp, randomToken, sha256 } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { OtpRequestDto } from './dto/otp-request.dto';
import { OtpVerifyDto } from './dto/otp-verify.dto';

const OTP_TTL_MINUTES = 5;
const OTP_MAX_WRONG_ATTEMPTS = 5;
const OTP_REQUESTS_PER_WINDOW = 3;
const OTP_WINDOW_MINUTES = 10;
const TABLE_SESSION_MINUTES = 3 * 60;
const CUSTOMER_SESSION_MINUTES = 30 * 24 * 60;

// Treats 10-digit Indian numbers as +91 numbers. Other numbers are kept as entered.
function normalizeMobile(raw: string): string {
  const cleaned = raw.replace(/[\s-]/g, '');
  return cleaned.length === 10 ? `+91${cleaned}` : cleaned;
}

function brandingOf(org: {
  name: string;
  slug: string;
  brandColor: string;
  logoUrl: string | null;
  welcomeMessage: string | null;
}) {
  return {
    name: org.name,
    slug: org.slug,
    brandColor: org.brandColor,
    logoUrl: org.logoUrl,
    welcomeMessage: org.welcomeMessage,
  };
}

@Injectable()
export class PublicService {
  constructor(private readonly prisma: PrismaService) {}

  // The browser never tells us which table it is. We look the table up from the QR token.
  private async resolveQr(token: string) {
    const qr = await this.prisma.qrToken.findFirst({
      where: { tokenHash: sha256(token), revokedAt: null },
      include: { table: { include: { outlet: true, organization: true } } },
    });

    if (!qr) {
      throw new NotFoundException('This QR code is no longer valid. Please ask staff for a new one.');
    }
    return qr.table;
  }

  async getScanInfo(token: string) {
    const table = await this.resolveQr(token);
    return {
      restaurant: brandingOf(table.organization),
      outlet: { name: table.outlet.name },
      table: { name: table.name },
    };
  }

  async requestOtp(dto: OtpRequestDto) {
    const table = await this.resolveQr(dto.token);
    const mobile = normalizeMobile(dto.mobile);

    const windowStart = fromNow(-OTP_WINDOW_MINUTES);
    const recentRequests = await this.prisma.otpChallenge.count({
      where: { organizationId: table.organizationId, mobile, createdAt: { gte: windowStart } },
    });
    if (recentRequests >= OTP_REQUESTS_PER_WINDOW) {
      throw new HttpException(
        'Too many codes requested. Please wait a few minutes and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = randomOtp();
    await this.prisma.otpChallenge.create({
      data: {
        organizationId: table.organizationId,
        mobile,
        codeHash: sha256(code), consumedAt: null,
        expiresAt: fromNow(OTP_TTL_MINUTES),
      },
    });

    // DEV ONLY: the code is printed in the backend terminal instead of sent by SMS.
    // Replace this line with an SMS or WhatsApp provider before launch.
    console.log(`[DEV OTP] ${mobile} -> ${code} (valid ${OTP_TTL_MINUTES} min)`);

    return { sent: true, expiresInMinutes: OTP_TTL_MINUTES };
  }

  async verifyOtp(dto: OtpVerifyDto) {
    const table = await this.resolveQr(dto.token);
    const mobile = normalizeMobile(dto.mobile);
    const orgId = table.organizationId;

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        organizationId: orgId,
        mobile,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge) {
      throw new BadRequestException('This code has expired. Please request a new one.');
    }
    if (challenge.attempts >= OTP_MAX_WRONG_ATTEMPTS) {
      throw new HttpException(
        'Too many wrong attempts. Please request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (challenge.codeHash !== sha256(dto.code)) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('That code is not correct');
    }

    // A code works only once.
    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    let customer = await this.prisma.customer.findUnique({
      where: { organizationId_mobile: { organizationId: orgId, mobile } },
    });

    if (!customer) {
      if (!dto.name) {
        throw new BadRequestException('Please enter your name to register');
      }
      customer = await this.prisma.customer.create({
        data: {
          organizationId: orgId,
          mobile,
          name: dto.name,
          email: dto.email ?? null,
          marketingConsent: dto.marketingConsent ?? false,
        },
      });
      await this.prisma.customerConsent.create({
        data: {
          customerId: customer.id,
          purpose: 'marketing',
          granted: dto.marketingConsent ?? false,
        },
      });
    }

    const customerToken = randomToken();
    await this.prisma.customerSession.create({
      data: {
        customerId: customer.id,
        tokenHash: sha256(customerToken),
        expiresAt: fromNow(CUSTOMER_SESSION_MINUTES),
      },
    });

    const tableSession = await this.prisma.tableSession.create({
      data: {
        organizationId: orgId,
        outletId: table.outletId,
        tableId: table.id,
        customerId: customer.id,
        expiresAt: fromNow(TABLE_SESSION_MINUTES),
      },
    });

    return {
      customerToken,
      tableSessionId: tableSession.id,
      customer: { id: customer.id, name: customer.name },
      restaurant: brandingOf(table.organization),
      outlet: { name: table.outlet.name },
      table: { name: table.name },
    };
  }

  // A returning guest scans a table QR. Starts a fresh 3-hour table session for this table.
  async startTableSession(customerId: string, token: string) {
    const table = await this.resolveQr(token);
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { organizationId: true },
    });
    if (!customer || customer.organizationId !== table.organizationId) {
      throw new ForbiddenException('This table belongs to a different restaurant. Please verify your number again.');
    }

    const tableSession = await this.prisma.tableSession.create({
      data: {
        organizationId: table.organizationId,
        outletId: table.outletId,
        tableId: table.id,
        customerId,
        expiresAt: fromNow(TABLE_SESSION_MINUTES),
      },
    });

    return {
      tableSessionId: tableSession.id,
      restaurant: brandingOf(table.organization),
      outlet: { name: table.outlet.name },
      table: { name: table.name },
    };
  }

  async me(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        name: true,
        email: true,
        marketingConsent: true,
        organization: true,
      },
    });
    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const { organization, ...profile } = customer;
    return { customer: profile, restaurant: brandingOf(organization) };
  }
}
