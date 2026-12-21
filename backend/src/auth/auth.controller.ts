import { Body, Controller, Get, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { clearSessionCookie, setSessionCookie } from './cookie.util';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

type RequestLike = {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
};

// Behind Render's proxy the first forwarded address is the real visitor.
function clientIp(req: RequestLike): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return first?.split(',')[0].trim() || req.ip || 'unknown';
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // The token goes into an HTTP-only cookie. The response body carries only the user.
  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { accessToken, user } = await this.auth.login(dto.login, dto.password, dto.businessCode);
    setSessionCookie(res, accessToken);
    return { user };
  }

  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: RequestLike,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, user } = await this.auth.register(dto, clientIp(req));
    setSessionCookie(res, accessToken);
    return { user };
  }

  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    clearSessionCookie(res);
    return { ok: true };
  }

  // Signed-in users change their own name or password here.
  @Patch('account')
  @UseGuards(JwtAuthGuard)
  updateAccount(@Req() req: { user: { sub: string } }, @Body() dto: UpdateAccountDto) {
    return this.auth.updateAccount(req.user.sub, dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() req: { user: unknown }) {
    return req.user;
  }
}
