import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SESSION_COOKIE } from './cookie.util';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token: string | undefined = request.cookies?.[SESSION_COOKIE];

    if (!token) {
      throw new UnauthorizedException('Missing access token');
    }

    // The browser sends the cookie automatically, even for requests another site triggers.
    // Changes must therefore also carry a header that a cross-site form cannot add.
    if (!SAFE_METHODS.includes(request.method) && request.headers['x-requested-with'] !== 'servx') {
      throw new ForbiddenException('Missing request header');
    }

    try {
      // The token was signed by our server, so its claims (orgId, role) can be trusted.
      request.user = await this.jwt.verifyAsync(token);
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
