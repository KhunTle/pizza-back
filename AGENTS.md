# AGENTS.md — Backend (NestJS + PostgreSQL)

> **สำคัญ:** อ่าน [`../AGENTS.md`](../AGENTS.md) (Root) ควบคู่กับไฟล์นี้ก่อนเริ่มทำงานทุกครั้ง

---

## 1. กฎการทำงานฝั่ง Backend

1. **ห้ามแก้ข้าม Module / Flow (Strict Scope Isolation)**
   - แยกโค้ดตาม Feature Module ของ NestJS (เช่น `pizzas/`, `orders/`, `auth/`)
   - แก้ไขเฉพาะ Module, Controller, Service, Entity, หรือ DTO ที่เกี่ยวข้องกับ Flow ที่ได้รับมอบหมายเท่านั้น ห้ามไปแก้ Logic ของ Module อื่นที่ไม่เกี่ยวข้อง
   - หากจำเป็นต้องแก้ Entity หรือ API Response ที่ Module อื่นหรือ Frontend ใช้งานอยู่ ต้องแจ้งผู้ใช้ก่อนเสมอ
2. **อ่านก่อนทำเสมอ**
   - ก่อนเพิ่มแพ็กเกจใหม่หรือเขียน Logic ใหม่ ให้ตรวจสอบ `AGENTS.md`, `package.json`, และ Module ที่มีอยู่ก่อนทุกครั้ง
3. **ห้ามทำลายข้อมูลฐานข้อมูล**
   - ห้ามรันคำสั่งลบตาราง (`DROP TABLE`), ล้างข้อมูล (`TRUNCATE`), หรือแก้ไข Schema ที่ทำให้ข้อมูลจริงสูญหายโดยไม่ได้รับอนุญาตจากผู้ใช้

---

## 2. กฎความปลอดภัยฝั่ง Backend & Database (Backend Security)

1. **ห้ามเชื่อราคาและสิทธิ์จาก Client (Server-Side Truth):**
   - การสร้างออเดอร์ต้องดึงราคาสินค้าจากตารางใน PostgreSQL มาคำนวณใหม่ที่ฝั่ง Backend เสมอ ห้ามใช้ `price` หรือ `total` ที่ส่งมาจาก Request Body
   - ตรวจสอบความเป็นเจ้าของข้อมูล (ป้องกัน IDOR) ก่อนให้ดูหรือแก้ไขออเดอร์
2. **Validate Input ทุกจุด (No Raw Body to DB):**
   - ทุก `@Body()`, `@Param()`, `@Query()` ต้องผ่าน Validation Schema / DTO ที่กำหนดฟิลด์ชัดเจน (Whitelist) ห้ามนำ Request Body โยนเข้า `repository.save()` ตรงๆ (ป้องกัน Mass Assignment)
3. **ป้องกัน SQL Injection:**
   - ใช้ TypeORM Repository หรือ QueryBuilder แบบ Parameterized Query เท่านั้น ห้ามต่อ String ตัวแปรลงในคำสั่ง SQL ตรงๆ
4. **Authentication, Authorization & Rate Limiting:**
   - แยก Public Route กับ Protected/Admin Route ชัดเจนด้วย Guard
   - รหัสผ่านต้อง Hash ด้วย `bcrypt` หรือ `argon2` เท่านั้น และห้ามคืนค่า `password` / `passwordHash` กลับใน API Response
   - ใช้ `@nestjs/throttler` สำหรับกันยิง Request ถี่ๆ บน Endpoint สำคัญ (เช่น Login, สร้างออเดอร์)
5. **Secrets & Environment:**
   - อ่านค่าความลับทั้งหมดจาก `.env` ผ่าน `ConfigService` เท่านั้น ห้าม hardcode ในโค้ด
   - ตั้งค่า CORS ให้รับเฉพาะ `FRONTEND_URL` ที่กำหนดใน `.env`
   - ใน Production (`NODE_ENV=production`) ห้ามเปิด `synchronize: true` ใน TypeORM ให้ใช้ Migration แทน

---

## 3. บันทึก Modules & API Flows (อัปเดตเมื่อสร้างแต่ละ Module)

- `src/main.ts` — Bootstrap แอป, ตั้งค่า CORS และฟังที่พอร์ต `4000` (ผ่าน `PORT`)
- `src/app.module.ts` — Root Module ที่ตั้งค่า `ConfigModule` และ `TypeOrmModule` (PostgreSQL)

### รายการ Modules / Flows
- [x] **Health Check** (`GET /health/db`) — ตรวจสอบการเชื่อมต่อ PostgreSQL (`pizza_shop`) ใน `AppController` / `AppService`
- [x] **Users Entity** (`users` table) — รองรับทั้ง Email/Password (`password_hash` แบบ bcrypt `select: false`) และโครงสร้างสำหรับ Google Login (`google_id`, `role`, `auth_provider`)
- [x] **Auth Module** — แยก 2 ระบบอย่างชัดเจน:
  - **Admin Auth** (`POST /admin/login`, `POST /admin/logout`, `GET /admin/me`) — ตรวจสอบบัญชีแอดมินจริงในตาราง `users` (`role = 'ADMIN'`, Username/Email + Password แบบ bcrypt, ไม่มี Endpoint สมัครแอดมิน — สร้างผ่านสคริปต์ `npm.cmd run seed:admin` เท่านั้น) ออก HttpOnly Cookie (`pizza_admin_session`) + `AdminGuard`
  - **Customer Auth** (`POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`) — สมัคร/เข้าสู่ระบบด้วย Email/Password (bcrypt + Rate Limiting) ออก HttpOnly Cookie (`pizza_customer_session`) + `CustomerGuard`
- [x] **Shop Module** (`GET /shop/status`, `PATCH /admin/shop/status`) — จัดการสถานะเปิด/ปิดร้าน และราคาพื้นฐาน (`180` / เพิ่มชีส `20`)
- [x] **Uploads Module** (`POST /admin/upload`, static `/uploads/*`) — อัปโหลดรูปภาพสินค้า (JPG/PNG/WEBP ไม่เกิน 5MB)
- [x] **Pizzas Module** (`GET /pizzas`, `POST/PATCH/DELETE /admin/pizzas`, `PATCH /admin/pizzas/:id/availability`) — จัดการเมนูและเปิด/ปิดสินค้า (Soft Delete + Real-time `menu:updated`)
- [x] **Orders Module** (`POST /orders` [CustomerGuard], `GET /orders/my` [CustomerGuard], `GET /orders/:orderCode`, `GET /admin/orders`, `PATCH /admin/orders/:id/status`) — บังคับลูกค้าล็อกอินก่อนสั่งซื้อ + ผูก `userId` + ดูประวัติออเดอร์เฉพาะของตัวเอง (กัน IDOR) + คำนวณราคาจาก DB เสมอ + Snapshot รายการ + Real-time `order:created` / `order:status_updated`
- [x] **Realtime Gateway** (`src/realtime/realtime.gateway.ts`) — Socket.IO แยกห้อง `admin` (ตรวจ Cookie) และ `order:{orderCode}`

---

## 4. ข้อกำหนดทางเทคนิคของ NestJS v12 ในโปรเจกต์นี้

This app's version of NestJS (v12) is newer than legacy templates. Check https://docs.nestjs.com/llms.txt for up-to-date docs when needed.

- **ESM Only:** โปรเจกต์นี้ใช้ `"type": "module"` — การ import ไฟล์ภายในต้องลงท้ายด้วย `.js` (เช่น `import { AppModule } from './app.module.js'`), ไม่มี `__dirname` (ใช้ `import.meta.dirname` แทน)
- **Testing:** ใช้ **Vitest** (`npm.cmd test`, `npm.cmd run test:e2e`) — ใช้ `vi.fn()` แทน `jest.fn()`
- **Validation:** รองรับ `StandardSchemaValidationPipe` (Zod, Valibot, ArkType) หรือ `ValidationPipe` (`class-validator`)
- **First-party Packages:** ควรเช็กแพ็กเกจทางการของ NestJS ก่อนลงไลบรารีอื่น เช่น `@nestjs/typeorm`, `@nestjs/config`, `@nestjs/throttler`, `@nestjs/swagger`
- **Build Check:** หลังแก้ไขโค้ดควรรัน `npm.cmd run build` เพื่อตรวจสอบ TypeScript ให้ผ่านเสมอ
