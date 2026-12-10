import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ADMIN_COOKIE_NAME,
  AuthService,
  type SafeAdminUser,
} from './auth.service.js';

export interface AuthenticatedAdminRequest extends Request {
  adminUser?: SafeAdminUser;
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedAdminRequest>();
    const token =
      (req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined) ??
      this.authService.parseCookieFromHeader(
        req.headers.cookie,
        ADMIN_COOKIE_NAME,
      );

    const verified = this.authService.verifySessionToken(token);
    if (!verified) {
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบเจ้าของร้านก่อน');
    }

    const admin = await this.authService.findAdminById(verified.userId);
    if (!admin) {
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบเจ้าของร้านก่อน');
    }

    req.adminUser = admin;
    return true;
  }
}
