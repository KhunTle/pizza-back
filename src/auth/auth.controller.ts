import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_MAX_AGE_MS,
  AuthService,
} from './auth.service.js';

const adminLoginSchema = z.object({
  username: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ใช้').max(150),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน').max(100),
});

type AdminLoginDto = z.infer<typeof adminLoginSchema>;

@Controller('admin')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body(new ZodValidationPipe(adminLoginSchema)) body: AdminLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const admin = await this.authService.loginAdmin(
      body.username,
      body.password,
    );

    const token = this.authService.createSessionToken(admin.id);
    res.cookie(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: ADMIN_SESSION_MAX_AGE_MS,
      path: '/',
    });

    return { authenticated: true, admin };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
    return { authenticated: false, admin: null };
  }

  @Get('me')
  async me(@Req() req: Request) {
    const token =
      (req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined) ??
      this.authService.parseCookieFromHeader(
        req.headers.cookie,
        ADMIN_COOKIE_NAME,
      );

    const verified = this.authService.verifySessionToken(token);
    if (!verified) {
      return { authenticated: false, admin: null };
    }

    const admin = await this.authService.findAdminById(verified.userId);
    if (!admin) {
      return { authenticated: false, admin: null };
    }

    return { authenticated: true, admin };
  }
}
