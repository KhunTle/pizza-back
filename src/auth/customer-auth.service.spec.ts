import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { vi } from 'vitest';
import type { User } from '../users/entities/user.entity.js';
import {
  CUSTOMER_SESSION_MAX_AGE_MS,
  CustomerAuthService,
} from './customer-auth.service.js';

describe('CustomerAuthService', () => {
  let service: CustomerAuthService;
  let storedUsers: Map<string, User>;

  beforeEach(() => {
    storedUsers = new Map<string, User>();

    const mockRepo = {
      findOne: vi.fn(async ({ where }: { where: Partial<User> }) => {
        for (const u of storedUsers.values()) {
          if (where.email && u.email === where.email) return u;
          if (where.id && u.id === where.id) return u;
        }
        return null;
      }),
      create: vi.fn((data: Partial<User>) => ({
        id: 'user-uuid-1',
        avatarUrl: null,
        googleId: null,
        defaultAddress: null,
        phone: null,
        role: 'CUSTOMER',
        authProvider: 'LOCAL',
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })),
      save: vi.fn(async (user: User) => {
        storedUsers.set(user.id, user);
        return user;
      }),
      createQueryBuilder: vi.fn(() => {
        let emailFilter = '';
        const qb = {
          addSelect: vi.fn().mockReturnThis(),
          where: vi.fn((_clause: string, params: { email: string }) => {
            emailFilter = params.email;
            return qb;
          }),
          getOne: vi.fn(async () => {
            for (const u of storedUsers.values()) {
              if (u.email === emailFilter) return u;
            }
            return null;
          }),
        };
        return qb;
      }),
    } as unknown as Repository<User>;

    const mockConfig = {
      get: vi.fn((key: string, fallback?: string) => {
        if (key === 'CUSTOMER_SESSION_SECRET') return 'test-customer-secret';
        return fallback;
      }),
    } as unknown as ConfigService;

    service = new CustomerAuthService(mockRepo, mockConfig);
  });

  it('registers a new customer with bcrypt password hash and never returns passwordHash', async () => {
    const result = await service.register({
      name: 'สมชาย ใจดี',
      email: 'Somchai@Example.com ',
      password: 'secret123',
      phone: '0812345678',
    });

    expect(result).toEqual({
      id: 'user-uuid-1',
      email: 'somchai@example.com',
      name: 'สมชาย ใจดี',
      phone: '0812345678',
      defaultAddress: null,
      role: 'CUSTOMER',
    });
    expect('passwordHash' in result).toBe(false);

    const saved = storedUsers.get('user-uuid-1');
    expect(saved?.passwordHash).toBeTruthy();
    expect(saved?.passwordHash).not.toBe('secret123');
    expect(saved?.passwordHash?.startsWith('$2')).toBe(true);
  });

  it('throws ConflictException when registering a duplicate email', async () => {
    await service.register({
      name: 'User One',
      email: 'dup@example.com',
      password: 'password1',
    });

    await expect(
      service.register({
        name: 'User Two',
        email: 'DUP@example.com',
        password: 'password2',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('logs in with correct password and rejects wrong password', async () => {
    await service.register({
      name: 'Test User',
      email: 'login@example.com',
      password: 'correct-password',
    });

    const loggedIn = await service.login({
      email: 'LOGIN@example.com',
      password: 'correct-password',
    });
    expect(loggedIn.email).toBe('login@example.com');
    expect('passwordHash' in loggedIn).toBe(false);

    await expect(
      service.login({
        email: 'login@example.com',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('creates and verifies signed session tokens and rejects tampered or expired tokens', () => {
    const now = 1_700_000_000_000;
    const token = service.createSessionToken('user-uuid-1', now);

    expect(service.verifySessionToken(token, now + 1000)).toEqual({
      userId: 'user-uuid-1',
    });

    // Tampered signature
    expect(service.verifySessionToken(`${token}a`, now + 1000)).toBeNull();

    // Expired token
    expect(
      service.verifySessionToken(token, now + CUSTOMER_SESSION_MAX_AGE_MS + 1),
    ).toBeNull();
  });
});
