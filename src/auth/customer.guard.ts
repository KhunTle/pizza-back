import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import {
  CUSTOMER_COOKIE_NAME,
  CustomerAuthService,
  type SafeCustomerUser,
} from './customer-auth.service.js';

export interface AuthenticatedCustomerRequest extends Request {
  customerUser?: SafeCustomerUser;
}

@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(
    private readonly customerAuthService: CustomerAuthService,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<AuthenticatedCustomerRequest>();

    const token =
      (req.cookies?.[CUSTOMER_COOKIE_NAME] as string | undefined) ??
      this.authService.parseCookieFromHeader(
        req.headers.cookie,
        CUSTOMER_COOKIE_NAME,
      );

    const verified = this.customerAuthService.verifySessionToken(token);
    if (!verified) {
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบก่อนสั่งซื้อ');
    }

    const user = await this.customerAuthService.findUserById(verified.userId);
    if (!user) {
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบก่อนสั่งซื้อ');
    }

    req.customerUser = user;
    return true;
  }
}
