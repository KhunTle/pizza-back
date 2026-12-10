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
import { AuthService } from './auth.service.js';
import {
  CUSTOMER_COOKIE_NAME,
  CUSTOMER_SESSION_MAX_AGE_MS,
  CustomerAuthService,
} from './customer-auth.service.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'กรุณากรอกชื่อ-นามสกุล').max(150),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(255),
  password: z
    .string()
    .min(6, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร')
    .max(100, 'รหัสผ่านยาวเกินกำหนด'),
  phone: z
    .string()
    .trim()
    .min(8, 'กรุณากรอกเบอร์โทรศัพท์อย่างน้อย 8 หลัก')
    .max(30)
    .optional()
    .or(z.literal('')),
});

const loginSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(255),
  password: z.string().min(1, 'กรุณากรอกรหัสผ่าน').max(100),
});

type RegisterDto = z.infer<typeof registerSchema>;
type LoginDto = z.infer<typeof loginSchema>;

@Controller('auth')
export class CustomerAuthController {
  constructor(
    private readonly customerAuthService: CustomerAuthService,
    private readonly authService: AuthService,
  ) {}

  private setSessionCookie(res: Response, userId: string): void {
    const token = this.customerAuthService.createSessionToken(userId);
    res.cookie(CUSTOMER_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: CUSTOMER_SESSION_MAX_AGE_MS,
      path: '/',
    });
  }

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.customerAuthService.register({
      name: body.name,
      email: body.email,
      password: body.password,
      phone: body.phone || null,
    });

    this.setSessionCookie(res, user.id);
    return { authenticated: true, user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.customerAuthService.login(body);
    this.setSessionCookie(res, user.id);
    return { authenticated: true, user };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(CUSTOMER_COOKIE_NAME, { path: '/' });
    return { authenticated: false, user: null };
  }

  @Get('me')
  async me(@Req() req: Request) {
    const token =
      (req.cookies?.[CUSTOMER_COOKIE_NAME] as string | undefined) ??
      this.authService.parseCookieFromHeader(
        req.headers.cookie,
        CUSTOMER_COOKIE_NAME,
      );

    const verified = this.customerAuthService.verifySessionToken(token);
    if (!verified) {
      return { authenticated: false, user: null };
    }

    const user = await this.customerAuthService.findUserById(verified.userId);
    if (!user) {
      return { authenticated: false, user: null };
    }

    return { authenticated: true, user };
  }
}
