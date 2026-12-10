import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ADMIN_COOKIE_NAME, AuthService } from './auth.service.js';

const loginSchema = z.object({
  pin: z.string().min(1, 'กรุณากรอกรหัสผ่านร้าน'),
});

type LoginDto = z.infer<typeof loginSchema>;

@Controller('admin')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!this.authService.verifyPin(body.pin)) {
      throw new UnauthorizedException('รหัสผ่านร้านไม่ถูกต้อง');
    }

    const token = this.authService.createSessionToken();
    res.cookie(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });

    return { authenticated: true };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
    return { authenticated: false };
  }

  @Get('me')
  me(@Req() req: Request) {
    const token =
      (req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined) ??
      this.authService.parseCookieFromHeader(
        req.headers.cookie,
        ADMIN_COOKIE_NAME,
      );
    return { authenticated: this.authService.verifySessionToken(token) };
  }
}
