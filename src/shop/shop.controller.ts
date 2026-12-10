import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ShopService } from './shop.service.js';

const updateShopStatusSchema = z.object({
  isShopOpen: z.boolean(),
  closedMessage: z.string().max(300).nullable().optional(),
});

type UpdateShopStatusDto = z.infer<typeof updateShopStatusSchema>;

@Controller()
export class ShopController {
  constructor(private readonly shopService: ShopService) {}

  @Get('shop/status')
  getStatus() {
    return this.shopService.getSettings();
  }

  @Patch('admin/shop/status')
  @UseGuards(AdminGuard)
  updateStatus(
    @Body(new ZodValidationPipe(updateShopStatusSchema))
    body: UpdateShopStatusDto,
  ) {
    return this.shopService.updateStatus(body);
  }
}
