import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RealtimeGateway } from '../realtime/realtime.gateway.js';
import { type MenuCategory, Pizza } from './entities/pizza.entity.js';

export interface CreatePizzaInput {
  name: string;
  description?: string | null;
  price?: number;
  imageUrl?: string | null;
  category?: MenuCategory;
  isAvailable?: boolean;
  sortOrder?: number;
}

export interface UpdatePizzaInput {
  name?: string;
  description?: string | null;
  price?: number;
  imageUrl?: string | null;
  category?: MenuCategory;
  isAvailable?: boolean;
  sortOrder?: number;
}

@Injectable()
export class PizzasService {
  constructor(
    @InjectRepository(Pizza)
    private readonly pizzaRepo: Repository<Pizza>,
    private readonly realtime: RealtimeGateway,
  ) {}

  findAll(): Promise<Pizza[]> {
    return this.pizzaRepo.find({
      order: { sortOrder: 'ASC', id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Pizza> {
    const pizza = await this.pizzaRepo.findOne({ where: { id } });
    if (!pizza) {
      throw new NotFoundException(`ไม่พบเมนูรหัส ${id}`);
    }
    return pizza;
  }

  async create(input: CreatePizzaInput): Promise<Pizza> {
    const pizza = this.pizzaRepo.create({
      name: input.name,
      description: input.description ?? null,
      price: input.price ?? 180,
      imageUrl: input.imageUrl ?? null,
      category: input.category ?? 'PIZZA',
      isAvailable: input.isAvailable ?? true,
      sortOrder: input.sortOrder ?? 0,
    });
    const saved = await this.pizzaRepo.save(pizza);
    this.realtime.emitMenuUpdated();
    return saved;
  }

  async update(id: number, input: UpdatePizzaInput): Promise<Pizza> {
    const pizza = await this.findOne(id);
    if (input.name !== undefined) pizza.name = input.name;
    if (input.description !== undefined) pizza.description = input.description;
    if (input.price !== undefined) pizza.price = input.price;
    if (input.imageUrl !== undefined) pizza.imageUrl = input.imageUrl;
    if (input.category !== undefined) pizza.category = input.category;
    if (input.isAvailable !== undefined) pizza.isAvailable = input.isAvailable;
    if (input.sortOrder !== undefined) pizza.sortOrder = input.sortOrder;

    const saved = await this.pizzaRepo.save(pizza);
    this.realtime.emitMenuUpdated();
    return saved;
  }

  async setAvailability(id: number, isAvailable: boolean): Promise<Pizza> {
    const pizza = await this.findOne(id);
    pizza.isAvailable = isAvailable;
    const saved = await this.pizzaRepo.save(pizza);
    this.realtime.emitMenuUpdated();
    return saved;
  }

  async remove(id: number): Promise<{ deleted: true; id: number }> {
    const pizza = await this.findOne(id);
    await this.pizzaRepo.softRemove(pizza);
    this.realtime.emitMenuUpdated();
    return { deleted: true, id };
  }
}
