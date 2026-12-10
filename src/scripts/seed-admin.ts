import 'reflect-metadata';
import bcrypt from 'bcryptjs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { OrderItem } from '../orders/entities/order-item.entity.js';
import { Order } from '../orders/entities/order.entity.js';
import { Pizza } from '../pizzas/entities/pizza.entity.js';
import { User } from '../users/entities/user.entity.js';

const envPath = resolve(process.cwd(), '.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const adminUsername = process.env.ADMIN_USERNAME?.trim();
const adminPassword = process.env.ADMIN_PASSWORD;
const adminEmail =
  process.env.ADMIN_EMAIL?.trim().toLowerCase() || 'admin@pizzahouse.local';
const adminName = process.env.ADMIN_NAME?.trim() || adminUsername || 'Admin';

if (!adminUsername || !adminPassword) {
  console.error(
    'กรุณาระบุ ADMIN_USERNAME และ ADMIN_PASSWORD ผ่าน Environment Variables หรือไฟล์ .env',
  );
  process.exit(1);
}

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER ?? 'pizza_user',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME ?? 'pizza_shop',
  entities: [User, Order, OrderItem, Pizza],
  synchronize: process.env.NODE_ENV !== 'production',
});

async function seedAdmin() {
  await dataSource.initialize();
  try {
    const userRepo = dataSource.getRepository(User);
    const passwordHash = await bcrypt.hash(adminPassword!, 10);

    const existing = await userRepo
      .createQueryBuilder('user')
      .where('LOWER(user.username) = LOWER(:username)', {
        username: adminUsername,
      })
      .orWhere('LOWER(user.email) = LOWER(:email)', { email: adminEmail })
      .getOne();

    if (existing) {
      existing.username = adminUsername!;
      existing.email = adminEmail;
      existing.name = adminName;
      existing.role = 'ADMIN';
      existing.authProvider = 'LOCAL';
      existing.passwordHash = passwordHash;
      await userRepo.save(existing);
      console.log(`อัปเดตบัญชีแอดมิน "${existing.username}" เรียบร้อยแล้ว`);
    } else {
      const created = userRepo.create({
        username: adminUsername!,
        email: adminEmail,
        name: adminName,
        role: 'ADMIN',
        authProvider: 'LOCAL',
        passwordHash,
      });
      await userRepo.save(created);
      console.log(`สร้างบัญชีแอดมิน "${created.username}" เรียบร้อยแล้ว`);
    }
  } finally {
    await dataSource.destroy();
  }
}

await seedAdmin();
