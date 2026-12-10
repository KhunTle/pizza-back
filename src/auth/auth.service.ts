import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Repository } from 'typeorm';
import { User, type UserRole } from '../users/entities/user.entity.js';

export const ADMIN_COOKIE_NAME = 'pizza_admin_session';
export const ADMIN_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface SafeAdminUser {
  id: string;
  username: string | null;
  email: string;
  name: string;
  role: UserRole;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly config: ConfigService,
  ) {}

  private getSessionSecret(): string {
    return this.config.get<string>(
      'ADMIN_SESSION_SECRET',
      'change-me-pizza-session-secret',
    );
  }

  toSafeAdmin(user: User): SafeAdminUser {
    return {
      id: user.id,
      username: user.username ?? null,
      email: user.email,
      name: user.name,
      role: user.role,
    };
  }

  async loginAdmin(
    identifier: string,
    password: string,
  ): Promise<SafeAdminUser> {
    const normalized = identifier.trim().toLowerCase();

    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.role = :role', { role: 'ADMIN' })
      .andWhere(
        '(LOWER(user.username) = :identifier OR LOWER(user.email) = :identifier)',
        { identifier: normalized },
      )
      .getOne();

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    const matched = await bcrypt.compare(password, user.passwordHash);
    if (!matched) {
      throw new UnauthorizedException('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    return this.toSafeAdmin(user);
  }

  async findAdminById(userId: string): Promise<SafeAdminUser | null> {
    const user = await this.userRepo.findOne({
      where: { id: userId, role: 'ADMIN' },
    });
    return user ? this.toSafeAdmin(user) : null;
  }

  createSessionToken(userId: string, nowMs = Date.now()): string {
    const expiresAt = nowMs + ADMIN_SESSION_MAX_AGE_MS;
    const payload = `admin:${userId}:${expiresAt}`;
    const sig = createHmac('sha256', this.getSessionSecret())
      .update(payload)
      .digest('hex');
    return `${payload}.${sig}`;
  }

  verifySessionToken(
    token: string | undefined,
    nowMs = Date.now(),
  ): { userId: string } | null {
    if (!token) return null;
    const dotIndex = token.lastIndexOf('.');
    if (dotIndex <= 0) return null;

    const payload = token.slice(0, dotIndex);
    const sig = token.slice(dotIndex + 1);
    const parts = payload.split(':');
    if (parts.length !== 3 || parts[0] !== 'admin') {
      return null;
    }

    const [, userId, expiresAtRaw] = parts;
    const expiresAt = Number(expiresAtRaw);
    if (!userId || !Number.isFinite(expiresAt) || expiresAt <= nowMs) {
      return null;
    }

    const expectedSig = createHmac('sha256', this.getSessionSecret())
      .update(payload)
      .digest('hex');

    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!timingSafeEqual(sigBuf, expectedBuf)) return null;

    return { userId };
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
