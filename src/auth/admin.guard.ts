import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { ADMIN_COOKIE_NAME, AuthService } from './auth.service.js';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const token =
      (req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined) ??
      this.authService.parseCookieFromHeader(
        req.headers.cookie,
        ADMIN_COOKIE_NAME,
      );

    if (!this.authService.verifySessionToken(token)) {
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบเจ้าของร้านก่อน');
    }
    return true;
  }
}
