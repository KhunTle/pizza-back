import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { ADMIN_COOKIE_NAME, AuthService } from '../auth/auth.service.js';
import type { Order } from '../orders/entities/order.entity.js';
import type { ShopSetting } from '../shop/entities/shop-setting.entity.js';

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL ?? 'http://localhost:3000',
    credentials: true,
  },
})
export class RealtimeGateway {
  @WebSocketServer()
  server!: Server;

  constructor(private readonly authService: AuthService) {}

  @SubscribeMessage('join:admin')
  handleJoinAdmin(@ConnectedSocket() client: Socket) {
    const token = this.authService.parseCookieFromHeader(
      client.handshake.headers.cookie,
      ADMIN_COOKIE_NAME,
    );
    if (!this.authService.verifySessionToken(token)) {
      return { joined: false, error: 'Unauthorized' };
    }
    void client.join('admin');
    return { joined: true };
  }

  @SubscribeMessage('join:order')
  handleJoinOrder(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { orderCode?: string },
  ) {
    const code = payload?.orderCode?.trim();
    if (!code || code.length > 32) {
      return { joined: false };
    }
    void client.join(`order:${code}`);
    return { joined: true, room: `order:${code}` };
  }

  emitOrderCreated(order: Order) {
    this.server?.to('admin').emit('order:created', order);
  }

  emitOrderStatusUpdated(order: Order) {
    this.server?.to('admin').emit('order:status_updated', order);
    this.server
      ?.to(`order:${order.orderCode}`)
      .emit('order:status_updated', order);
  }

  emitMenuUpdated() {
    this.server?.emit('menu:updated', { timestamp: new Date().toISOString() });
  }

  emitShopStatusUpdated(setting: ShopSetting) {
    this.server?.emit('shop:status_updated', setting);
  }
}
