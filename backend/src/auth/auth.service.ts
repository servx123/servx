import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { StaffRole, StaffUser } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { ensureStaffCode, generateUniqueStaffCode } from '../common/staff-code.util';

// After this many failed sign-ins for one email, that email is locked for a while.
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

// New restaurant sign-ups allowed per network address per hour.
const SIGNUP_MAX_PER_HOUR = 5;
const HOUR_MS = 60 * 60_000;

type AttemptState = { failures: number; lockedUntil: number };
const attempts = new Map<string, AttemptState>();
const signups = new Map<string, number[]>();

function normalise(email: string) {
  return email.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(identifier: string, password: string, businessCode?: string) {
    const key = normalise(identifier);
    // Lock out per business, so one restaurant's failures don't block another's.
    const lockKey = businessCode ? `${businessCode.trim().toUpperCase()}:${key}` : key;
    const state = attempts.get(lockKey);
    if (state && state.lockedUntil > Date.now()) {
      throw new HttpException(
        `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Staff sign in with their username and the business code, so the search stays inside one business.
    // Owners sign in with the email they signed up with and need no code.
    let user: StaffUser | null = null;
    if (businessCode) {
      const org = await this.prisma.organization.findFirst({
        where: { staffCode: businessCode.trim().toUpperCase() },
        select: { id: true },
      });
      console.log('[login-debug] business code matched an organization:', !!org);
      if (org) {
        user = await this.prisma.staffUser.findFirst({
          where: {
            organizationId: org.id,
            OR: [{ username: key }, { email: { in: [key, identifier.trim()] } }],
          },
        });
      }
    } else {
      user = await this.prisma.staffUser.findFirst({
        where: { email: { in: [key, identifier.trim()] } },
      });
    }

    console.log('[login-debug] account found:', !!user, 'active:', user?.isActive ?? null, 'role:', user?.role ?? null);
    // Same error for unknown email, wrong password or inactive account,
    // so the response doesn't reveal which accounts exist.
    if (!user || !user.isActive) {
      this.recordFailure(lockKey);
      throw new UnauthorizedException('Invalid username or password');
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    console.log('[login-debug] password matches:', passwordMatches);
    if (!passwordMatches) {
      this.recordFailure(lockKey);
      throw new UnauthorizedException('Invalid username or password');
    }

    attempts.delete(lockKey);
    if (user.role === 'OWNER') await ensureStaffCode(this.prisma, user.organizationId);

    if (user.role !== 'OWNER') {
      const org = await this.prisma.organization.findUnique({
        where: { id: user.organizationId },
        select: { isPaused: true },
      });
      if (org?.isPaused) {
        throw new ForbiddenException('This restaurant is paused right now. Ask the owner to resume it.');
      }
    }

    return this.issueSession(user);
  }

  // Self sign-up: creates a restaurant, its main outlet and the owner login in one step.
  async register(dto: RegisterDto, ip: string) {
    this.checkSignupLimit(ip);

    const email = normalise(dto.email);
    const taken = await this.prisma.staffUser.findFirst({
      where: { OR: [{ username: email }, { email: { in: [email, dto.email.trim()] } }] },
    });
    if (taken) {
      throw new ConflictException('An account with this email already exists. Sign in instead.');
    }

    const restaurantName = dto.restaurantName.trim();
    const organization = await this.prisma.organization.create({
      data: {
        name: restaurantName,
        slug: await this.uniqueSlug(restaurantName),
        staffCode: await generateUniqueStaffCode(this.prisma),
        outlets: { create: { name: 'Main outlet' } },
        staff: {
          create: {
            name: dto.name.trim(),
            username: email,
            email,
            passwordHash: await bcrypt.hash(dto.password, 10),
            role: StaffRole.OWNER,
          },
        },
      },
      include: { staff: true },
    });

    return this.issueSession(organization.staff[0]);
  }

  // Updates the signed-in user's own name and, if asked, their password.
  async updateAccount(userId: string, dto: UpdateAccountDto) {
    const user = await this.prisma.staffUser.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Your session has ended. Please sign in again.');
    }

    const data: { name?: string; passwordHash?: string } = {};
    if (dto.name !== undefined) data.name = dto.name.trim();

    if (dto.newPassword !== undefined) {
      const ok = await bcrypt.compare(dto.currentPassword ?? '', user.passwordHash);
      if (!ok) {
        throw new UnauthorizedException('Current password is incorrect');
      }
      data.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    }

    const updated = await this.prisma.staffUser.update({
      where: { id: userId },
      data,
      select: { id: true, name: true, email: true, username: true, role: true, outletId: true },
    });
    return { user: updated };
  }

  private async issueSession(user: StaffUser) {
    // outletId is included so the server can limit outlet-level staff to their own outlet.
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      orgId: user.organizationId,
      outletId: user.outletId ?? null,
      role: user.role,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
        outletId: user.outletId ?? null,
      },
    };
  }

  private async uniqueSlug(name: string) {
    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'restaurant';

    for (let i = 0; i < 5; i++) {
      const slug = `${base}-${randomBytes(3).toString('hex')}`;
      const taken = await this.prisma.organization.findUnique({ where: { slug } });
      if (!taken) return slug;
    }
    throw new ConflictException('Could not create the restaurant. Please try again.');
  }

  private checkSignupLimit(ip: string) {
    const now = Date.now();
    const recent = (signups.get(ip) ?? []).filter((t) => now - t < HOUR_MS);
    if (recent.length >= SIGNUP_MAX_PER_HOUR) {
      throw new HttpException(
        'Too many sign-ups from this network. Try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    signups.set(ip, recent);
  }

  private recordFailure(key: string) {
    const current = attempts.get(key) ?? { failures: 0, lockedUntil: 0 };
    const failures = current.failures + 1;
    if (failures >= MAX_FAILED_ATTEMPTS) {
      attempts.set(key, { failures: 0, lockedUntil: Date.now() + LOCK_MINUTES * 60_000 });
    } else {
      attempts.set(key, { failures, lockedUntil: 0 });
    }
  }
}
