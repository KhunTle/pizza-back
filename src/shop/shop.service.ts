import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { ShopSetting } from './entities/shop-setting.entity.js';

@Injectable()
export class ShopService {
  constructor(
    @InjectRepository(ShopSetting)
    private readonly shopRepo: Repository<ShopSetting>,
    private readonly realtime: RealtimeGateway,
  ) {}

  async getSettings(): Promise<ShopSetting> {
    let setting = await this.shopRepo.findOne({ where: { id: 1 } });
    if (!setting) {
      setting = this.shopRepo.create({
        id: 1,
        isShopOpen: true,
        closedMessage: null,
        extraCheesePrice: 20,
        defaultPizzaPrice: 180,
      });
      setting = await this.shopRepo.save(setting);
    }
    return setting;
  }

  async updateStatus(input: {
    isShopOpen: boolean;
    closedMessage?: string | null;
  }): Promise<ShopSetting> {
    const setting = await this.getSettings();
    setting.isShopOpen = input.isShopOpen;
    if (input.closedMessage !== undefined) {
      setting.closedMessage = input.closedMessage;
    }
    const saved = await this.shopRepo.save(setting);
    this.realtime.emitShopStatusUpdated(saved);
    return saved;
  }
}
