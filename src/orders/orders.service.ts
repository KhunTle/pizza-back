import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { DataSource, In, Repository } from 'typeorm';
import { Pizza } from '../pizzas/entities/pizza.entity.js';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { ShopService } from '../shop/shop.service.js';
import { type CrustType, OrderItem } from './entities/order-item.entity.js';
import {
  type DeliveryType,
  Order,
  type OrderStatus,
} from './entities/order.entity.js';

export interface CreateOrderItemInput {
  pizzaId: number;
  crustType: CrustType;
  extraCheese: boolean;
  quantity: number;
  itemNote?: string | null;
}

export interface CreateOrderInput {
  customerName: string;
  customerPhone: string;
  deliveryType: DeliveryType;
  deliveryAddress?: string | null;
  note?: string | null;
  items: CreateOrderItemInput[];
}

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Pizza)
    private readonly pizzaRepo: Repository<Pizza>,
    private readonly dataSource: DataSource,
    private readonly shopService: ShopService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private generateOrderCode(): string {
    const now = new Date();
    const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const y = bkk.getUTCFullYear();
    const m = String(bkk.getUTCMonth() + 1).padStart(2, '0');
    const d = String(bkk.getUTCDate()).padStart(2, '0');
    const rand = randomBytes(2).toString('hex').toUpperCase();
    return `PZ-${y}${m}${d}-${rand}`;
  }

  async createOrder(input: CreateOrderInput, userId: string): Promise<Order> {
    const settings = await this.shopService.getSettings();
    if (!settings.isShopOpen) {
      throw new BadRequestException(
        settings.closedMessage || 'ขณะนี้ร้านปิดรับออเดอร์ชั่วคราว',
      );
    }

    if (input.deliveryType === 'DELIVERY' && !input.deliveryAddress?.trim()) {
      throw new BadRequestException('กรุณากรอกที่อยู่สำหรับจัดส่ง');
    }

    const pizzaIds = [...new Set(input.items.map((item) => item.pizzaId))];
    const pizzas = await this.pizzaRepo.find({
      where: { id: In(pizzaIds) },
    });
    const pizzaMap = new Map(pizzas.map((p) => [p.id, p]));

    const extraCheeseUnitPrice = Number(settings.extraCheesePrice ?? 20);
    let totalPrice = 0;
    const orderItems: OrderItem[] = [];

    for (const item of input.items) {
      const pizza = pizzaMap.get(item.pizzaId);
      if (!pizza) {
        throw new BadRequestException(`ไม่พบเมนูรหัส ${item.pizzaId}`);
      }
      if (!pizza.isAvailable) {
        throw new BadRequestException(
          `เมนู "${pizza.name}" หมดชั่วคราว ไม่สามารถสั่งได้`,
        );
      }

      const unitPrice = Number(pizza.price);
      const cheesePrice = item.extraCheese ? extraCheeseUnitPrice : 0;
      const subtotal = (unitPrice + cheesePrice) * item.quantity;
      totalPrice += subtotal;

      const entity = new OrderItem();
      entity.pizzaId = pizza.id;
      entity.pizzaNameSnapshot = pizza.name;
      entity.crustType = item.crustType;
      entity.extraCheese = item.extraCheese;
      entity.extraCheesePriceSnapshot = cheesePrice;
      entity.unitPriceSnapshot = unitPrice;
      entity.quantity = item.quantity;
      entity.subtotal = subtotal;
      entity.itemNote = item.itemNote?.trim() || null;
      orderItems.push(entity);
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const order = manager.create(Order, {
        orderCode: this.generateOrderCode(),
        userId,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.trim(),
        deliveryType: input.deliveryType,
        deliveryAddress:
          input.deliveryType === 'DELIVERY'
            ? input.deliveryAddress?.trim() || null
            : null,
        note: input.note?.trim() || null,
        status: 'PENDING',
        totalPrice,
        items: orderItems,
      });
      return manager.save(Order, order);
    });

    const fullOrder = await this.orderRepo.findOneOrFail({
      where: { id: saved.id },
      relations: { items: true },
    });

    this.realtime.emitOrderCreated(fullOrder);
    return fullOrder;
  }

  async findByUserId(userId: string): Promise<Order[]> {
    return this.orderRepo.find({
      where: { userId },
      relations: { items: true },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async findByOrderCode(orderCode: string): Promise<Order> {
    const order = await this.orderRepo.findOne({
      where: { orderCode: orderCode.trim() },
      relations: { items: true },
    });
    if (!order) {
      throw new NotFoundException(`ไม่พบออเดอร์หมายเลข ${orderCode}`);
    }
    return order;
  }

  async findAllForAdmin(status?: OrderStatus) {
    const orders = await this.orderRepo.find({
      where: status ? { status } : undefined,
      relations: { items: true },
      order: { createdAt: 'DESC' },
      take: 100,
    });

    const now = new Date();
    const startOfTodayBkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    startOfTodayBkk.setUTCHours(0, 0, 0, 0);
    const startUtc = new Date(startOfTodayBkk.getTime() - 7 * 60 * 60 * 1000);

    let todayOrders = 0;
    let todayRevenue = 0;
    let pendingCount = 0;

    for (const order of orders) {
      if (order.status === 'PENDING') {
        pendingCount += 1;
      }
      if (order.createdAt >= startUtc && order.status !== 'CANCELLED') {
        todayOrders += 1;
        todayRevenue += Number(order.totalPrice);
      }
    }

    return {
      summary: {
        todayOrders,
        todayRevenue,
        pendingCount,
      },
      orders,
    };
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order> {
    const order = await this.orderRepo.findOne({
      where: { id },
      relations: { items: true },
    });
    if (!order) {
      throw new NotFoundException(`ไม่พบออเดอร์รหัส ${id}`);
    }
    order.status = status;
    const saved = await this.orderRepo.save(order);
    this.realtime.emitOrderStatusUpdated(saved);
    return saved;
  }
}
