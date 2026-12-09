import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { sha256 } from '../common/crypto.util';
import { PrismaService } from '../prisma/prisma.service';

// Checks the guest's session token (separate from staff tokens).
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Please verify your mobile number to continue');
    }

    const session = await this.prisma.customerSession.findFirst({
      where: {
        tokenHash: sha256(header.slice(7)),
        expiresAt: { gt: new Date() },
      },
    });

    if (!session) {
      throw new UnauthorizedException('Your session has expired. Please verify again.');
    }

    request.customer = { customerId: session.customerId };
    return true;
  }
}
