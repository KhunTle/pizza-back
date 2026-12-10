import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

export const ADMIN_COOKIE_NAME = 'pizza_admin_session';

@Injectable()
export class AuthService {
  constructor(private readonly config: ConfigService) {}

  private getAdminPin(): string {
    return this.config.get<string>('ADMIN_PIN', 'pizza2026');
  }

  private getSessionSecret(): string {
    return this.config.get<string>(
      'ADMIN_SESSION_SECRET',
      'change-me-pizza-session-secret',
    );
  }

  verifyPin(inputPin: string): boolean {
    const expected = Buffer.from(this.getAdminPin(), 'utf8');
    const actual = Buffer.from(inputPin, 'utf8');
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  }

  createSessionToken(): string {
    const payload = `admin:${Date.now()}`;
    const sig = createHmac('sha256', this.getSessionSecret())
      .update(payload)
      .digest('hex');
    return `${payload}.${sig}`;
  }

  verifySessionToken(token: string | undefined): boolean {
    if (!token) return false;
    const dotIndex = token.lastIndexOf('.');
    if (dotIndex <= 0) return false;

    const payload = token.slice(0, dotIndex);
    const sig = token.slice(dotIndex + 1);
    if (!payload.startsWith('admin:')) return false;

    const expectedSig = createHmac('sha256', this.getSessionSecret())
      .update(payload)
      .digest('hex');

    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(sigBuf, expectedBuf);
  }

  parseCookieFromHeader(
    cookieHeader: string | undefined,
    name: string,
  ): string | undefined {
    if (!cookieHeader) return undefined;
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
      const [rawKey, ...rest] = pair.trim().split('=');
      if (rawKey === name) {
        return decodeURIComponent(rest.join('='));
      }
    }
    return undefined;
  }
}
