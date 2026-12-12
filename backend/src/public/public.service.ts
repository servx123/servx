import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { fromNow, randomToken, sha256 } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { CheckinDto } from './dto/checkin.dto';

const TABLE_SESSION_MINUTES = 3 * 60;
const CUSTOMER_SESSION_MINUTES = 30 * 24 * 60;

// Accepts "+91 98765 43210", "9876543210" (treated as +91) or "919876543210".
// Returns null when the value cannot be a phone number.
function normalizePhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s()-]/g, '');
  const withCode = cleaned.startsWith('+')
    ? cleaned
    : cleaned.length === 10
      ? `+91${cleaned}`
      : `+${cleaned}`;
  return /^\+[1-9][0-9]{7,14}$/.test(withCode) ? withCode : null;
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
    if (qr.table.organization.isPaused) {
      throw new ForbiddenException('This restaurant is not taking orders right now. Please ask staff for help.');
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

  // Guest check-in with first name and phone number.
  // A phone number is not verified yet. Phone verification (OTP) comes in a later phase.
  async checkin(dto: CheckinDto) {
    const table = await this.resolveQr(dto.token);
    const mobile = normalizePhone(dto.phone);
    if (!mobile) {
      throw new BadRequestException('Enter a valid phone number with country code, for example +91 98765 43210');
    }

    const firstName = dto.firstName.trim();
    if (firstName.length < 2) {
      throw new BadRequestException('Please enter your first name');
    }

    const orgId = table.organizationId;
    let customer = await this.prisma.customer.findUnique({
      where: { organizationId_mobile: { organizationId: orgId, mobile } },
    });

    if (!customer) {
      customer = await this.prisma.customer.create({
        data: {
          organizationId: orgId,
          mobile,
          name: firstName,
          marketingConsent: false,
        },
      });
      await this.prisma.customerConsent.create({
        data: {
          customerId: customer.id,
          purpose: 'marketing',
          granted: false,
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
      throw new ForbiddenException('This table belongs to a different restaurant. Please check in again.');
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
