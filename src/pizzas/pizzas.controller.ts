import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PizzasService } from './pizzas.service.js';

const createPizzaSchema = z.object({
  name: z.string().trim().min(1, 'กรุณากรอกชื่อเมนู').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  price: z.coerce.number().min(0).max(10000).default(180),
  imageUrl: z.string().trim().max(1000).nullable().optional(),
  category: z.enum(['PIZZA', 'SIDE', 'DRINK']).default('PIZZA'),
  isAvailable: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

const updatePizzaSchema = createPizzaSchema.partial();

const availabilitySchema = z.object({
  isAvailable: z.boolean(),
});

@Controller()
export class PizzasController {
  constructor(private readonly pizzasService: PizzasService) {}

  @Get('pizzas')
  findAll() {
    return this.pizzasService.findAll();
  }

  @Post('admin/pizzas')
  @UseGuards(AdminGuard)
  create(
    @Body(new ZodValidationPipe(createPizzaSchema))
    body: z.infer<typeof createPizzaSchema>,
  ) {
    return this.pizzasService.create(body);
  }

  @Patch('admin/pizzas/:id')
  @UseGuards(AdminGuard)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updatePizzaSchema))
    body: z.infer<typeof updatePizzaSchema>,
  ) {
    return this.pizzasService.update(id, body);
  }

  @Patch('admin/pizzas/:id/availability')
  @UseGuards(AdminGuard)
  setAvailability(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(availabilitySchema))
    body: z.infer<typeof availabilitySchema>,
  ) {
    return this.pizzasService.setAvailability(id, body.isAvailable);
  }

  @Delete('admin/pizzas/:id')
  @UseGuards(AdminGuard)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.pizzasService.remove(id);
  }
}
