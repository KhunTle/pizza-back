import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard.js';
import {
  type AuthenticatedCustomerRequest,
  CustomerGuard,
} from '../auth/customer.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import type { OrderStatus } from './entities/order.entity.js';
import { OrdersService } from './orders.service.js';

const createOrderSchema = z.object({
  customerName: z.string().trim().min(1, 'กรุณากรอกชื่อผู้สั่ง').max(120),
  customerPhone: z.string().trim().min(8, 'กรุณากรอกเบอร์โทรศัพท์').max(30),
  deliveryType: z.enum(['PICKUP', 'DELIVERY']),
  deliveryAddress: z.string().trim().max(500).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        pizzaId: z.coerce.number().int().positive(),
        crustType: z.enum(['SOFT', 'CRISPY']),
        extraCheese: z.boolean().default(false),
        quantity: z.coerce.number().int().min(1).max(50),
        itemNote: z.string().trim().max(200).nullable().optional(),
      }),
    )
    .min(1, 'กรุณาเลือกพิซซ่าอย่างน้อย 1 รายการ'),
});

const updateStatusSchema = z.object({
  status: z.enum([
    'PENDING',
    'PREPARING',
    'READY',
    'DELIVERING',
    'COMPLETED',
    'CANCELLED',
  ]),
});

@Controller()
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('orders')
  @UseGuards(CustomerGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  create(
    @Body(new ZodValidationPipe(createOrderSchema))
    body: z.infer<typeof createOrderSchema>,
    @Req() req: AuthenticatedCustomerRequest,
  ) {
    if (!req.customerUser) {
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบก่อนสั่งซื้อ');
    }
    return this.ordersService.createOrder(body, req.customerUser.id);
  }

  @Get('orders/my')
  @UseGuards(CustomerGuard)
  findMyOrders(@Req() req: AuthenticatedCustomerRequest) {
    if (!req.customerUser) {
      throw new UnauthorizedException('กรุณาเข้าสู่ระบบก่อนดูประวัติการสั่งซื้อ');
    }
    return this.ordersService.findByUserId(req.customerUser.id);
  }

  @Get('orders/:orderCode')
  findByCode(@Param('orderCode') orderCode: string) {
    return this.ordersService.findByOrderCode(orderCode);
  }

  @Get('admin/orders')
  @UseGuards(AdminGuard)
  findAllAdmin(@Query('status') status?: OrderStatus) {
    return this.ordersService.findAllForAdmin(status);
  }

  @Patch('admin/orders/:id/status')
  @UseGuards(AdminGuard)
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateStatusSchema))
    body: z.infer<typeof updateStatusSchema>,
  ) {
    return this.ordersService.updateStatus(id, body.status);
  }
}
