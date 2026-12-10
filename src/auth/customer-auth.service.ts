import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Repository } from 'typeorm';
import { User, type UserRole } from '../users/entities/user.entity.js';

export const CUSTOMER_COOKIE_NAME = 'pizza_customer_session';
export const CUSTOMER_SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface SafeCustomerUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  defaultAddress: string | null;
  role: UserRole;
}

export interface RegisterCustomerInput {
  name: string;
  email: string;
  password: string;
  phone?: string | null;
}

export interface LoginCustomerInput {
  email: string;
  password: string;
}

@Injectable()
export class CustomerAuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly config: ConfigService,
  ) {}

  private getSessionSecret(): string {
    return (
      this.config.get<string>('CUSTOMER_SESSION_SECRET') ||
      this.config.get<string>(
        'ADMIN_SESSION_SECRET',
        'change-me-pizza-session-secret',
      )
    );
  }

  toSafeUser(user: User): SafeCustomerUser {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone ?? null,
      defaultAddress: user.defaultAddress ?? null,
      role: user.role,
    };
  }

  async register(input: RegisterCustomerInput): Promise<SafeCustomerUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.userRepo.findOne({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw new ConflictException('อีเมลนี้ถูกใช้งานแล้ว กรุณาใช้อีเมลอื่นหรือเข้าสู่ระบบ');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const trimmedPhone = input.phone?.trim() || null;

    const user = this.userRepo.create({
      email: normalizedEmail,
      name: input.name.trim(),
      passwordHash,
      phone: trimmedPhone,
      role: 'CUSTOMER',
      authProvider: 'LOCAL',
    });

    const saved = await this.userRepo.save(user);
    return this.toSafeUser(saved);
  }

  async login(input: LoginCustomerInput): Promise<SafeCustomerUser> {
    const normalizedEmail = input.email.trim().toLowerCase();

    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: normalizedEmail })
      .getOne();

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    }

    const matched = await bcrypt.compare(input.password, user.passwordHash);
    if (!matched) {
      throw new UnauthorizedException('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    }

    return this.toSafeUser(user);
  }

  async findUserById(userId: string): Promise<SafeCustomerUser | null> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    return user ? this.toSafeUser(user) : null;
  }

  createSessionToken(userId: string, nowMs = Date.now()): string {
    const expiresAt = nowMs + CUSTOMER_SESSION_MAX_AGE_MS;
    const payload = `customer:${userId}:${expiresAt}`;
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
    if (parts.length !== 3 || parts[0] !== 'customer') {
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
}
