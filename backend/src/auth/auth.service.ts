import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

// After this many failed sign-ins for one email, that email is locked for a while.
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

type AttemptState = { failures: number; lockedUntil: number };
const attempts = new Map<string, AttemptState>();

function normalise(email: string) {
  return email.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string) {
    const key = normalise(email);
    const state = attempts.get(key);
    if (state && state.lockedUntil > Date.now()) {
      throw new HttpException(
        `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.staffUser.findUnique({ where: { email } });

    // Same error for unknown email, wrong password or inactive account,
    // so the response doesn't reveal which accounts exist.
    if (!user || !user.isActive) {
      this.recordFailure(key);
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      this.recordFailure(key);
      throw new UnauthorizedException('Invalid email or password');
    }

    attempts.delete(key);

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
